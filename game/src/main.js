// EMBERYARD — boot + game loop. Fixed 1/60 s timestep, 4 physics substeps,
// slow-mo timescale, pause, preset switching, undo/clear, and the
// deterministic `?shot=<name>&seed=1` capture mode.

import { CFG, TOOLS } from './config.js';
import { createWorld, stepWorld, removeBody } from './physics.js';
import { createGameState, buildYard, loadPreset, updateParticles, updateBombs, damageBody, addScore, shakeYard, burstParticles } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { buildUI } from './ui.js';
import { createAudio } from './audio.js';
import { runShot, SHOTS } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot') || '';

const canvas = document.getElementById('cv');
const stage = document.getElementById('stage');
const audio = createAudio();

let world = createWorld();
let state = createGameState(seed);
let currentPreset = 'tower';
let currentTool = 'box';
let paused = false;
let slowmo = false;
let gravityScale = 1;

const renderer = createRenderer(canvas);
let ui = null;

function resetWorld(presetId) {
  const keepScore = state.score, keepSmashed = state.smashed;
  world = createWorld();
  state = createGameState(seed);
  state.score = keepScore; state.smashed = keepSmashed;
  buildYard(world, state);
  if (presetId) {
    loadPreset(world, state, presetId);
    currentPreset = presetId;
  } else {
    currentPreset = '';
  }
  // Wire state callbacks used by world.js.
  state.onToast = (msg) => ui && ui.toast(msg);
  state.onBoom = (x, y) => { audio.boom(); };
}

state.onToast = (msg) => ui && ui.toast(msg);
state.onBoom = () => audio.boom();

const api = {
  get world() { return world; },
  get state() { return state; },
  getTool: () => currentTool,
  setTool: (id) => { currentTool = id; audio.click(); ui.refresh(); },
  setToolByIndex: (i) => { if (TOOLS[i]) api.setTool(TOOLS[i].id); },
  getPreset: () => currentPreset,
  loadPreset: (id) => { resetWorld(id); ui.toast(`Preset: ${id}`); audio.click(); ui.refresh(); },
  setGravity: (v) => { gravityScale = v; world.gravity = CFG.gravity * v; },
  setWind: (v) => { world.wind = v * 6; },
  toggleSlowmo: () => { slowmo = !slowmo; return slowmo; },
  togglePause: () => { paused = !paused; return paused; },
  shake: () => { shakeYard(world, state); audio.thunk(800); },
  undo: () => {
    const b = state.undoStack.pop();
    if (!b) return;
    world.constraints = world.constraints.filter((c) => c.a !== b && c.b !== b);
    removeBody(world, b);
    ui.toast('Undone');
  },
  clear: () => {
    resetWorld('');
    ui.toast('Yard cleared — pick a preset or build free');
  },
  removeBody: (b) => {
    world.constraints = world.constraints.filter((c) => c.a !== b && c.b !== b);
    state.bombs = state.bombs.filter((e) => e.body !== b);
    removeBody(world, b);
    burstParticles(state, b.x, b.y, 8, 'dust');
  },
  statusText: () => {
    const n = world.bodies.filter((b) => !b.dead && !b.static).length;
    return `${n} parts · ${paused ? 'PAUSED' : slowmo ? 'SLOW-MO' : 'LIVE'}`;
  },
  toast: (msg) => ui && ui.toast(msg),
  onAction: () => ui.refresh(),
};

const input = createInput(canvas, {
  get world() { return world; },
  get state() { return state; },
  getTool: () => currentTool,
  setToolByIndex: (i) => api.setToolByIndex(i),
  togglePause: () => api.togglePause(),
  undo: () => api.undo(),
  audio,
  removeBody: (b) => api.removeBody(b),
  toast: (msg) => ui && ui.toast(msg),
  onAction: () => ui.refresh(),
});

ui = buildUI(api);

// ---- initial scene ----
buildYard(world, state);
if (shotName && SHOTS[shotName]) {
  runShot(world, state, shotName, seed);
  currentPreset = SHOTS[shotName].preset;
  document.getElementById('hint').style.display = 'none';
} else {
  loadPreset(world, state, 'tower');
}

// ---- sizing ----
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = stage.clientWidth, h = stage.clientHeight;
  canvas.width = Math.max(1, Math.round(w * dpr));
  canvas.height = Math.max(1, Math.round(h * dpr));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;
}
window.addEventListener('resize', resize);
resize();

// ---- main loop ----
let last = performance.now();
let acc = 0;
const FIXED = 1 / CFG.stepHz;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.time += dt;
  const scale = paused ? 0 : slowmo ? CFG.slowmoScale : 1;
  acc += dt * scale;
  let steps = 0;
  while (acc >= FIXED && steps < 3) {
    stepWorld(world, FIXED, {
      onHardImpact(a, b, power, p) {
        // Genuine hard hits only: a one-floor crate drop is ~190k per
        // contact point; only a multi-floor fall or a wrecking-ball hit
        // (250k+) cracks a part. Thunks + chaos follow from any real hit.
        if (power > 250000) {
          const victim = a.hp < b.hp ? a : b;
          if (victim.hp < 90 && victim.hp > 0) {
            damageBody(world, state, victim, 1);
            if (victim.dead) { audio.crack(); addScore(state, 0, null); }
          }
        }
        audio.thunk(power);
        state.chaos = Math.min(100, state.chaos + power / 60000);
        if (power > 250000) burstParticles(state, p.x, p.y, 3, 'dust');
      },
    });
    updateBombs(world, state, FIXED);
    updateParticles(state, FIXED);
    state.chaos = Math.max(0, state.chaos - CFG.chaosDecay * FIXED);
    state.shake = Math.max(0, state.shake - 42 * FIXED);
    acc -= FIXED;
    steps++;
  }
  if (steps === 3) acc = 0; // drop backlog instead of spiralling
  // Ambient dust drifts even while paused (it is decoration, not physics).
  for (const f of state.floaters) {
    f.x += Math.sin(state.time * 0.3 + f.phase) * f.drift * dt * 0.2;
  }
  const view = { w: canvas.width, h: canvas.height };
  renderer.render(world, state, view, { drag: input.drag, aim: input.aim });
  ui.refresh();
}
requestAnimationFrame(frame);

// Test / debug handle (used by the local capture script, harmless in play).
window.__emberyard = {
  get world() { return world; },
  get state() { return state; },
  get shot() { return shotName; },
  ready: () => world.bodies.length > 0,
};
