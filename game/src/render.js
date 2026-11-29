// EMBERYARD — all drawing: dusk sky, skyline, string lights, floodlights,
// the yard, bodies, chains, ropes, springs and particles. Canvas 2D only.

import { CFG, PAL } from './config.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let skyGrad = null, groundGrad = null, lastW = 0, lastH = 0;
  return { ctx, render };

  function ensureGradients(w, h) {
    if (w === lastW && h === lastH && skyGrad) return;
    lastW = w; lastH = h;
    skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, PAL.skyTop);
    skyGrad.addColorStop(0.45, PAL.skyMid);
    skyGrad.addColorStop(0.78, PAL.skyLow);
    skyGrad.addColorStop(1, PAL.horizon);
    groundGrad = ctx.createLinearGradient(0, h - 28, 0, h);
    groundGrad.addColorStop(0, PAL.groundTop);
    groundGrad.addColorStop(1, PAL.ground);
  }

  function render(world, state, view, overlay) {
    const w = view.w, h = view.h;
    const sx = w / CFG.worldWidth, sy = h / CFG.worldHeight;
    const s = Math.min(sx, sy);
    const ox = (w - CFG.worldWidth * s) / 2, oy = (h - CFG.worldHeight * s) / 2;
    ensureGradients(w, h);
    ctx.save();
    // Screen shake: a few px of jitter while it decays.
    if (state.shake > 0.3) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    drawSun(w, h, state.time);
    drawSkyline(state, s, ox, oy);
    drawStringLights(state, s, ox, oy);
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    drawFloodlights(state);
    drawGround();
    drawConstraints(world);
    drawBodies(world, state);
    drawParticles(state);
    drawCraneJib(state);
    if (overlay && overlay.drag) drawDragPreview(overlay.drag);
    ctx.restore();
    drawVignette(w, h);
  }

  function drawDragPreview(d) {
    // Aim arrow from drag start to cursor: shows throw direction + power.
    const dx = d.x1 - d.x0, dy = d.y1 - d.y0;
    const len = Math.hypot(dx, dy);
    if (len < 10) {
      ctx.strokeStyle = 'rgba(255,210,122,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(d.x0, d.y0, 18, 0, Math.PI * 2); ctx.stroke();
      return;
    }
    ctx.strokeStyle = 'rgba(255,210,122,0.95)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(d.x0, d.y0); ctx.lineTo(d.x1, d.y1); ctx.stroke();
    const a = Math.atan2(dy, dx);
    ctx.fillStyle = 'rgba(255,210,122,0.95)';
    ctx.beginPath();
    ctx.moveTo(d.x1, d.y1);
    ctx.lineTo(d.x1 - 14 * Math.cos(a - 0.4), d.y1 - 14 * Math.sin(a - 0.4));
    ctx.lineTo(d.x1 - 14 * Math.cos(a + 0.4), d.y1 - 14 * Math.sin(a + 0.4));
    ctx.closePath(); ctx.fill();
  }

  function drawSun(w, h, t) {
    // Low amber sun, half-sunk behind the skyline, with a slow pulse.
    const x = w * 0.78, y = h * 0.62;
    const r = 46 + Math.sin(t * 0.8) * 2;
    const g = ctx.createRadialGradient(x, y, 4, x, y, r * 2.4);
    g.addColorStop(0, 'rgba(255, 217, 138, 0.95)');
    g.addColorStop(0.35, 'rgba(255, 154, 60, 0.55)');
    g.addColorStop(1, 'rgba(255, 154, 60, 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.sunCore;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  function drawSkyline(state, s, ox, oy) {
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(s, s);
    for (const b of state.skyline) {
      const baseY = CFG.worldHeight - 28;
      ctx.fillStyle = '#1c1633';
      ctx.fillRect(b.x, baseY - b.h, b.w, b.h);
      if (b.antenna) {
        ctx.fillRect(b.x + b.w / 2 - 1, baseY - b.h - 16, 2, 16);
        ctx.fillStyle = '#ff5c5c';
        ctx.beginPath(); ctx.arc(b.x + b.w / 2, baseY - b.h - 18, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 190, 90, 0.85)';
      for (const win of b.windows) {
        ctx.fillRect(b.x + win.dx, baseY - b.h + win.dy, 7, 9);
      }
    }
    ctx.restore();
  }

  function drawStringLights(state, s, ox, oy) {
    // Festoon lights sagging between two poles across the yard.
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(s, s);
    const poles = [[70, 0], [1210, 0]];
    ctx.strokeStyle = '#2a2138';
    ctx.lineWidth = 3;
    for (const [px] of poles) {
      ctx.beginPath(); ctx.moveTo(px, CFG.worldHeight - 28); ctx.lineTo(px, 46); ctx.stroke();
    }
    const bulbs = 16;
    for (let i = 0; i <= bulbs; i++) {
      const t = i / bulbs;
      const x = 70 + (1210 - 70) * t;
      const y = 46 + Math.sin(t * Math.PI) * 34;
      const hue = ['#ffd23e', '#ff7b9c', '#7be3ff', '#9dff8a'][i % 4];
      const glow = ctx.createRadialGradient(x, y + 6, 0, x, y + 6, 10);
      glow.addColorStop(0, hue);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x, y + 6, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hue;
      ctx.beginPath(); ctx.arc(x, y + 6, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawFloodlights(state) {
    // Two warm cones from the yard's floodlight poles.
    for (const fx of [180, 1100]) {
      const g = ctx.createRadialGradient(fx, 60, 8, fx, 60, 320);
      g.addColorStop(0, 'rgba(255, 210, 122, 0.30)');
      g.addColorStop(1, 'rgba(255, 210, 122, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(fx - 8, 60);
      ctx.lineTo(fx - 130, CFG.worldHeight - 28);
      ctx.lineTo(fx + 130, CFG.worldHeight - 28);
      ctx.lineTo(fx + 8, 60);
      ctx.closePath(); ctx.fill();
      // The lamp head itself.
      ctx.fillStyle = '#3a3348';
      ctx.fillRect(fx - 14, 52, 28, 12);
      ctx.fillStyle = PAL.flood;
      ctx.fillRect(fx - 10, 62, 20, 4);
    }
    // Drifting dust motes catching the light.
    for (const m of state.motes) {
      const a = 0.25 + 0.35 * Math.abs(Math.sin(state.time * 0.7 + m.p));
      ctx.fillStyle = `rgba(255, 220, 160, ${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(m.x + Math.sin(state.time * 0.4 + m.p) * 12, m.y, m.s, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawGround() {
    const gy = CFG.worldHeight - 28;
    ctx.fillStyle = PAL.ground;
    ctx.fillRect(-40, gy, CFG.worldWidth + 80, 28);
    ctx.fillStyle = PAL.groundTop;
    ctx.fillRect(-40, gy, CFG.worldWidth + 80, 4);
    // Hazard stripe along the top edge of the ground.
    for (let x = -40; x < CFG.worldWidth + 40; x += 32) {
      ctx.fillStyle = (Math.floor(x / 32) % 2 === 0) ? PAL.hazardA : PAL.hazardB;
      ctx.beginPath();
      ctx.moveTo(x, gy + 4); ctx.lineTo(x + 16, gy + 4);
      ctx.lineTo(x + 8, gy + 12); ctx.lineTo(x - 8, gy + 12);
      ctx.closePath(); ctx.fill();
    }
    // Scattered yard grit (deterministic positions from the skyline hash).
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    for (let i = 0; i < 60; i++) {
      const gx = ((i * 197.3) % CFG.worldWidth);
      const gy2 = gy + 15 + ((i * 53.7) % 10);
      ctx.fillRect(gx, gy2, 3, 2);
    }
  }

  function drawConstraints(world) {
    for (const c of world.constraints) {
      if (!c.a || !c.b || c.a.dead || c.b.dead) continue;
      if (c.kind === 'rope') {
        // Sagging rope: quadratic sag between the two anchor points.
        const mx = (c.a.x + c.b.x) / 2, my = (c.a.y + c.b.y) / 2 + 14;
        ctx.strokeStyle = PAL.rope; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.quadraticCurveTo(mx, my, c.b.x, c.b.y); ctx.stroke();
      } else if (c.kind === 'spring') {
        // Zig-zag coil that stretches visibly.
        drawSpring(c.a.x, c.a.y, c.b.x, c.b.y);
      } else if (c.kind === 'chain') {
        ctx.strokeStyle = '#565664'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
      } else if (c.kind === 'axle') {
        ctx.strokeStyle = '#22222e'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
      }
    }
  }

  function drawSpring(x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const px = -uy, py = ux;
    const coils = Math.max(4, Math.floor(len / 14));
    ctx.strokeStyle = PAL.spring; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(x1, y1);
    for (let i = 1; i < coils; i++) {
      const t = i / coils;
      const off = (i % 2 === 0 ? -7 : 7);
      ctx.lineTo(x1 + dx * t + px * off, y1 + dy * t + py * off);
    }
    ctx.lineTo(x2, y2); ctx.stroke();
  }

  function drawBodies(world, state) {
    for (const b of world.bodies) {
      if (b.dead) continue;
      if (b.kind === 'anchor' || b.kind === 'ground' || b.kind === 'wall') continue;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      if (b.shape === 'circle') drawCircleBody(b, state);
      else drawPolyBody(b, state);
      ctx.restore();
      // Fuse spark + countdown ring on live bombs.
      if (b.kind === 'bomb') {
        const entry = state.bombs.find((e) => e.body === b);
        if (entry) {
          const f = Math.max(0, entry.fuse);
          ctx.save();
          ctx.translate(b.x, b.y - b.r - 8);
          ctx.strokeStyle = '#ff5c5c'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, 7, -Math.PI / 2, -Math.PI / 2 + (f / 3) * Math.PI * 2); ctx.stroke();
          const sp = 2 + Math.sin(state.time * 30) * 1.5;
          ctx.fillStyle = '#ffd23e';
          ctx.beginPath(); ctx.arc(6, -8, sp, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  function drawCircleBody(b, state) {
    if (b.kind === 'balloon') {
      // Balloon envelope + knot + string, swaying gently.
      const sway = Math.sin(state.time * 1.4 + b.id) * 3;
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.ellipse(0, 0, b.r, b.r * 1.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.35, -b.r * 0.45, b.r * 0.28, b.r * 0.18, -0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = b.colorDark;
      ctx.beginPath(); ctx.moveTo(-4, b.r * 1.15); ctx.lineTo(4, b.r * 1.15); ctx.lineTo(0, b.r * 1.35); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,233,196,0.85)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, b.r * 1.35);
      ctx.quadraticCurveTo(sway, b.r * 2.2, sway * 0.5, b.r * 3.1); ctx.stroke();
      return;
    }
    if (b.kind === 'bomb') {
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#c8a86a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -b.r); ctx.quadraticCurveTo(6, -b.r - 8, 10, -b.r - 6); ctx.stroke();
      return;
    }
    if (b.kind === 'wreckball') {
      ctx.fillStyle = '#565664';
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#33333f';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.72, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.28, 0, Math.PI * 2); ctx.fill();
      // Studs around the rim.
      ctx.fillStyle = '#77778a';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * b.r * 0.88, Math.sin(a) * b.r * 0.88, 3, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    if (b.kind === 'wheel') {
      ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6d7686';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#2e2a33'; ctx.lineWidth = 3;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * 0.9, Math.sin(a) * b.r * 0.9); ctx.stroke();
      }
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
      return;
    }
    // Generic ball: glossy sphere with a painted stripe.
    ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0.3, Math.PI - 0.3); ctx.stroke();
  }

  function drawPolyBody(b, state) {
    const vs = b.verts;
    ctx.beginPath();
    ctx.moveTo(vs[0].x, vs[0].y);
    for (let i = 1; i < vs.length; i++) ctx.lineTo(vs[i].x, vs[i].y);
    ctx.closePath();
    ctx.fillStyle = b.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = b.colorDark;
    ctx.stroke();
    if (b.kind === 'domino') {
      // Cream tile with two dark pips.
      ctx.fillStyle = PAL.dominoDot;
      ctx.beginPath(); ctx.arc(0, -12, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(0, 12, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(64,38,15,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.stroke();
      return;
    }
    if (b.kind === 'plank' || b.kind === 'wood' || b.kind === 'box') {
      // Wood grain + nail heads.
      ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(vs[0].x + 4, 0); ctx.lineTo(vs[2].x - 4, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      const hw = Math.abs(vs[1].x - vs[0].x) / 2, hh = Math.abs(vs[2].y - vs[1].y) / 2;
      if (hw > 14 && hh > 14) {
        for (const [nx, ny] of [[-hw + 7, -hh + 7], [hw - 7, -hh + 7], [-hw + 7, hh - 7], [hw - 7, hh - 7]]) {
          ctx.beginPath(); ctx.arc(nx, ny, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      return;
    }
    if (b.kind === 'stone') {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(vs[0].x + 4, vs[0].y + 4, (vs[1].x - vs[0].x) - 8, 5);
      return;
    }
    if (b.kind === 'cart') {
      // Cart bed + cab stripe + headlight glow.
      ctx.fillStyle = '#ffb347';
      ctx.fillRect(vs[0].x + 8, vs[0].y + 4, 34, 8);
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(vs[1].x - 3, 0, 4, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (b.kind === 'ramp') {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(vs[0].x + 4, vs[0].y + 2, (vs[1].x - vs[0].x) - 8, 3);
    }
    void state;
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const t = 1 - p.life / p.maxLife;
      if (p.kind === 'smoke') {
        ctx.fillStyle = `rgba(90, 74, 82, ${(0.5 * t).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      } else if (p.kind === 'fire') {
        // Additive glow so the blast reads even over the bright sky.
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.globalAlpha = t;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + t), 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = '#ffd23e'; ctx.globalAlpha = t; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawCraneJib(state) {
    const c = state.crane;
    if (!c) return;
    // The jib mast + arm drawn over the chain anchor.
    ctx.fillStyle = '#2c2740';
    ctx.fillRect(c.anchorX - 6, 0, 12, 34);
    ctx.fillRect(c.anchorX - 6, 22, 150, 8);
    ctx.fillStyle = '#ffb347';
    ctx.fillRect(c.anchorX - 6, 22, 150, 3);
    // Counterweight block + warning light on the mast top.
    ctx.fillStyle = '#3a3348';
    ctx.fillRect(c.anchorX - 46, 8, 34, 22);
    ctx.fillStyle = Math.sin(state.time * 6) > 0 ? '#ff5c5c' : '#7a2a2a';
    ctx.beginPath(); ctx.arc(c.anchorX, 4, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawVignette(w, h) {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(10,6,24,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
}
