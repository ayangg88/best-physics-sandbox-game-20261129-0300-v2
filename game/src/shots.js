// EMBERYARD — deterministic screenshot scenes.
// `?shot=<name>&seed=1` builds a preset, runs a fixed pre-sim (so the capture
// catches motion mid-action), then — only AFTER the pre-sim — spawns balloons
// so they hang mid-air instead of floating off-screen. The finale bomb is
// armed to blow a quarter-second before the capture, while the fire is peak.

import { CFG } from './config.js';
import { loadPreset, spawnBalloon, spawnBomb, spawnBall, swingCrane } from './world.js';
import { stepWorld } from './physics.js';

export const SHOTS = {
  // Tall tower mid-collapse, wrecking ball swinging through, dust in the air.
  'tower-fall': { preset: 'tower', preSim: 55, after: 'balloons' },
  // Long domino chain mid-topple with balloons floating above it.
  'domino-run': { preset: 'domino', preSim: 115, after: 'balloons' },
  // Cart mid-flight off the ramp, bridge and crate tower below.
  'ramp-jump': { preset: 'ramp', preSim: 75, after: 'balloons' },
  // Bomb mid-blast: fire, smoke, debris and a visible demolition score.
  'finale': { preset: 'chaos', preSim: 120, after: 'finale' },
};

export function runShot(world, state, name, seed) {
  const shot = SHOTS[name];
  if (!shot) return false;
  loadPreset(world, state, shot.preset);
  const dt = 1 / CFG.stepHz;
  // No damage hooks during the pre-sim: resting weight alone must never
  // shred a scene before the capture (impulse magnitudes are large).
  for (let i = 0; i < shot.preSim; i++) stepWorld(world, dt, {});
  // Post-pre-sim dressing, deterministic from the same seeded rng.
  if (shot.after === 'balloons') {
    spawnBalloon(world, state, 240, 170);
    spawnBalloon(world, state, 1040, 150);
    spawnBalloon(world, state, 640, 130);
  } else if (shot.after === 'finale') {
    // Plant the show bomb right in the tower and arm it to blow 0.15 s
    // before the capture (the capture waits ~1.4 s after load).
    const bomb = spawnBomb(world, state, 330, 210);
    const entry = state.bombs.find((e) => e.body === bomb);
    if (entry) entry.fuse = 1.25;
    spawnBalloon(world, state, 150, 160);
    spawnBalloon(world, state, 1140, 140);
    spawnBall(world, state, 760, 120, 16);
  }
  // Give the tower-fall shot one more wrecking-ball push so the ball is
  // visibly mid-swing through the collapsing tower at capture time.
  if (name === 'tower-fall' && state.crane) swingCrane(state, 640);
  return true;
}
