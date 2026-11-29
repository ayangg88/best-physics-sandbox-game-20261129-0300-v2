// EMBERYARD — DOM chrome: toolbar buttons, preset buttons, sliders,
// score / chaos readouts, toasts. Pure DOM, no canvas text (crisper at 480p).

import { TOOLS, PRESETS } from './config.js';

export function buildUI(api) {
  // api: {getTool, setTool, loadPreset, getPreset, state, world, ...}
  const toolbar = document.getElementById('toolbar');
  const toolBtns = [];
  for (const t of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool';
    btn.title = t.tip;
    btn.innerHTML = `<span class="ic">${t.icon}</span><span class="nm">${t.name}</span><span class="key">[${t.key}]</span>`;
    btn.addEventListener('click', () => api.setTool(t.id));
    toolbar.appendChild(btn);
    toolBtns.push({ id: t.id, el: btn });
  }

  const presetBar = document.getElementById('presetBar');
  const presetBtns = [];
  for (const p of PRESETS) {
    const btn = document.createElement('button');
    btn.className = 'pbtn';
    btn.textContent = p.name;
    btn.title = `Load the ${p.name} scene`;
    btn.addEventListener('click', () => api.loadPreset(p.id));
    presetBar.appendChild(btn);
    presetBtns.push({ id: p.id, el: btn });
  }

  const scoreVal = document.getElementById('scoreVal');
  const smashedVal = document.getElementById('smashedVal');
  const chaosFill = document.getElementById('chaosFill');
  const chaosVal = document.getElementById('chaosVal');
  const gravSlider = document.getElementById('gravSlider');
  const gravVal = document.getElementById('gravVal');
  const windSlider = document.getElementById('windSlider');
  const windVal = document.getElementById('windVal');
  const statusLine = document.getElementById('statusLine');
  const toastEl = document.getElementById('toast');

  gravSlider.addEventListener('input', () => {
    const v = Number(gravSlider.value) / 100;
    api.setGravity(v);
    gravVal.textContent = `${v.toFixed(1)}×`;
  });
  windSlider.addEventListener('input', () => {
    const v = Number(windSlider.value);
    api.setWind(v);
    windVal.textContent = v > 0 ? `+${v}` : `${v}`;
  });

  document.getElementById('slowBtn').addEventListener('click', (ev) => {
    const on = api.toggleSlowmo();
    ev.currentTarget.classList.toggle('on', on);
  });
  document.getElementById('pauseBtn').addEventListener('click', (ev) => {
    const paused = api.togglePause();
    ev.currentTarget.classList.toggle('on', paused);
    ev.currentTarget.innerHTML = paused ? '&#9654; Resume' : '&#10074;&#10074; Pause';
  });
  document.getElementById('shakeBtn').addEventListener('click', () => api.shake());
  document.getElementById('undoBtn').addEventListener('click', () => api.undo());
  document.getElementById('clearBtn').addEventListener('click', () => api.clear());

  let toastTimer = null;
  return {
    refresh() {
      const s = api.state;
      scoreVal.textContent = String(s.score);
      smashedVal.textContent = String(s.smashed);
      const c = Math.round(s.chaos);
      chaosFill.style.width = `${c}%`;
      chaosVal.textContent = `${c}%`;
      for (const b of toolBtns) b.el.classList.toggle('active', b.id === api.getTool());
      for (const b of presetBtns) b.el.classList.toggle('active', b.id === api.getPreset());
      statusLine.textContent = api.statusText();
    },
    toast(msg) {
      toastEl.textContent = msg;
      toastEl.style.opacity = '1';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.style.opacity = '0'; }, 1800);
    },
  };
}
