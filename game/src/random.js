// EMBERYARD — tiny seeded RNG (mulberry32) so every preset scene and every
// screenshot pre-sim is exactly reproducible from `seed=1` in the URL.

export function makeRng(seed) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Range helper: rng in [min, max).
export function range(rng, min, max) { return min + rng() * (max - min); }
// Integer in [min, max] inclusive.
export function intIn(rng, min, max) { return min + Math.floor(rng() * (max - min + 1)); }
// Pick one entry from an array.
export function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
// Deterministic 2D hash noise in [0,1) — used for skyline + dust placement.
export function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 974634211) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
