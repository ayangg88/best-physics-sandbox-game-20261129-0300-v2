// EMBERYARD — mouse / touch input: tool placement, drag-to-aim, grab-and-fling.
// Coordinates are converted from screen space into the 1280x480 yard space.

import { CFG } from './config.js';
import { spawnBox, spawnBall, spawnPlank, spawnWheel, spawnBalloon, spawnBomb, spawnWater, tieRope, tieSpring, swingCrane } from './world.js';

export function createInput(canvas, api) {
  // api: {world, state, getTool, setTool, audio, onAction}
  let dragging = null;   // {x0,y0,x1,y1, tool}
  let grabBody = null;
  let grabOffset = { x: 0, y: 0 };
  let ropeStart = null;  // body picked for rope/spring
  let lastPos = { x: 0, y: 0 };

  function toWorld(ev) {
    const rect = canvas.getBoundingClientRect();
    const cx = (ev.clientX - rect.left) / rect.width;
    const cy = (ev.clientY - rect.top) / rect.height;
    // The renderer letterboxes the 1280x480 yard; invert that mapping.
    const s = Math.min(rect.width / CFG.worldWidth, rect.height / CFG.worldHeight);
    const ox = (rect.width - CFG.worldWidth * s) / 2;
    const oy = (rect.height - CFG.worldHeight * s) / 2;
    return {
      x: (ev.clientX - rect.left - ox) / s,
      y: (ev.clientY - rect.top - oy) / s,
    };
  }

  function bodyAt(x, y) {
    let best = null, bestD = Infinity;
    for (const b of api.world.bodies) {
      if (b.dead || b.static || b.kind === 'anchor') continue;
      const dx = b.x - x, dy = b.y - y;
      const r = b.shape === 'circle' ? b.r : 46;
      const d = Math.hypot(dx, dy);
      if (d < r + 14 && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }

  function onDown(ev) {
    api.audio.unlock();
    const p = toWorld(ev);
    lastPos = p;
    const tool = api.getTool();
    if (tool === 'grab') {
      grabBody = bodyAt(p.x, p.y);
      if (grabBody) {
        grabOffset = { x: grabBody.x - p.x, y: grabBody.y - p.y };
        grabBody.sleep = 0;
      }
      return;
    }
    if (tool === 'eraser') {
      const b = bodyAt(p.x, p.y);
      if (b) { api.removeBody(b); api.audio.pop(); }
      return;
    }
    if (tool === 'bomb' || tool === 'balloon' || tool === 'water') {
      placeInstant(tool, p);
      return;
    }
    if (tool === 'wreck') {
      swingCrane(api.state, p.x);
      api.audio.click();
      api.toast('Wrecking ball swinging!');
      return;
    }
    if (tool === 'rope' || tool === 'spring') {
      const b = bodyAt(p.x, p.y);
      if (b) { ropeStart = b; dragging = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, tool }; }
      return;
    }
    dragging = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, tool };
  }

  function placeInstant(tool, p) {
    if (tool === 'bomb') { spawnBomb(api.world, api.state, p.x, p.y); api.toast('Bomb planted — 3 s fuse!'); }
    if (tool === 'balloon') { spawnBalloon(api.world, api.state, p.x, p.y); api.audio.pop(); }
    if (tool === 'water') { spawnWater(api.world, api.state, p.x, p.y); api.audio.pop(); }
    api.onAction();
  }

  function onMove(ev) {
    const p = toWorld(ev);
    lastPos = p;
    if (grabBody) {
      // Drag the body toward the cursor with a springy pull; fling on release.
      const tx = p.x + grabOffset.x, ty = p.y + grabOffset.y;
      grabBody.vx += (tx - grabBody.x) * 0.35;
      grabBody.vy += (ty - grabBody.y) * 0.35;
      grabBody.vx *= 0.82; grabBody.vy *= 0.82;
      grabBody.sleep = 0;
      return;
    }
    if (dragging) { dragging.x1 = p.x; dragging.y1 = p.y; }
  }

  function onUp(ev) {
    const p = toWorld(ev);
    if (grabBody) {
      // Fling: keep the last drag velocity, capped so nothing tunnels.
      const cap = 1400;
      grabBody.vx = Math.max(-cap, Math.min(cap, grabBody.vx));
      grabBody.vy = Math.max(-cap, Math.min(cap, grabBody.vy));
      grabBody = null;
      return;
    }
    if (!dragging) return;
    const d = dragging;
    dragging = null;
    const dx = p.x - d.x0, dy = p.y - d.y0;
    const len = Math.hypot(dx, dy);
    if (d.tool === 'rope' || d.tool === 'spring') {
      const target = bodyAt(p.x, p.y);
      if (ropeStart && target && target !== ropeStart) {
        if (d.tool === 'rope') tieRope(api.world, api.state, ropeStart, target);
        else tieSpring(api.world, api.state, ropeStart, target);
        api.audio.click();
        api.toast(d.tool === 'rope' ? 'Tied with rope' : 'Spring attached');
      }
      ropeStart = null;
      return;
    }
    // Drag direction = throw direction; length = power.
    const vx = dx * 4, vy = dy * 4;
    if (d.tool === 'box') {
      const b = spawnBox(api.world, api.state, d.x0, d.y0, 44, 44, 'wood');
      b.vx = vx; b.vy = vy;
    } else if (d.tool === 'ball') {
      const b = spawnBall(api.world, api.state, d.x0, d.y0, 17);
      b.vx = vx; b.vy = vy;
    } else if (d.tool === 'plank') {
      const angle = len > 12 ? Math.atan2(dy, dx) : 0;
      const b = spawnPlank(api.world, api.state, d.x0, d.y0, angle, Math.max(80, Math.min(200, len + 60)));
      b.vx = vx * 0.4; b.vy = vy * 0.4;
    } else if (d.tool === 'wheel') {
      const b = spawnWheel(api.world, api.state, d.x0, d.y0, 26);
      b.vx = vx; b.vy = vy;
    }
    if (len > 8) api.audio.click();
    api.onAction();
  }

  canvas.addEventListener('pointerdown', (ev) => { canvas.setPointerCapture(ev.pointerId); onDown(ev); });
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { grabBody = null; dragging = null; ropeStart = null; });
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

  window.addEventListener('keydown', (ev) => {
    if (ev.key >= '1' && ev.key <= '9') api.setToolByIndex(Number(ev.key) - 1);
    else if (ev.key === '0') api.setToolByIndex(9);
    else if (ev.key === '-') api.setToolByIndex(10);
    else if (ev.key === '=') api.setToolByIndex(11);
    else if (ev.key === ' ') { ev.preventDefault(); api.togglePause(); }
    else if (ev.key.toLowerCase() === 'u') api.undo();
  });

  return {
    get drag() { return dragging; },
    get grab() { return grabBody; },
    get aim() { return lastPos; },
  };
}
