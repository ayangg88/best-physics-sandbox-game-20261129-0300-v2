# EMBERYARD — Dusk Demolition Sandbox

![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ayangg88/best-physics-sandbox-game-20261129-0300-v2/reward.svg)

A physics sandbox game built for the [make.fun](https://make.fun) bounty
**best-physics-sandbox-game-20261129-0300** — "Make the best physics sandbox game".

Referral code: `ye9vf8mj`

## The game

It is dusk in the Emberyard, a demolition yard under a purple-to-amber sky.
String lights sag between floodlight poles, the city glows behind you, and
everything you build is waiting to be knocked down — by a swinging wrecking
ball, a lit bomb, or your own flung crates.

- **Custom 2D impulse physics engine**, written from scratch for this game:
  circles, boxes and convex polygons, SAT collision, accumulated normal +
  friction impulses, restitution bias captured when a contact first appears,
  one pass of positional correction, 4 fixed substeps per frame, seeded RNG —
  fully deterministic.
- **12 tools**: Box, Ball, Plank, Wheel, Rope, Spring, Bomb, Wrecking Ball
  (crane), Balloon, Splash (water), Eraser, Grab/Drag. Drag to aim and throw.
- **Crane with a swinging wrecking ball** on a real chain, explosives with
  fire + smoke + debris, domino chains, stackable towers, a drivable cart
  that rolls off a ramp and flies, springs and ropes that visibly stretch.
- **DEMOLITION SCORE** + **CHAOS meter**: parts smashed, towers toppled and
  bombs blown all count. Shake the yard when you want more chaos.
- **6 presets**: Tower, Bridge, Domino Run, Castle, Ramp Jump, Chaos Yard.
- **Synthesized sound**: tiny WebAudio blips, thunks, cracks and booms —
  no audio files.
- **Deterministic screenshots**: `?shot=<name>&seed=1` rebuilds a scene and
  pre-simulates it, so every capture catches motion mid-action.

## How to play

Open `game/index.html` via any static server (or `node serve.ts`, then
http://localhost:8080). Pick a tool from the bottom toolbar (keys 1–9, 0, -,
=), drag on the canvas to place and throw, click to plant bombs and release
balloons. Space pauses, U undoes. Gravity and wind sliders live in the
control strip; Slow-Mo, Shake, Undo and Clear are there too.

## Files

- `game/index.html` — the page and all DOM chrome
- `game/src/` — the game, split by concern: `config.js` (palette, tools,
  presets), `random.js` (seeded RNG), `physics.js` (impulse engine),
  `world.js` (yard, presets, crane, cart, explosions), `render.js` (dusk
  visuals), `input.js` (mouse/touch), `ui.js` (toolbar + HUD), `shots.js`
  (deterministic screenshot scenes), `audio.js` (WebAudio synth),
  `main.js` (boot + fixed-timestep loop)
- `main.ts` — hands `game/` + `screenshots/` to the make.fun grader
- `serve.ts` — tiny static server for local play
- `shots.json` — the four screenshot scenes
- `screenshots/` — the four captured renders (cover first by name)

## Originality

Every name, colour, sound and line of physics in this entry was made for
EMBERYARD. No assets, art, music or code are copied from any existing game.

## License

MIT — see `LICENSE`.
