// EMBERYARD — custom 2D impulse physics, written fresh for this game.
// Circles, boxes and convex polygons. SAT narrowphase, accumulated
// normal + friction impulses, restitution bias captured ONCE when a contact
// first appears (never recomputed from the live approach speed), one pass of
// positional correction at 0.6, four fixed substeps per 60 Hz frame.
// Deterministic: no Math.random anywhere in here — callers pass a seeded rng.

import { CFG } from './config.js';

let nextId = 1;

export function makeBody(shape, x, y, opts = {}) {
  const b = {
    id: nextId++,
    kind: opts.kind || 'box',
    shape, // 'circle' | 'poly'
    x, y,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, angVel: opts.angVel || 0,
    restitution: opts.restitution ?? 0.1,
    friction: opts.friction ?? 0.5,
    density: opts.density ?? 1,
    hp: opts.hp ?? 99, maxHp: opts.hp ?? 99,
    color: opts.color || '#c98a4b',
    colorDark: opts.colorDark || '#9a6530',
    static: !!opts.static,
    sensor: !!opts.sensor,
    dead: false,
    sleep: 0,          // frames spent nearly still; sleeps the body
    r: 0,              // circle radius
    verts: null,       // poly local vertices [{x,y}]
    world: null,       // poly world vertices, recomputed each step
    mass: 0, invMass: 0, inertia: 0, invI: 0,
    data: opts.data || {},
  };
  if (shape === 'circle') {
    b.r = opts.r || 10;
    b.mass = Math.PI * b.r * b.r * b.density;
  } else {
    b.verts = opts.verts;
    // Polygon area / centroid via shoelace; recentre verts on the centroid.
    let area2 = 0, cx = 0, cy = 0;
    for (let i = 0; i < b.verts.length; i++) {
      const a = b.verts[i], c = b.verts[(i + 1) % b.verts.length];
      const cross = a.x * c.y - c.x * a.y;
      area2 += cross; cx += (a.x + c.x) * cross; cy += (a.y + c.y) * cross;
    }
    const area = area2 / 2;
    cx /= 6 * area; cy /= 6 * area;
    b.verts = b.verts.map((v) => ({ x: v.x - cx, y: v.y - cy }));
    b.mass = Math.abs(area) * b.density;
    // Approximate inertia from the bounding radius (stable for boxes/planks).
    let maxR2 = 0;
    for (const v of b.verts) maxR2 = Math.max(maxR2, v.x * v.x + v.y * v.y);
    b.inertia = b.mass * maxR2 * 0.5;
    b.world = b.verts.map(() => ({ x: 0, y: 0 }));
  }
  if (shape === 'circle') b.inertia = 0.5 * b.mass * b.r * b.r;
  if (b.static) { b.mass = 0; b.invMass = 0; b.invI = 0; }
  else { b.invMass = 1 / b.mass; b.invI = 1 / b.inertia; }
  return b;
}

export function boxVerts(w, h) {
  const hw = w / 2, hh = h / 2;
  return [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }];
}

export function createWorld() {
  return {
    bodies: [],
    constraints: [],   // {a, b, rest, stiff, kind:'rope'|'spring'|'axle', ...}
    gravity: CFG.gravity,
    wind: 0,           // px/s^2 horizontal push
    time: 0,
    contacts: new Map(), // pairKey -> {bias:[..], nx, ny, count, age}
    impactEvents: [],  // filled each step: {x, y, power, body} for sound/score
  };
}

export function addBody(world, body) {
  if (world.bodies.length >= CFG.maxBodies) return null;
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  body.dead = true;
}

// ---- vector helpers (plain numbers, no allocations in the hot loop) ----
function cross2(ax, ay, bx, by) { return ax * by - ay * bx; }

function polyWorld(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  for (let i = 0; i < b.verts.length; i++) {
    const v = b.verts[i];
    b.world[i].x = b.x + v.x * c - v.y * s;
    b.world[i].y = b.y + v.x * s + v.y * c;
  }
}

function projectPoly(verts, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of verts) {
    const d = v.x * ax + v.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

// ---- narrowphase: returns null or {nx, ny, pen, points:[{x,y},{x,y}?]} ----
function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return collideCircleCircle(a, b);
  if (a.shape === 'circle') return collideCirclePoly(a, b, false);
  if (b.shape === 'circle') return collideCirclePoly(b, a, true);
  return collidePolyPoly(a, b);
}

function collideCircleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr || d2 === 0) return null;
  const d = Math.sqrt(d2);
  return { nx: dx / d, ny: dy / d, pen: rr - d, points: [{ x: a.x + (dx / d) * a.r, y: a.y + (dy / d) * a.r }] };
}

function closestOnPoly(px, py, verts) {
  let best = null, bestD2 = Infinity;
  for (let i = 0; i < verts.length; i++) {
    const p = verts[i], q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x, ey = q.y - p.y;
    const len2 = ex * ex + ey * ey || 1;
    let t = ((px - p.x) * ex + (py - p.y) * ey) / len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = p.x + ex * t, cy = p.y + ey * t;
    const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (d2 < bestD2) { bestD2 = d2; best = { x: cx, y: cy }; }
  }
  return best;
}

function pointInPoly(px, py, verts) {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x, yi = verts[i].y, xj = verts[j].x, yj = verts[j].y;
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

function collideCirclePoly(circle, poly, flipped) {
  polyWorld(poly);
  const inside = pointInPoly(circle.x, circle.y, poly.world);
  let nx, ny, pen, px, py;
  // The returned normal always runs CIRCLE -> POLY (caller flips if needed):
  // outside, that is from the circle centre toward the closest face point;
  // inside, it is the face's inward normal, so the impulse pushes the
  // circle back out (the MTV out is r + the centre's depth inside).
  if (inside) {
    let bestPen = Infinity, bx = 0, by = 0;
    for (let i = 0; i < poly.world.length; i++) {
      const p = poly.world[i], q = poly.world[(i + 1) % poly.world.length];
      const ex = q.x - p.x, ey = q.y - p.y;
      const len = Math.hypot(ex, ey) || 1;
      const nxn = -ey / len, nyn = ex / len; // inward for our screen-coords winding
      const d = (circle.x - p.x) * nxn + (circle.y - p.y) * nyn;
      const depth = circle.r + d;
      if (depth < bestPen) { bestPen = depth; bx = nxn; by = nyn; }
    }
    nx = bx; ny = by; pen = bestPen; px = circle.x; py = circle.y;
  } else {
    const c = closestOnPoly(circle.x, circle.y, poly.world);
    const dx = c.x - circle.x, dy = c.y - circle.y;
    const d = Math.hypot(dx, dy);
    if (d >= circle.r) return null;
    nx = dx / (d || 1); ny = dy / (d || 1); pen = circle.r - d; px = c.x; py = c.y;
  }
  // Normal must point from `a` to `b` of the original call order.
  if (flipped) { nx = -nx; ny = -ny; }
  return { nx, ny, pen, points: [{ x: px, y: py }] };
}

function collidePolyPoly(a, b) {
  polyWorld(a); polyWorld(b);
  let minPen = Infinity, ax = 0, ay = 0;
  const polys = [a.world, b.world];
  for (const verts of polys) {
    for (let i = 0; i < verts.length; i++) {
      const p = verts[i], q = verts[(i + 1) % verts.length];
      const ex = q.x - p.x, ey = q.y - p.y;
      const len = Math.hypot(ex, ey) || 1;
      const nx = -ey / len, ny = ex / len;
      const [minA, maxA] = projectPoly(a.world, nx, ny);
      const [minB, maxB] = projectPoly(b.world, nx, ny);
      const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
      if (overlap <= 0) return null;
      if (overlap < minPen) { minPen = overlap; ax = nx; ay = ny; }
    }
  }
  // Face the axis from A toward B.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * ax + dy * ay < 0) { ax = -ax; ay = -ay; }
  // Contact points: vertices of either poly that lie inside the other.
  const pts = [];
  for (const v of a.world) if (pointInPoly(v.x, v.y, b.world)) pts.push({ x: v.x, y: v.y });
  for (const v of b.world) if (pointInPoly(v.x, v.y, a.world)) pts.push({ x: v.x, y: v.y });
  if (pts.length === 0) {
    // Edge-edge graze: fall back to the midpoint of the deepest overlap.
    pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  // Keep at most the two deepest points (deterministic order: by penetration).
  pts.sort((p, q) => (p.x * ax + p.y * ay) - (q.x * ax + q.y * ay));
  const kept = pts.length > 2 ? [pts[0], pts[pts.length - 1]] : pts;
  return { nx: ax, ny: ay, pen: minPen, points: kept };
}

// ---- one fixed step ----
export function stepWorld(world, dt, hooks = {}) {
  const sub = CFG.substeps;
  const h = dt / sub;
  world.impactEvents.length = 0;
  for (let s = 0; s < sub; s++) {
    integrateForces(world, h);
    solveConstraints(world, h);
    const contacts = detectContacts(world);
    solveVelocities(world, contacts, h, hooks);
    integratePositions(world, h);
    positionalCorrection(world, contacts);
    world.time += h;
  }
  // Prune dead bodies + stale contact cache entries.
  world.bodies = world.bodies.filter((b) => !b.dead);
  for (const [key, entry] of world.contacts) {
    if (entry.age > 4) world.contacts.delete(key);
  }
  for (const entry of world.contacts.values()) entry.age++;
}

function integrateForces(world, h) {
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    if (b.sleep > 45) continue; // asleep: skip until woken
    const grav = b.kind === 'balloon' ? -world.gravity * 0.08 : world.gravity;
    b.vy += grav * h;
    b.vx += world.wind * h * (b.kind === 'balloon' ? 1.6 : 0.35);
    // Balloon sway + a soft ceiling so they bob near the top, never vanish.
    if (b.kind === 'balloon') {
      b.vx += Math.sin(world.time * 1.7 + b.id * 1.3) * 26 * h;
      if (b.y < 70) b.vy += 150 * h;
      b.vy *= 0.98;
    }
    // Springs pull as forces.
    for (const c of world.constraints) {
      if (c.kind !== 'spring') continue;
      const other = c.a === b ? c.b : c.b === b ? c.a : null;
      if (!other || other.dead) continue;
      const dx = other.x - b.x, dy = other.y - b.y;
      const d = Math.hypot(dx, dy) || 0.001;
      const stretch = d - c.rest;
      const f = c.stiff * stretch;
      const fx = (dx / d) * f, fy = (dy / d) * f;
      const rvx = other.vx - b.vx, rvy = other.vy - b.vy;
      const damp = c.damp * ((rvx * dx + rvy * dy) / d);
      b.vx += (fx + (dx / d) * damp) * b.invMass * h;
      b.vy += (fy + (dy / d) * damp) * b.invMass * h;
    }
    // Cart wheels self-drive; a driving wheel never sleeps, and neither does
    // anything bolted to one (else the chassis naps while its wheels spin).
    if (b.kind === 'wheel' && b.data.drive) {
      b.angVel += (b.data.driveSpeed - b.angVel) * 0.12;
      b.sleep = 0;
    }
    b.vx *= 0.9995; b.vy *= 0.9995; b.angVel *= 0.995;
  }
}

function solveConstraints(world, h) {
  for (let iter = 0; iter < 2; iter++) {
    for (const c of world.constraints) {
      if (c.kind === 'spring') continue;
      const a = c.a, b = c.b;
      if (!a || !b || a.dead || b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - c.rest) / d;
      const w1 = a.invMass, w2 = b.invMass, w = w1 + w2;
      if (w === 0) continue;
      // Ropes only pull (never push); axles + chains hold both ways.
      if (c.kind === 'rope' && d < c.rest) continue;
      const k = c.kind === 'axle' ? 1 : 0.9;
      a.x += dx * diff * k * (w1 / w); a.y += dy * diff * k * (w1 / w);
      b.x -= dx * diff * k * (w2 / w); b.y -= dy * diff * k * (w2 / w);
      void h;
    }
  }
}

function detectContacts(world) {
  const list = [];
  const bodies = world.bodies;
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead || (a.static && b.static)) continue;
      // Cheap AABB reject (circle approx by radius, poly by bounding radius).
      const ra = a.shape === 'circle' ? a.r : boundingRadius(a);
      const rb = b.shape === 'circle' ? b.r : boundingRadius(b);
      if (Math.abs(a.x - b.x) > ra + rb || Math.abs(a.y - b.y) > ra + rb) continue;
      const hit = collide(a, b);
      if (!hit) continue;
      // Restitution bias: captured ONCE, when this pair first touches.
      const key = a.id < b.id ? `${a.id}_${b.id}` : `${b.id}_${a.id}`;
      let cached = world.contacts.get(key);
      const e = Math.min(a.restitution, b.restitution);
      if (!cached || Math.abs(cached.nx - hit.nx) + Math.abs(cached.ny - hit.ny) > 0.4 || cached.count !== hit.points.length) {
        const biases = hit.points.map((p) => {
          const vn0 = approachVelocity(a, b, p, hit.nx, hit.ny);
          return vn0 < -60 ? -e * vn0 : 0; // separating target speed, 0 when gentle
        });
        cached = { bias: biases, nx: hit.nx, ny: hit.ny, count: hit.points.length, age: 0 };
        world.contacts.set(key, cached);
      } else {
        cached.age = 0;
      }
      for (let k = 0; k < hit.points.length; k++) {
        list.push({
          a, b, p: hit.points[k], nx: hit.nx, ny: hit.ny, pen: hit.pen,
          bias: cached.bias[k] ?? 0, accN: 0, accT: 0,
          mu: Math.sqrt(a.friction * b.friction),
        });
      }
    }
  }
  return list;
}

function boundingRadius(b) {
  if (b.shape === 'circle') return b.r;
  let m = 0;
  for (const v of b.verts) m = Math.max(m, Math.hypot(v.x, v.y));
  return m;
}

function approachVelocity(a, b, p, nx, ny) {
  const rvx = (b.vx - b.angVel * (p.y - b.y)) - (a.vx - a.angVel * (p.y - a.y));
  const rvy = (b.vy + b.angVel * (p.x - b.x)) - (a.vy + a.angVel * (p.x - a.x));
  return rvx * nx + rvy * ny;
}

function solveVelocities(world, contacts, h, hooks) {
  for (let iter = 0; iter < CFG.solverIterations; iter++) {
    for (const c of contacts) {
      const { a, b, p } = c;
      const r1x = p.x - a.x, r1y = p.y - a.y;
      const r2x = p.x - b.x, r2y = p.y - b.y;
      const vax = a.vx - a.angVel * r1y, vay = a.vy + a.angVel * r1x;
      const vbx = b.vx - b.angVel * r2y, vby = b.vy + b.angVel * r2x;
      let rvx = vbx - vax, rvy = vby - vay;
      const vn = rvx * c.nx + rvy * c.ny;
      const rn1 = cross2(r1x, r1y, c.nx, c.ny);
      const rn2 = cross2(r2x, r2y, c.nx, c.ny);
      const kn = a.invMass + b.invMass + rn1 * rn1 * a.invI + rn2 * rn2 * b.invI;
      if (kn === 0) continue;
      // Normal impulse: drive vn toward the captured bias, accumulated, never negative.
      let dLn = (c.bias - vn) / kn;
      const oldAcc = c.accN;
      c.accN = Math.max(0, oldAcc + dLn);
      dLn = c.accN - oldAcc;
      applyImpulse(a, b, r1x, r1y, r2x, r2y, c.nx * dLn, c.ny * dLn);
      // Friction: tangent impulse clamped by mu * TOTAL accumulated normal impulse.
      rvx = (b.vx - b.angVel * r2y) - (a.vx - a.angVel * r1y);
      rvy = (b.vy + b.angVel * r2x) - (a.vy + a.angVel * r1x);
      const tx = -c.ny, ty = c.nx;
      const vt = rvx * tx + rvy * ty;
      const rt1 = cross2(r1x, r1y, tx, ty);
      const rt2 = cross2(r2x, r2y, tx, ty);
      const kt = a.invMass + b.invMass + rt1 * rt1 * a.invI + rt2 * rt2 * b.invI;
      if (kt === 0) continue;
      let dLt = -vt / kt;
      const maxF = c.mu * c.accN;
      const oldT = c.accT;
      c.accT = Math.max(-maxF, Math.min(maxF, oldT + dLt));
      dLt = c.accT - oldT;
      applyImpulse(a, b, r1x, r1y, r2x, r2y, tx * dLt, ty * dLt);
      // Wake sleeping bodies that get hit.
      if (a.sleep > 45 && Math.abs(dLn) > 1) a.sleep = 0;
      if (b.sleep > 45 && Math.abs(dLn) > 1) b.sleep = 0;
      // Breakage + impact events on the first solver pass only.
      if (iter === 0 && c.accN > CFG.breakImpulse) {
        world.impactEvents.push({ x: p.x, y: p.y, power: c.accN, a, b });
        if (hooks.onHardImpact) hooks.onHardImpact(c.a, c.b, c.accN, p);
      }
    }
  }
  void h;
}

function applyImpulse(a, b, r1x, r1y, r2x, r2y, jx, jy) {
  if (!a.static) {
    a.vx -= jx * a.invMass; a.vy -= jy * a.invMass;
    a.angVel -= a.invI * cross2(r1x, r1y, jx, jy);
  }
  if (!b.static) {
    b.vx += jx * b.invMass; b.vy += jy * b.invMass;
    b.angVel += b.invI * cross2(r2x, r2y, jx, jy);
  }
}

function integratePositions(world, h) {
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    if (b.sleep > 45) continue;
    b.x += b.vx * h; b.y += b.vy * h; b.angle += b.angVel * h;
    // Sleep bookkeeping: nearly still for a while -> freeze. Bodies bolted
    // to a driving wheel stay awake with it.
    const speed2 = b.vx * b.vx + b.vy * b.vy;
    const heldAwake = world.constraints.some((c) =>
      (c.a === b && c.b.data && c.b.data.drive) || (c.b === b && c.a.data && c.a.data.drive));
    if (speed2 < 4 && Math.abs(b.angVel) < 0.03 && !heldAwake) {
      b.sleep++;
      if (b.sleep > 45) { b.vx = 0; b.vy = 0; b.angVel = 0; }
    } else b.sleep = 0;
  }
}

function positionalCorrection(world, contacts) {
  // ONE pass, factor 0.6, with slop — deep stacks gain no energy this way.
  for (const c of contacts) {
    const { a, b } = c;
    const corr = Math.max(0, c.pen - CFG.positionalSlop) * CFG.positionalFactor;
    if (corr <= 0) continue;
    const w = a.invMass + b.invMass;
    if (w === 0) continue;
    const pushX = c.nx * corr, pushY = c.ny * corr;
    if (!a.static) { a.x -= pushX * (a.invMass / w); a.y -= pushY * (a.invMass / w); }
    if (!b.static) { b.x += pushX * (b.invMass / w); b.y += pushY * (b.invMass / w); }
  }
  void world;
}
