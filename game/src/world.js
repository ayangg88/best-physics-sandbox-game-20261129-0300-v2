// EMBERYARD — the yard itself: ground, skyline data, presets, the crane,
// the drivable cart, explosions, debris particles, demolition scoring.
// Everything here is built from a seeded rng, so a preset + seed is a fixed scene.

import { CFG, PAL, MATERIALS } from './config.js';
import { makeBody, boxVerts, addBody, removeBody } from './physics.js';
import { makeRng, range, pick } from './random.js';

export function createGameState(seed) {
  const rng = makeRng(seed);
  const state = {
    seed,
    rng,
    score: 0,
    smashed: 0,
    chaos: 0,
    time: 0,
    particles: [],   // {x,y,vx,vy,life,maxLife,size,color,kind:'dust'|'fire'|'smoke'|'debris'|'spark'|'mote'}
    floaters: [],    // dust motes drifting in the floodlight (ambient, non-physics)
    bombs: [],       // {body, fuse}
    crane: null,     // {anchorX, anchorY, links:[bodies], ball, phase}
    undoStack: [],   // bodies added by the player, for Undo
    shake: 0,        // screen-shake magnitude, decays
    skyline: buildSkyline(rng),
    motes: buildMotes(rng),
  };
  for (let i = 0; i < 42; i++) {
    state.floaters.push({
      x: range(rng, 0, CFG.worldWidth), y: range(rng, 60, 420),
      r: range(rng, 0.8, 2.4), drift: range(rng, 4, 14), phase: range(rng, 0, 6.28),
    });
  }
  return state;
}

function buildSkyline(rng) {
  // Deterministic city silhouette: a row of buildings with lit windows.
  const out = [];
  let x = -20;
  while (x < CFG.worldWidth + 40) {
    const w = range(rng, 46, 110);
    const h = range(rng, 40, 150);
    const windows = [];
    const cols = Math.max(2, Math.floor(w / 18));
    const rows = Math.max(2, Math.floor(h / 22));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() < 0.42) windows.push({ dx: 6 + c * 16, dy: 8 + r * 20 });
      }
    }
    out.push({ x, w, h, windows, antenna: rng() < 0.3 });
    x += w + range(rng, 4, 26);
  }
  return out;
}

function buildMotes(rng) {
  const out = [];
  for (let i = 0; i < 26; i++) {
    out.push({ x: range(rng, 0, CFG.worldWidth), y: range(rng, 40, 300), s: range(rng, 0.6, 1.8), p: range(rng, 0, 6.28) });
  }
  return out;
}

// ---- static yard geometry ----
export function buildYard(world, state) {
  const W = CFG.worldWidth, H = CFG.worldHeight;
  const ground = makeBody('poly', W / 2, H - 14, {
    verts: boxVerts(W + 80, 28), static: true, kind: 'ground',
    friction: 0.85, restitution: 0.05, color: PAL.ground, colorDark: PAL.groundTop,
  });
  addBody(world, ground);
  const wallL = makeBody('poly', -20, H / 2, {
    verts: boxVerts(40, H), static: true, kind: 'wall', friction: 0.4, color: PAL.ground,
  });
  const wallR = makeBody('poly', W + 20, H / 2, {
    verts: boxVerts(40, H), static: true, kind: 'wall', friction: 0.4, color: PAL.ground,
  });
  addBody(world, wallL); addBody(world, wallR);
  return ground;
}

// ---- body factories (player tools + presets share these) ----
function mat(kind) { return MATERIALS[kind] || MATERIALS.wood; }

export function spawnBox(world, state, x, y, w = 44, h = 44, kind = 'wood') {
  const m = mat(kind);
  const b = makeBody('poly', x, y, {
    verts: boxVerts(w, h), kind, restitution: m.restitution, friction: m.friction,
    density: m.density, hp: m.hp, color: PAL[kind] || PAL.wood, colorDark: PAL.woodDark,
  });
  addBody(world, b);
  state.undoStack.push(b);
  return b;
}

export function spawnBall(world, state, x, y, r = 17, kind = 'rubber') {
  const m = mat(kind);
  const colors = [PAL.ballRed, PAL.ballBlue, PAL.ballGreen, PAL.ballYellow];
  const b = makeBody('circle', x, y, {
    r, kind, restitution: m.restitution, friction: m.friction,
    density: m.density, hp: m.hp,
    color: kind === 'water' ? PAL.water : pick(state.rng, colors),
    colorDark: '#00000033',
  });
  addBody(world, b);
  state.undoStack.push(b);
  return b;
}

export function spawnPlank(world, state, x, y, angle = 0, len = 120) {
  const m = mat('wood');
  const b = makeBody('poly', x, y, {
    verts: boxVerts(len, 14), angle, kind: 'plank',
    restitution: m.restitution, friction: m.friction, density: 0.7, hp: 3,
    color: PAL.wood, colorDark: PAL.woodDark,
  });
  addBody(world, b);
  state.undoStack.push(b);
  return b;
}

export function spawnWheel(world, state, x, y, r = 26) {
  const m = mat('metal');
  const b = makeBody('circle', x, y, {
    r, kind: 'wheel', restitution: 0.3, friction: 0.7, density: m.density, hp: 8,
    color: PAL.wheel, colorDark: '#14101a',
  });
  addBody(world, b);
  state.undoStack.push(b);
  return b;
}

export function spawnBalloon(world, state, x, y) {
  const m = mat('balloon');
  const colors = [PAL.ballRed, PAL.ballBlue, PAL.ballGreen, PAL.ballYellow, '#ff8ad8'];
  const b = makeBody('circle', x, y, {
    r: 15, kind: 'balloon', restitution: m.restitution, friction: m.friction,
    density: m.density, hp: 1, color: pick(state.rng, colors), colorDark: '#00000022',
  });
  addBody(world, b);
  state.undoStack.push(b);
  return b;
}

export function spawnBomb(world, state, x, y) {
  const m = mat('bomb');
  const b = makeBody('circle', x, y, {
    r: 16, kind: 'bomb', restitution: m.restitution, friction: m.friction,
    density: m.density, hp: 99, color: PAL.bomb, colorDark: '#000000',
  });
  addBody(world, b);
  state.bombs.push({ body: b, fuse: 3.0 });
  state.undoStack.push(b);
  return b;
}

export function spawnWater(world, state, x, y) {
  const drops = [];
  for (let i = 0; i < 14; i++) {
    const a = state.rng() * Math.PI * 2;
    const d = state.rng() * 26;
    const b = spawnBall(world, state, x + Math.cos(a) * d, y + Math.sin(a) * d, range(state.rng, 4, 7), 'water');
    b.vx = Math.cos(a) * range(state.rng, 40, 160);
    b.vy = Math.sin(a) * range(state.rng, 40, 160) - 120;
    drops.push(b);
  }
  burstParticles(state, x, y, 18, 'splash');
  return drops;
}

// ---- ropes & springs between two bodies ----
export function tieRope(world, state, a, b) {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  const c = { kind: 'rope', a, b, rest: Math.max(20, rest), stiff: 1 };
  world.constraints.push(c);
  return c;
}

export function tieSpring(world, state, a, b) {
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  const c = { kind: 'spring', a, b, rest: Math.max(24, rest * 0.7), stiff: 420, damp: 22 };
  world.constraints.push(c);
  return c;
}

// ---- the crane + wrecking ball ----
export function buildCrane(world, state, anchorX = 640, anchorY = 8) {
  // Chain of small links from the jib down to a heavy steel ball.
  const links = [];
  const n = 7, linkLen = 26;
  let prev = null;
  for (let i = 0; i < n; i++) {
    const y = anchorY + 30 + i * linkLen;
    const link = makeBody('circle', anchorX, y, {
      r: 5, kind: 'chain', restitution: 0.1, friction: 0.2, density: 0.4, hp: 99,
      color: '#3a3a48', colorDark: '#20202c',
    });
    addBody(world, link);
    links.push(link);
    if (prev) world.constraints.push({ kind: 'chain', a: prev, b: link, rest: linkLen, stiff: 1 });
    prev = link;
  }
  const ball = makeBody('circle', anchorX, anchorY + 30 + n * linkLen, {
    r: 30, kind: 'wreckball', restitution: 0.25, friction: 0.4, density: 3.2, hp: 99,
    color: '#4a4a58', colorDark: '#23232e',
  });
  addBody(world, ball);
  world.constraints.push({ kind: 'chain', a: prev, b: ball, rest: linkLen + 22, stiff: 1 });
  // The jib itself is a static anchor point body (invisible, pinned).
  const anchor = makeBody('circle', anchorX, anchorY + 30, {
    r: 4, kind: 'anchor', static: true, color: '#00000000',
  });
  addBody(world, anchor);
  world.constraints.push({ kind: 'chain', a: anchor, b: links[0], rest: linkLen, stiff: 1 });
  const crane = { anchorX, anchorY, links, ball, anchor, swing: 0 };
  state.crane = crane;
  return crane;
}

export function swingCrane(state, targetX) {
  // Give the wrecking ball a push toward the clicked x — a real swing, not a teleport.
  if (!state.crane) return;
  const ball = state.crane.ball;
  const dx = targetX - ball.x;
  ball.vx += Math.max(-420, Math.min(420, dx * 1.4));
  ball.vy -= 140; // a little lift so it arcs through the target
  ball.sleep = 0;
}

// ---- the drivable cart ----
export function buildCart(world, state, x, y) {
  const m = mat('wood');
  const chassis = makeBody('poly', x, y, {
    verts: boxVerts(86, 26), kind: 'cart', restitution: 0.1, friction: 0.4,
    density: 1.1, hp: 6, color: PAL.cart, colorDark: '#b34a12',
  });
  addBody(world, chassis);
  const wheels = [];
  for (const dx of [-30, 30]) {
    const w = makeBody('circle', x + dx, y + 20, {
      r: 15, kind: 'wheel', restitution: 0.25, friction: 0.9, density: 1.6, hp: 8,
      color: PAL.wheel, colorDark: '#14101a',
      data: { drive: true, driveSpeed: 18 },
    });
    addBody(world, w);
    wheels.push(w);
    world.constraints.push({ kind: 'axle', a: chassis, b: w, rest: 34, stiff: 1 });
  }
  state.undoStack.push(chassis, ...wheels);
  return { chassis, wheels };
}

// ---- presets ----
export function loadPreset(world, state, id) {
  const rng = state.rng;
  const W = CFG.worldWidth, groundY = CFG.worldHeight - 28;
  const put = (fn) => fn();
  if (id === 'tower') {
    // A tall alternating tower of crates + planks, crane overhead, ready to fall.
    const cx = 620;
    let y = groundY;
    for (let floor = 0; floor < 7; floor++) {
      const w = floor % 2 === 0 ? 3 : 2;
      for (let i = 0; i < w; i++) {
        const bx = cx + (i - (w - 1) / 2) * 46;
        y = groundY - floor * 46 - 23;
        spawnBox(world, state, bx, y, 44, 44, floor % 3 === 2 ? 'stone' : 'wood');
      }
      if (floor < 6) spawnPlank(world, state, cx, groundY - (floor + 1) * 46 + 7, 0, 150);
    }
    // A couple of balls perched on top, waiting to roll.
    spawnBall(world, state, cx - 20, groundY - 7 * 46 - 30, 15);
    spawnBall(world, state, cx + 24, groundY - 7 * 46 - 30, 15);
    buildCrane(world, state, 470, 8);
    swingCrane(state, cx);
  } else if (id === 'bridge') {
    // Two stone piers, a plank bridge resting ON the piers (planks overlap
    // each other by 30 px and their ends sit on the pier tops), a cart
    // waiting on the left pier to drive across, water below.
    spawnBox(world, state, 300, groundY - 40, 70, 80, 'stone');
    spawnBox(world, state, 940, groundY - 40, 70, 80, 'stone');
    // A fixed support beam under the deck: without it the middle planks
    // have nothing under them and the whole deck falls through.
    const beam = makeBody('poly', 620, groundY - 72, {
      verts: boxVerts(600, 10), angle: 0, static: true, kind: 'plank',
      friction: 0.6, color: PAL.woodDark, colorDark: '#6b4423',
    });
    addBody(world, beam);
    for (let i = 0; i < 10; i++) {
      const px = 350 + i * 60;
      spawnPlank(world, state, px, groundY - 84, 0, 58);
    }
    // Rope handrails along the bridge.
    const first = world.bodies[world.bodies.length - 10];
    const last = world.bodies[world.bodies.length - 1];
    tieRope(world, state, first, last);
    buildCart(world, state, 300, groundY - 122);
    // (No loose balls on this deck: a bouncing ball tips planks off the
    // beam and the bridge sheds its own deck.)
  } else if (id === 'domino') {
    // A long straight domino run with a ball trigger; 42 px spacing, each
    // tile 52 tall, so a falling tile always reaches the next one.
    let x = 130, y = groundY;
    for (let i = 0; i < 26; i++) {
      const d = makeBody('poly', x, y - 26, {
        verts: boxVerts(10, 52), kind: 'domino', restitution: 0.05, friction: 0.4,
        density: 0.9, hp: 2, color: PAL.domino, colorDark: PAL.dominoDot,
        angle: 0,
      });
      addBody(world, d);
      state.undoStack.push(d);
      x += 42;
    }
    // Trigger ball on a small ramp at the start (ramp slopes DOWN to the
    // right, so the ball rolls right into the first domino).
    const ramp = makeBody('poly', 60, groundY - 30, {
      verts: boxVerts(90, 12), angle: 0.35, static: true, kind: 'ramp',
      friction: 0.3, color: PAL.metal, colorDark: PAL.metalDark,
    });
    addBody(world, ramp);
    spawnBall(world, state, 30, groundY - 92, 15);
  } else if (id === 'castle') {
    // Twin towers + battlements + a gate, with a wrecking ball on standby.
    const buildTowerAt = (cx) => {
      for (let f = 0; f < 5; f++) {
        spawnBox(world, state, cx - 24, groundY - f * 46 - 23, 44, 44, 'stone');
        spawnBox(world, state, cx + 24, groundY - f * 46 - 23, 44, 44, 'stone');
        if (f < 4) spawnPlank(world, state, cx, groundY - (f + 1) * 46 + 7, 0, 110);
      }
      for (const dx of [-44, 0, 44]) spawnBox(world, state, cx + dx, groundY - 5 * 46 - 23, 26, 46, 'stone');
    };
    buildTowerAt(380);
    buildTowerAt(880);
    // Curtain wall between the towers.
    for (let i = 0; i < 5; i++) spawnBox(world, state, 500 + i * 72, groundY - 23, 70, 46, 'stone');
    spawnPlank(world, state, 640, groundY - 54, 0, 380);
    buildCrane(world, state, 640, 8);
  } else if (id === 'ramp') {
    // Launch ramp, gap, landing bridge, cart at the top ready to fly.
    const ramp = makeBody('poly', 250, groundY - 70, {
      verts: boxVerts(320, 16), angle: -0.42, static: true, kind: 'ramp',
      friction: 0.6, color: PAL.metal, colorDark: PAL.metalDark,
    });
    addBody(world, ramp);
    const kicker = makeBody('poly', 420, groundY - 130, {
      verts: boxVerts(90, 14), angle: -0.15, static: true, kind: 'ramp',
      friction: 0.6, color: PAL.metal, colorDark: PAL.metalDark,
    });
    addBody(world, kicker);
    // Landing bridge over the gap.
    spawnBox(world, state, 700, groundY - 20, 60, 40, 'stone');
    for (let i = 0; i < 6; i++) spawnPlank(world, state, 760 + i * 62, groundY - 48, 0, 60);
    spawnBox(world, state, 1130, groundY - 20, 60, 40, 'stone');
    // A tower of crates on the landing for the cart to smash through.
    for (let f = 0; f < 3; f++) for (let i = 0; i < 3 - f; i++) {
      spawnBox(world, state, 950 + (i - (2 - f) / 2) * 46, groundY - 92 - f * 46 - 23, 44, 44, 'wood');
    }
    // Cart starts ON the ramp, already rolling, so the shot catches it flying.
    const cart = buildCart(world, state, 180, groundY - 210);
    cart.chassis.vx = 260;
    cart.wheels.forEach((w) => { w.vx = 260; });
  } else { // 'chaos'
    // A yard already half-built for demolition: tower, dominoes, cart, bombs, crane.
    let y = groundY;
    for (let f = 0; f < 5; f++) {
      spawnBox(world, state, 300 - 20 + (f % 2) * 40, y - f * 46 - 23, 44, 44, 'wood');
      spawnBox(world, state, 300 + 24 - (f % 2) * 40, y - f * 46 - 23, 44, 44, 'wood');
    }
    for (let i = 0; i < 12; i++) {
      const d = makeBody('poly', 560 + i * 40, groundY - 26, {
        verts: boxVerts(10, 52), kind: 'domino', restitution: 0.05, friction: 0.4,
        density: 0.9, hp: 2, color: PAL.domino, colorDark: PAL.dominoDot,
      });
      addBody(world, d);
      state.undoStack.push(d);
    }
    buildCart(world, state, 900, groundY - 60);
    spawnBomb(world, state, 300, groundY - 5 * 46 - 40);
    spawnBomb(world, state, 980, groundY - 100);
    buildCrane(world, state, 640, 8);
    swingCrane(state, 300);
    for (let i = 0; i < 4; i++) spawnBall(world, state, 700 + i * 40, 120 + i * 12, 15);
  }
  put(() => {});
}

// ---- particles ----
export function burstParticles(state, x, y, n, kind) {
  for (let i = 0; i < n; i++) {
    if (state.particles.length >= CFG.maxParticles) return;
    const a = state.rng() * Math.PI * 2;
    const sp = kind === 'fire' ? range(state.rng, 60, 320)
      : kind === 'smoke' ? range(state.rng, 12, 60)
      : kind === 'debris' ? range(state.rng, 120, 420)
      : range(state.rng, 40, 200);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (kind === 'fire' ? 120 : kind === 'smoke' ? 60 : 40),
      life: 0,
      maxLife: kind === 'smoke' ? range(state.rng, 0.9, 1.8) : kind === 'fire' ? range(state.rng, 0.5, 0.95) : range(state.rng, 0.5, 1.1),
      size: kind === 'smoke' ? range(state.rng, 8, 18) : kind === 'debris' ? range(state.rng, 3, 8) : kind === 'fire' ? range(state.rng, 6, 14) : range(state.rng, 2, 6),
      color: kind === 'fire' ? pick(state.rng, ['#ffd23e', '#ff7b2e', '#ff4d2e', '#fff3d6'])
        : kind === 'smoke' ? '#5a4a52'
        : kind === 'debris' ? pick(state.rng, ['#c98a4b', '#8d97a8', '#b7a99a'])
        : kind === 'splash' ? '#4db2ff' : '#ffd27a',
      kind,
    });
  }
}

export function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life += dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'smoke') { p.vy -= 26 * dt; p.vx *= 0.98; p.size += 14 * dt; }
    else if (p.kind === 'fire') { p.vy -= 60 * dt; p.vx *= 0.96; }
    else { p.vy += 420 * dt; p.vx *= 0.99; }
    if (p.y > CFG.worldHeight - 30 && p.kind !== 'smoke') { p.y = CFG.worldHeight - 30; p.vy *= -0.3; p.vx *= 0.7; }
  }
  state.particles = state.particles.filter((p) => p.life < p.maxLife);
}

// ---- explosions & destruction ----
export function explodeBomb(world, state, bombEntry) {
  const b = bombEntry.body;
  if (b.dead) return;
  const x = b.x, y = b.y;
  removeBody(world, b);
  state.bombs = state.bombs.filter((e) => e !== bombEntry);
  burstParticles(state, x, y, 36, 'fire');
  burstParticles(state, x, y, 20, 'smoke');
  burstParticles(state, x, y, 22, 'debris');
  burstParticles(state, x, y, 14, 'spark');
  state.shake = Math.max(state.shake, 16);
  state.chaos = Math.min(100, state.chaos + 22);
  const R = CFG.bombRadius;
  for (const other of world.bodies) {
    if (other.dead || other.static) continue;
    const dx = other.x - x, dy = other.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R + 40) continue;
    const fall = 1 - Math.min(1, d / (R + 40));
    const push = CFG.bombPower * fall;
    other.vx += (dx / (d || 1)) * push * other.invMass * 60;
    other.vy += (dy / (d || 1)) * push * other.invMass * 60 - 160 * fall;
    other.angVel += (state.rng() - 0.5) * 14 * fall;
    other.sleep = 0;
    if (d < R * 0.75 && other.hp < 90) damageBody(world, state, other, 99);
  }
  addScore(state, 50, 'BOOM!');
}

export function damageBody(world, state, body, amount) {
  if (body.dead || body.hp >= 90) return;
  body.hp -= amount;
  if (body.hp > 0) return;
  // It shatters: debris burst, score, chaos.
  removeBody(world, body);
  burstParticles(state, body.x, body.y, 10, 'debris');
  burstParticles(state, x0(body), y0(body), 6, 'dust');
  state.smashed++;
  state.chaos = Math.min(100, state.chaos + 7);
  addScore(state, 25, null);
  function x0(bb) { return bb.x; }
  function y0(bb) { return bb.y; }
}

export function addScore(state, n, toast) {
  state.score += n;
  if (toast && state.onToast) state.onToast(toast, n);
}

export function updateBombs(world, state, dt) {
  for (const entry of [...state.bombs]) {
    if (entry.body.dead) { state.bombs = state.bombs.filter((e) => e !== entry); continue; }
    entry.fuse -= dt;
    if (entry.fuse <= 0) {
      explodeBomb(world, state, entry);
      if (state.onBoom) state.onBoom(entry.body.x, entry.body.y);
    }
  }
}

export function shakeYard(world, state) {
  state.shake = Math.max(state.shake, 12);
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    b.vx += (state.rng() - 0.5) * 260;
    b.vy -= state.rng() * 160;
    b.sleep = 0;
  }
  state.chaos = Math.min(100, state.chaos + 10);
}
