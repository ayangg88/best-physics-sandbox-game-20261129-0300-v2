// EMBERYARD — shared constants, palette and tool / preset definitions.
// All values are tuned for a 1280x480 stage but scale to any window size.

export const CFG = {
  gravity: 980,          // px / s^2 at slider 1.0x
  substeps: 4,           // physics substeps per 60 Hz frame
  stepHz: 60,
  solverIterations: 10,  // velocity-solver passes per substep
  positionalFactor: 0.6, // positional correction, ONE pass (deep stacks stay calm)
  positionalSlop: 0.5,   // px of penetration forgiven before correction
  maxBodies: 260,
  maxParticles: 700,
  bombRadius: 170,
  bombPower: 950,
  breakImpulse: 60000,    // accumulated normal impulse that counts as a real hit
  // (resting weight alone is ~8k per substep for a crate; a one-floor drop
  // is ~190k; only hits above this feed sound / chaos / dust at all)
  chaosDecay: 6,         // chaos points lost per second
  slowmoScale: 0.22,
  worldWidth: 1280,      // logical yard width; the stage scales to fit
  worldHeight: 480,
};

// Dusk palette — deep indigo sky melting into amber at the horizon.
export const PAL = {
  skyTop: '#191736',
  skyMid: '#3a2350',
  skyLow: '#b4502e',
  horizon: '#ff9a3c',
  sunCore: '#ffd98a',
  ground: '#241d2e',
  groundTop: '#3a2c33',
  hazardA: '#ffbf3e',
  hazardB: '#2b2135',
  flood: '#ffd27a',
  wood: '#c98a4b',
  woodDark: '#9a6530',
  metal: '#8d97a8',
  metalDark: '#5d6675',
  stone: '#b7a99a',
  stoneDark: '#8a7c6c',
  domino: '#fff3d6',
  dominoDot: '#40260f',
  ballRed: '#ff4d5e',
  ballBlue: '#3fa9ff',
  ballGreen: '#7be382',
  ballYellow: '#ffd23e',
  bomb: '#23232e',
  rope: '#d8c08a',
  spring: '#e8e8f0',
  water: '#4db2ff',
  cart: '#ff7b2e',
  wheel: '#2e2a33',
};

// The twelve tools in toolbar order. `key` is the keyboard shortcut.
export const TOOLS = [
  { id: 'box',     name: 'Box',       icon: '\u25A0', key: '1', tip: 'Drag to drop a wooden crate' },
  { id: 'ball',    name: 'Ball',      icon: '\u25CF', key: '2', tip: 'Drag to lob a bouncy ball' },
  { id: 'plank',   name: 'Plank',     icon: '\u25AC', key: '3', tip: 'Drag to lay a long plank' },
  { id: 'wheel',   name: 'Wheel',     icon: '\u2299', key: '4', tip: 'Drag to roll a heavy wheel' },
  { id: 'rope',    name: 'Rope',      icon: '\u223F', key: '5', tip: 'Drag between two parts to tie them' },
  { id: 'spring',  name: 'Spring',    icon: '\u301C', key: '6', tip: 'Drag between two parts to spring them' },
  { id: 'bomb',    name: 'Bomb',      icon: '\u{1F4A3}', key: '7', tip: 'Click to plant a bomb (3 s fuse)' },
  { id: 'wreck',   name: 'Wreck Ball',icon: '\u2693', key: '8', tip: 'Click to swing the crane ball here' },
  { id: 'balloon', name: 'Balloon',   icon: '\u{1F388}', key: '9', tip: 'Click to release a floating balloon' },
  { id: 'water',   name: 'Splash',    icon: '\u{1F4A7}', key: '0', tip: 'Click to splash a burst of water' },
  { id: 'eraser',  name: 'Eraser',    icon: '\u232B',  key: '-', tip: 'Click a part to remove it' },
  { id: 'grab',    name: 'Grab',      icon: '\u270B',  key: '=', tip: 'Drag parts around, fling them!' },
];

// The six preset scenes.
export const PRESETS = [
  { id: 'tower',   name: 'Tower' },
  { id: 'bridge',  name: 'Bridge' },
  { id: 'domino',  name: 'Domino Run' },
  { id: 'castle',  name: 'Castle' },
  { id: 'ramp',    name: 'Ramp Jump' },
  { id: 'chaos',   name: 'Chaos Yard' },
];

// Material presets: restitution, friction, density, breakable?
export const MATERIALS = {
  wood:   { restitution: 0.08, friction: 0.55, density: 1.0,  hp: 3 },
  metal:  { restitution: 0.25, friction: 0.30, density: 2.2,  hp: 6 },
  stone:  { restitution: 0.02, friction: 0.80, density: 2.8,  hp: 8 },
  domino: { restitution: 0.05, friction: 0.40, density: 0.9,  hp: 2 },
  rubber: { restitution: 0.72, friction: 0.60, density: 0.8,  hp: 99 },
  balloon:{ restitution: 0.30, friction: 0.10, density: 0.05, hp: 1 },
  water:  { restitution: 0.10, friction: 0.05, density: 0.6,  hp: 99 },
  bomb:   { restitution: 0.15, friction: 0.50, density: 1.4,  hp: 99 },
};
