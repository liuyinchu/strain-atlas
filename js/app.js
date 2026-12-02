import { Observatory, viewNames } from './scene.js?v=2';
import {
  missions,
  eventTypes,
  ephemeris,
  armPatterns,
  delay,
  polarization,
  waveform,
  responses,
  timeText,
  waveKinematics,
} from './science.js';
import { parts } from './spacecraft.js';
import { icon, icons } from './icons.js?v=2';
import {
  bindWorkspace,
  closeLayers,
  placeAllSegmented,
  placeSegmented,
  softenChange,
  syncFullscreen,
  syncView,
} from './workspace-ui.js?v=2';

const $ = (id) => document.getElementById(id),
  all = (q) => Array.from(document.querySelectorAll(q));
const q = new URLSearchParams(location.search);
const valid = (dict, key, fallback) => (Object.hasOwn(dict, key) ? key : fallback);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const numericParam = (key) => {
  const value = Number(q.get(key));
  return Number.isFinite(value) ? value : 0;
};
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const initialProgress = clamp(numericParam('t'), 0, 1);

const state = {
  mission: valid(missions, q.get('mission'), 'tianqin'),
  view: valid(viewNames, q.get('view'), 'formation'),
  days: Math.max(0, numericParam('days')),
  orbitRunning: false,
  rate: 1,
  event: valid(eventTypes, q.get('event'), 'chirp'),
  progress: initialProgress,
  activeEvent: q.has('t') || q.get('view') === 'source',
  eventRunning: false,
  sat: clamp(Math.trunc(numericParam('sat')), 0, 2),
  part: valid(parts, q.get('part'), 'optics'),
  explode: q.get('explode') === '1',
  equal: q.get('scale') === 'true',
  layers: { links: true, orbits: true, labels: true, waves: true },
  reduced: motionPreference.matches,
};

const captures = [
  ['tianqin', 'formation', '天琴 · 地心编队'],
  ['lisa', 'orbit', 'LISA · 日心轨道'],
  ['tianqin', 'craft', '天琴 · 载荷分解'],
  ['lisa', 'craft', 'LISA · 航天器特写'],
  ['lisa', 'formation', 'LISA · 引力波入射'],
  ['tianqin', 'orbit', '天琴 · 轨道全景'],
  ['source', 'chirp', '双黑洞 · 旋近阶段'],
  ['source', 'binary', '双白矮星 · 轨道运动'],
  ['source', 'packet', '窄带波包 · 横向偏振'],
];

let lab = null,
  toastTimer = 0,
  graphDirty = true,
  exportBusy = false;

function notice(msg) {
  clearTimeout(toastTimer);
  const toast = $('toast');
  const host =
    document.fullscreenElement || document.querySelector('.full-window') || document.body;
  if (toast.parentElement !== host) host.append(toast);
  $('toast-text').textContent = msg;
  toast.classList.add('show');
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
}

function setPressed(selector, current, key) {
  all(selector).forEach((el) =>
    el.setAttribute('aria-pressed', String(el.dataset[key] === current))
  );
}

function setRadio(containerId, attr, value) {
  const container = $(containerId);
  if (!container) return;
  const target = String(value);
  for (const el of container.querySelectorAll('[role="radio"]')) {
    const active = el.dataset[attr] === target;
    el.setAttribute('aria-checked', String(active));
    el.tabIndex = active ? 0 : -1;
  }
  placeSegmented(container);
}

function button(id, shape, label) {
  const el = $(id);
  el.querySelector('i').innerHTML = icon(shape);
  el.querySelector('span').textContent = label;
}

function optionsForCraft() {
  const group = $('satellite-choice');
  const code = missions[state.mission].code;
  group.querySelectorAll('[data-sat]').forEach((btn, i) => {
    btn.textContent = code + '–0' + (i + 1);
  });
  setRadio('satellite-choice', 'sat', state.sat);
}

function syncLayerIndicators() {
  const modified =
    state.equal || Object.values(state.layers).some((enabled) => !enabled);
  $('layers-dot').hidden = !modified;
  $('layers-reset').hidden = !modified;
}

function updateInfo() {
  const s = state,
    m = missions[s.mission],
    ev = eventTypes[s.event],
    craft = s.view === 'craft',
    source = s.view === 'source',
    code = m.code + '–0' + (s.sat + 1);

  document.documentElement.dataset.mission = s.mission;
  document.documentElement.dataset.view = s.view;

  setPressed('[data-mission]', s.mission, 'mission');
  syncView(s.view, viewNames[s.view]);
  setPressed('[data-part]', s.part, 'part');
  setRadio('orbit-rate', 'rate', s.rate);
  setRadio('satellite-choice', 'sat', s.sat);
  setRadio('event-select', 'event', s.event);
  setRadio('source-choice', 'event', s.event);

  $('crumb-mission').textContent = m.name;
  $('mission-orbit-tag').textContent = s.mission === 'tianqin' ? '地心 · 3 星' : '日心 · 3 星';

  $('scene-kicker').replaceChildren(
    document.createElement('b'),
    document.createTextNode(
      (source ? ev.en : m.en) +
        ' / ' +
        (source
          ? 'WAVE SOURCE'
          : craft
            ? 'SPACECRAFT'
            : s.mission === 'tianqin'
              ? 'GEOCENTRIC'
              : 'HELIOCENTRIC')
    )
  );
  $('mission-title').textContent = source ? ev.name : craft ? code : m.name;
  $('scene-caption').textContent = source
    ? s.event === 'packet'
      ? '自由粒子环的横向偏振响应'
      : '双星轨道与引力波相位联动'
    : craft
      ? m.name + ' · 双望远镜无拖曳航天器'
      : s.mission === 'tianqin'
        ? '地球轨道三航天器激光干涉阵列'
        : '太阳轨道三航天器激光干涉阵列';

  $('arm-number').textContent = Math.round(m.arm).toLocaleString('en-US');
  $('metric-radius').textContent = m.radiusText;
  $('metric-period').textContent = m.period.toFixed(2) + ' d';
  $('metric-delay').textContent = delay(s.mission).toFixed(s.mission === 'tianqin' ? 3 : 2) + ' s';

  $('geometry-panel').hidden = craft || source;
  $('orbit-panel').hidden = craft || source;
  $('source-panel').hidden = !source;
  $('instrument-panel').hidden = !craft;

  $('inspect-open').querySelector('span').textContent = craft
    ? '部件构造'
    : source
      ? '波源参数'
      : '阵列参数';
  $('sheet-title').textContent = craft ? code + ' · 观测参数' : m.name + ' · 观测参数';
  $('craft-id').textContent = code;
  $('response-node').textContent = code;
  $('part-en').textContent = parts[s.part].en;
  $('part-description').textContent = parts[s.part].txt;
  $('explode').checked = s.explode;
  $('source-band').textContent = ev.band;
  $('source-description').textContent = ev.description;

  $('stage-key').hidden = craft || source;
  $('equal-row').hidden = craft || source;
  $('equal').checked = s.equal;

  const scale = $('scale-control');
  scale.disabled = craft || source || !lab;
  if (scale.disabled) scale.removeAttribute('aria-pressed');
  else scale.setAttribute('aria-pressed', String(s.equal));
  scale.querySelector('i').innerHTML = icon(craft ? 'cube' : source ? 'waveform' : 'ruler');
  scale.title = scale.disabled ? '当前显示方式' : s.equal ? '切回展示比例' : '查看等比距离';

  const playing = s.orbitRunning || s.eventRunning;
  $('simulation-status').textContent = s.eventRunning
    ? '事件播放中'
    : s.orbitRunning
      ? '轨道推演中'
      : '模拟就绪';
  $('simulation-status').parentElement.dataset.active = String(playing);

  $('scale-chip').textContent = source
    ? '波源示意'
    : craft
      ? s.explode
        ? '分解视图'
        : '概念模型'
      : s.equal
        ? '距离等比'
        : '展示比例';

  $('seek').value = Math.round(s.progress * 1000);
  $('event-select').title = ev.description + ' ' + ev.band;

  button('orbit-play', s.orbitRunning ? 'pause' : 'play', s.orbitRunning ? '暂停轨道' : '推进轨道');
  $('orbit-play').setAttribute('aria-pressed', String(s.orbitRunning));

  const evShape = s.eventRunning ? 'pause' : 'play';
  const evLabel = s.eventRunning ? '暂停事件' : s.progress >= 1 ? '重播事件' : '播放事件';
  button('event-play', evShape, evLabel);
  button('source-play', evShape, evLabel);
  $('event-play').setAttribute('aria-pressed', String(s.eventRunning));
  $('source-play').setAttribute('aria-pressed', String(s.eventRunning));

  updateTimes();
  all('#layer-pop input[data-layer]').forEach((el) => {
    el.checked = state.layers[el.dataset.layer];
    el.disabled =
      (craft && ['links', 'waves'].includes(el.dataset.layer)) ||
      (source &&
        (el.dataset.layer === 'links' || (s.event === 'packet' && el.dataset.layer === 'waves')));
    el.parentElement.style.opacity = el.disabled ? '.42' : '';
  });
  syncLayerIndicators();
  if (!lab && $('viewport').classList.contains('is-still')) stillView();
  graphDirty = true;
  requestAnimationFrame(placeAllSegmented);
}

function currentDiffAt(u) {
  const ep = ephemeris(state.mission, state.days);
  const pat = armPatterns(ep.local, polarization(state.event));
  const h = waveform(state.event, u);
  const arm = responses(pat, h);
  const diff = arm[state.sat] - arm[(state.sat + 2) % 3];
  const pm = diff * missions[state.mission].arm * 1e-6;
  return { h, diff, pm };
}

function updateTimes() {
  $('orbit-time').textContent = 'T + ' + state.days.toFixed(2) + ' d';
  const e = eventTypes[state.event],
    t = timeText(state.progress * e.duration);
  const frequency = waveKinematics(state.event, state.progress).frequency;
  const { h, diff, pm: rawPm } = currentDiffAt(state.progress);

  $('source-f').textContent = (frequency * 1000).toFixed(2) + ' mHz';
  $('source-plus').textContent = (h[0] >= 0 ? '+' : '') + h[0].toFixed(3) + ' ×10⁻²¹';
  $('source-cross').textContent = (h[1] >= 0 ? '+' : '') + h[1].toFixed(3) + ' ×10⁻²¹';

  const pm = state.activeEvent ? rawPm : 0;
  $('measurement-value').innerHTML = (pm > 0 ? '+' : '') + pm.toFixed(3) + ' <small>pm</small>';
  $('measurement-status').textContent = state.activeEvent
    ? missions[state.mission].code + '–0' + (state.sat + 1)
    : '等待事件';
  $('measurement-value').parentElement.classList.toggle('active', state.activeEvent);

  const fill = $('strain-fill');
  if (fill) {
    const norm = state.activeEvent ? clamp(diff / 0.85, -1, 1) : 0;
    const widthPct = Math.abs(norm) * 50;
    fill.style.left = (norm >= 0 ? 50 : 50 - widthPct) + '%';
    fill.style.width = widthPct.toFixed(1) + '%';
    fill.style.background =
      norm >= 0
        ? 'linear-gradient(90deg, #94e2d5, #89dceb)'
        : 'linear-gradient(90deg, #b4befe, #74c7ec)';
  }

  $('event-time').textContent = t + ' / ' + timeText(e.duration);
  $('seek').setAttribute('aria-valuetext', t + '，总时长 ' + timeText(e.duration));
}

function pick(key) {
  if (key === 'formation') {
    setView('formation');
    return;
  }
  if (key.startsWith('sat')) {
    state.sat = Number(key.slice(3));
    setView('craft');
  } else if (parts[key]) choosePart(key);
}

function choosePart(key) {
  state.part = key;
  if (key === 'inertial') state.explode = true;
  updateInfo();
  softenChange(document.querySelector('#instrument-panel .info-card'), 3);
}

function setView(view) {
  if (view === state.view) return;
  const sharedFrame =
    state.mission === 'tianqin' &&
    ['formation', 'orbit'].includes(state.view) &&
    ['formation', 'orbit'].includes(view);
  if (!sharedFrame) lab?.freezeView();
  closeLayers();
  state.view = view;
  if (view === 'craft' || view === 'source') state.orbitRunning = false;
  if (view === 'source') state.activeEvent = true;
  optionsForCraft();
  updateInfo();
  lab?.configure(true, sharedFrame);
  softenChange(document.querySelector('.mission-heading'));
  const activePanel =
    view === 'craft'
      ? $('instrument-panel')
      : view === 'source'
        ? $('source-panel')
        : $('geometry-panel');
  softenChange(activePanel, 5);
}

function changeMission(id) {
  if (state.mission === id) return;
  lab?.freezeView();
  closeLayers();
  state.mission = id;
  state.days = 0;
  state.sat = 0;
  state.orbitRunning = false;
  optionsForCraft();
  updateInfo();
  lab?.configure(true);
  softenChange(document.querySelector('.mission-heading'));
  softenChange($('geometry-panel')?.querySelector('.lead-metric'), 3);
}

function selectEvent(nextEvent) {
  if (!Object.hasOwn(eventTypes, nextEvent) || state.event === nextEvent) return;
  if (state.view === 'source') lab?.freezeView();
  state.event = nextEvent;
  state.progress = 0;
  state.activeEvent = state.view === 'source';
  state.eventRunning = false;
  updateInfo();
  if (state.view === 'source') {
    softenChange(document.querySelector('.mission-heading'));
    softenChange(document.querySelector('#source-panel .info-card'), 3);
  }
}

function captureName() {
  return (
    (state.view === 'source' ? 'source-' + state.event : state.mission + '-' + state.view) + '.png'
  );
}

function stillView() {
  const path = './captures/' + captureName();
  $('viewport').style.backgroundImage = 'url("' + path + '")';
}

function playEvent() {
  if (!state.eventRunning && state.progress >= 1) state.progress = 0;
  state.activeEvent = true;
  state.eventRunning = !state.eventRunning;
  updateInfo();
}

function resetCameraAction() {
  if (!lab) return;
  lab.resetCamera(true);
  notice('已复位视角');
}

function toggleExplodeShortcut() {
  if (!lab || state.view !== 'craft') return;
  state.explode = !state.explode;
  if (!state.explode && state.part === 'inertial') state.part = 'optics';
  updateInfo();
  notice(state.explode ? '已展开航天器结构' : '已复原装配视图');
}

icons();
bindWorkspace(captures, setView, {
  playEvent,
  resetCamera: resetCameraAction,
  toggleExplode: toggleExplodeShortcut,
});

motionPreference.addEventListener('change', (e) => {
  state.reduced = e.matches;
  if (e.matches) lab?.finishMotion();
});

const partIcons = { solar: 'sun', optics: 'optic', inertial: 'cube', propulsion: 'thrust' };
for (const [id, p] of Object.entries(parts)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.part = id;
  b.innerHTML = icon(partIcons[id]) + '<span>' + p.name + '</span>';
  b.addEventListener('click', () => choosePart(id));
  $('part-list').append(b);
}
optionsForCraft();

try {
  lab = new Observatory($('viewport'), $('annotations'), state, pick);
} catch (error) {
  console.warn('三维场景不可用', error);
  $('viewport').querySelector('canvas:not(.annotations)')?.remove();
  $('fallback').hidden = false;
  $('viewport').classList.add('is-still');
  $('export').querySelector('span').textContent = '保存示例图';
  stillView();
  for (const id of ['layers-btn', 'reset-view', 'orbit-play', 'explode']) $(id).disabled = true;
  all('#orbit-rate button, #satellite-choice button').forEach((b) => (b.disabled = true));
}
updateInfo();

all('[data-mission]').forEach((b) =>
  b.addEventListener('click', () => changeMission(b.dataset.mission))
);
all('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

$('reset-view').addEventListener('click', resetCameraAction);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) {
    document.querySelector('.full-window')?.classList.remove('full-window');
    syncFullscreen();
  }
});

all('#layer-pop [data-layer]').forEach((el) =>
  el.addEventListener('change', () => {
    state.layers[el.dataset.layer] = el.checked;
    syncLayerIndicators();
  })
);

$('layers-reset').addEventListener('click', () => {
  state.layers = { links: true, orbits: true, labels: true, waves: true };
  if (state.equal) {
    state.equal = false;
    lab?.configure(false);
  }
  updateInfo();
  notice('已恢复默认图层');
});

$('scale-control').addEventListener('click', () => $('equal').click());
$('equal').addEventListener('change', (e) => {
  state.equal = e.target.checked;
  lab?.configure(false);
  updateInfo();
});

$('explode').addEventListener('change', (e) => {
  state.explode = e.target.checked;
  if (!state.explode && state.part === 'inertial') state.part = 'optics';
  updateInfo();
});

all('#satellite-choice [data-sat]').forEach((btn) =>
  btn.addEventListener('click', () => {
    state.sat = Number(btn.dataset.sat);
    updateInfo();
  })
);

$('orbit-play').addEventListener('click', () => {
  state.orbitRunning = !state.orbitRunning;
  updateInfo();
});

all('#orbit-rate [data-rate]').forEach((btn) =>
  btn.addEventListener('click', () => {
    state.rate = Number(btn.dataset.rate);
    setRadio('orbit-rate', 'rate', state.rate);
  })
);

all('#event-select [data-event], #source-choice [data-event]').forEach((btn) =>
  btn.addEventListener('click', () => selectEvent(btn.dataset.event))
);

$('source-play').addEventListener('click', playEvent);
$('event-play').addEventListener('click', playEvent);

$('seek').addEventListener('input', (e) => {
  const next = Number(e.target.value) / 1000;
  const transportChanged =
    state.eventRunning || !state.activeEvent || state.progress === 1 || next === 1;
  state.progress = next;
  state.eventRunning = false;
  state.activeEvent = true;
  if (transportChanged) updateInfo();
  else {
    graphDirty = true;
    updateTimes();
  }
});

$('seek').addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    playEvent();
  }
});

$('stage-export').addEventListener('click', () => $('export').click());
document.addEventListener('fullscreenchange', syncFullscreen);
$('fullscreen').addEventListener('click', async () => {
  const panel = document.querySelector('.stage-shell');
  if (document.fullscreenElement) {
    await document.exitFullscreen();
    return;
  }
  if (panel.classList.contains('full-window')) {
    panel.classList.remove('full-window');
    syncFullscreen();
    return;
  }
  try {
    if (panel.requestFullscreen) {
      await panel.requestFullscreen();
      return;
    }
  } catch {
    /* Embedded browsers can restrict fullscreen. */
  }
  panel.classList.add('full-window');
  syncFullscreen();
});

$('export').addEventListener('click', async () => {
  if (exportBusy) return;
  exportBusy = true;
  const b = $('export');
  b.disabled = true;
  b.setAttribute('aria-busy', 'true');
  const label = b.querySelector('span'),
    normalLabel = label.textContent;
  label.textContent = '导出中';
  try {
    paintSignal();
    const file = captureName();
    const url = lab ? URL.createObjectURL(await lab.capture(graph)) : './captures/' + file;
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    document.body.append(a);
    a.click();
    a.remove();
    if (lab) setTimeout(() => URL.revokeObjectURL(url), 60000);
    notice(lab ? '已导出 2560 × 1440 PNG' : '已保存静态示例图');
  } catch (err) {
    console.error(err);
    notice('图像导出失败，请重新尝试');
  } finally {
    exportBusy = false;
    b.disabled = false;
    b.removeAttribute('aria-busy');
    label.textContent = normalLabel;
  }
});

/* =========================================================
   Stripe-Precision Waveform Chart
   ========================================================= */
const graph = $('signal-graph'),
  g = graph.getContext('2d');
const cached = { key: '', series: null };
let hoverTime = null;
const seek = $('seek'),
  tip = $('trace-tip');

function showSample(event) {
  const r = seek.getBoundingClientRect();
  if (!r.width) return;
  const u = event ? clamp((event.clientX - r.left) / r.width, 0, 1) : state.progress;
  hoverTime = u;
  const { h, pm } = currentDiffAt(u);
  const hp = h[0];
  tip.textContent =
    timeText(eventTypes[state.event].duration * u) +
    ' · h₊ ' +
    (hp >= 0 ? '+' : '') +
    hp.toFixed(3) +
    ' · ΔL ' +
    (pm > 0 ? '+' : '') +
    pm.toFixed(3) +
    ' pm';
  tip.hidden = false;
  const box = seek.parentElement;
  const hx = 33 + u * r.width;
  const tw = tip.offsetWidth;
  const placeLeft = hx + 10 + tw > box.clientWidth - 6;
  const targetX = placeLeft ? hx - tw - 10 : hx + 10;
  tip.style.left = clamp(targetX, 36, Math.max(36, box.clientWidth - tw - 6)) + 'px';
  graphDirty = true;
}

function leaveSample() {
  hoverTime = null;
  tip.hidden = true;
  graphDirty = true;
}

seek.addEventListener('pointermove', (e) => showSample(e));
seek.addEventListener('pointerleave', leaveSample);
seek.addEventListener('pointercancel', leaveSample);
seek.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') leaveSample();
});
seek.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(e.key))
    requestAnimationFrame(() => showSample(null));
});
seek.addEventListener('blur', leaveSample);

function paintSignal() {
  const rect = graph.getBoundingClientRect(),
    w = Math.round(rect.width),
    h = Math.round(rect.height),
    pr = Math.min(devicePixelRatio || 1, 2);
  if (!w || !h) return;
  if (graph.width !== Math.round(w * pr) || graph.height !== Math.round(h * pr)) {
    graph.width = Math.round(w * pr);
    graph.height = Math.round(h * pr);
  }
  g.setTransform(pr, 0, 0, pr, 0, 0);
  g.clearRect(0, 0, w, h);

  const left = 33,
    right = 11,
    top = 8,
    bottom = 17,
    ww = w - left - right,
    hh = h - top - bottom,
    mid = top + hh * 0.5;

  // Y-axis ticks
  g.font = '500 9.5px ui-monospace, "SF Mono", Menlo, monospace';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  g.fillStyle = '#7f849c';
  g.fillText('+1', left - 7, top + 2);
  g.fillStyle = '#a6adc8';
  g.fillText('0', left - 7, mid);
  g.fillStyle = '#7f849c';
  g.fillText('−1', left - 7, top + hh - 2);

  // Horizontal precision grid
  g.lineWidth = 0.75;
  for (let i = 0; i <= 4; i++) {
    const yy = top + (hh * i) / 4;
    g.save();
    if (i === 2) {
      g.strokeStyle = 'rgba(147, 153, 178, 0.22)';
      g.setLineDash([3, 3]);
    } else {
      g.strokeStyle = 'rgba(205, 214, 244, 0.05)';
    }
    g.beginPath();
    g.moveTo(left, yy);
    g.lineTo(w - right, yy);
    g.stroke();
    g.restore();
  }

  // Vertical time divisions
  const e = eventTypes[state.event],
    divisions = w < 420 ? 4 : 8;
  for (let i = 0; i <= divisions; i++) {
    const xx = left + (ww * i) / divisions;
    g.strokeStyle = 'rgba(205, 214, 244, 0.045)';
    g.beginPath();
    g.moveTo(xx, top);
    g.lineTo(xx, top + hh);
    g.stroke();
    if (i % 2 === 0 || divisions === 4) {
      g.fillStyle = '#7f849c';
      g.textAlign = i === 0 ? 'left' : i === divisions ? 'right' : 'center';
      g.fillText(Math.round((e.duration * i) / divisions / 60) + 'm', xx, h - 6);
    }
  }

  // Played progress ambient gradient wash
  const xx = left + ww * state.progress;
  if (state.progress > 0.002) {
    const sweep = g.createLinearGradient(left, 0, xx, 0);
    sweep.addColorStop(0, 'rgba(180, 190, 254, 0.015)');
    sweep.addColorStop(1, 'rgba(180, 190, 254, 0.11)');
    g.fillStyle = sweep;
    g.fillRect(left, top, ww * state.progress, hh);
  }

  // Compute or retrieve cached waveform series
  const pat = armPatterns(ephemeris(state.mission, state.days).local, polarization(state.event));
  const count = Math.min(800, Math.ceil(ww)),
    key = state.event + '-' + count;
  if (cached.key !== key) {
    cached.series = Array.from({ length: count + 1 }, (_, i) => waveform(state.event, i / count));
    cached.key = key;
  }
  const next = state.sat,
    prev = (state.sat + 2) % 3;
  const a = pat[next][0] - pat[prev][0],
    b = pat[next][1] - pat[prev][1];

  const yOf = (val) => mid - hh * 0.45 * val;

  // Soft Stripe-style area fill beneath differential curve
  g.save();
  g.beginPath();
  g.moveTo(left, mid);
  cached.series.forEach(([p, c], i) => {
    const px = left + (ww * i) / count;
    const py = yOf(a * p + b * c);
    g.lineTo(px, py);
  });
  g.lineTo(left + ww, mid);
  g.closePath();
  const areaGrad = g.createLinearGradient(0, top, 0, top + hh);
  areaGrad.addColorStop(0, 'rgba(148, 226, 213, 0.16)');
  areaGrad.addColorStop(0.5, 'rgba(148, 226, 213, 0.02)');
  areaGrad.addColorStop(1, 'rgba(148, 226, 213, 0.16)');
  g.fillStyle = areaGrad;
  g.fill();
  g.restore();

  function trace(color, src, glowColor) {
    g.save();
    g.beginPath();
    cached.series.forEach(([p, c], i) => {
      const yy = yOf(src ? p : a * p + b * c),
        px = left + (ww * i) / count;
      if (i === 0) g.moveTo(px, yy);
      else g.lineTo(px, yy);
    });
    g.lineWidth = src ? 1.3 : 1.75;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = color;
    if (glowColor) {
      g.shadowColor = glowColor;
      g.shadowBlur = 6;
    }
    g.stroke();
    g.restore();
  }

  trace('rgba(250, 179, 135, 0.88)', true, null);
  trace('#94e2d5', false, 'rgba(148, 226, 213, 0.35)');

  // Hover scrub hairline & preview markers
  if (hoverTime !== null) {
    const hx = left + hoverTime * ww;
    const [hp, hc] = waveform(state.event, hoverTime);
    const hySrc = yOf(hp);
    const hyDiff = yOf(a * hp + b * hc);
    g.save();
    g.strokeStyle = 'rgba(205, 214, 244, 0.36)';
    g.lineWidth = 1;
    g.setLineDash([2.5, 3]);
    g.beginPath();
    g.moveTo(hx, top);
    g.lineTo(hx, top + hh);
    g.stroke();
    g.setLineDash([]);
    for (const [cy, stroke] of [
      [hySrc, '#fab387'],
      [hyDiff, '#94e2d5'],
    ]) {
      g.beginPath();
      g.arc(hx, cy, 3, 0, Math.PI * 2);
      g.fillStyle = '#181825';
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = stroke;
      g.stroke();
    }
    g.restore();
  }

  // Luminous playhead & live curve sample dots
  const headGrad = g.createLinearGradient(0, top, 0, top + hh);
  headGrad.addColorStop(0, '#b4befe');
  headGrad.addColorStop(1, 'rgba(180, 190, 254, 0.45)');
  g.strokeStyle = headGrad;
  g.lineWidth = 1.25;
  g.beginPath();
  g.moveTo(xx, top);
  g.lineTo(xx, top + hh + 1);
  g.stroke();

  g.fillStyle = '#b4befe';
  g.beginPath();
  g.moveTo(xx - 3.2, top - 2.5);
  g.lineTo(xx + 3.2, top - 2.5);
  g.lineTo(xx, top + 3);
  g.closePath();
  g.fill();

  if (state.activeEvent || state.progress > 0) {
    const [pp, pc] = waveform(state.event, state.progress);
    const pySrc = yOf(pp);
    const pyDiff = yOf(a * pp + b * pc);
    g.save();
    g.beginPath();
    g.arc(xx, pySrc, 2.5, 0, Math.PI * 2);
    g.fillStyle = '#fab387';
    g.fill();

    g.beginPath();
    g.arc(xx, pyDiff, 5.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(148, 226, 213, 0.24)';
    g.fill();

    g.beginPath();
    g.arc(xx, pyDiff, 2.8, 0, Math.PI * 2);
    g.fillStyle = '#94e2d5';
    g.fill();
    g.restore();
  }
}

new ResizeObserver(() => {
  graphDirty = true;
}).observe(graph);

let last = performance.now(),
  mark = 0,
  clock = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) {
    last = now;
    return;
  }
  // Camera gestures and transitions run at display cadence; idle telemetry runs at 30 fps.
  if (now - last < (lab?.isMoving(now) ? 12 : 30)) return;
  const dt = Math.min((now - last) / 1000, 0.14);
  last = now;
  clock += dt;
  if (state.orbitRunning) {
    state.days += ((dt * missions[state.mission].period) / 120) * state.rate;
    graphDirty = true;
  }
  if (state.eventRunning) {
    state.progress = Math.min(1, state.progress + dt / 18);
    $('seek').value = Math.round(state.progress * 1000);
    graphDirty = true;
    if (state.progress >= 1) {
      state.eventRunning = false;
      updateInfo();
    }
  }
  lab?.frame(dt, clock);
  if (graphDirty && (now - mark > 60 || !state.eventRunning)) {
    paintSignal();
    updateTimes();
    graphDirty = false;
    mark = now;
  }
}

paintSignal();
requestAnimationFrame(frame);
