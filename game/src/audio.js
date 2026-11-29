// EMBERYARD — tiny WebAudio synth: no audio files, everything is generated.
// Created lazily on the first user gesture; screenshot mode never enables it.

export function createAudio() {
  let ctx = null;
  let lastThunk = 0, lastPop = 0;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch { ctx = null; }
    return ctx;
  }

  function blip(freq, dur, type, vol) {
    const ac = ensure();
    if (!ac || ac.state === 'suspended') return;
    const t = ac.currentTime;
    const o = ac.createOscillator();
    const g = ac.createGain();
    // A touch of pitch wobble so repeated thunks never sound identical.
    const wobble = 1 + (Math.sin(performance.now() * 0.013) * 0.06);
    o.type = type; o.frequency.setValueAtTime(freq * wobble, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.55), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  return {
    unlock() { const ac = ensure(); if (ac && ac.state === 'suspended') ac.resume(); },
    thunk(power) {
      const now = performance.now();
      if (now - lastThunk < 70) return;
      lastThunk = now;
      const v = Math.min(0.22, 0.04 + power / 9000);
      blip(90 + Math.min(120, power / 40), 0.12, 'triangle', v);
    },
    pop() {
      const now = performance.now();
      if (now - lastPop < 90) return;
      lastPop = now;
      blip(660, 0.09, 'sine', 0.14);
    },
    crack() { blip(220, 0.08, 'square', 0.10); },
    boom() {
      const ac = ensure();
      if (!ac || ac.state === 'suspended') return;
      const dur = 0.6;
      const buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
      }
      const src = ac.createBufferSource();
      src.buffer = buf;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.5, ac.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.setValueAtTime(900, ac.currentTime);
      f.frequency.exponentialRampToValueAtTime(120, ac.currentTime + dur);
      src.connect(f).connect(g).connect(ac.destination);
      src.start();
      blip(55, 0.5, 'sine', 0.3);
    },
    click() { blip(880, 0.05, 'sine', 0.08); },
  };
}
