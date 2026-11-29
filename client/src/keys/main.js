// GGS Keys: plug in a MIDI keyboard and play. The left hand names the chord, the page shows the paths it could take.
import { createEngine, ENGINE_DEFAULTS, MOODS, NAMES_FLAT } from './engine.js';
import { FEELINGS } from './feelings.js';
import { createSound } from './sound.js';
import { createInput } from './input.js';
import { createMap, createKeyboard } from './draw.js';
import { createRhythmTab } from './rhythm/ui.js';
import { createLearnTab } from './learn/ui.js';
import { findProgressions, progressionInKey } from '../../../packages/core/src/chordflow.js';
import { readChord } from '../../../packages/core/src/harmony.js';

const STORE = 'ggs.keys.v1';
const RANGES = { 49: [36, 84], 61: [36, 96], 76: [28, 103], 88: [21, 108], 37: [48, 84], 25: [48, 72] };
const DEFAULTS = {
  ...ENGINE_DEFAULTS,
  range: [36, 84], follow: true, names: 'pressed', scaleDots: true, showWords: true, showPaths: true, showHistory: true,
  audition: true, focusMode: 'nearest', showContext: true, latch: false, typing: true,
  sound: true, volume: 0.7, device: 'all', channel: 0,
  modules: { practice: false, metronome: false, monitor: false },
  bpm: 96, practiceId: '', practiceKey: 'auto', view: 'harmony'
};
const load = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { return { ...DEFAULTS }; } };
const settings = load();
// a phone starts with two octaves, a wider screen with four (a stored choice wins)
try { if (!localStorage.getItem(STORE) && window.innerWidth < 700) settings.range = [48, 72]; } catch { if (window.innerWidth < 700) settings.range = [48, 72]; }
settings.moods = { ...ENGINE_DEFAULTS.moods, ...settings.moods };
settings.modules = { ...DEFAULTS.modules, ...settings.modules };
// every visit draws new paths: a fresh seed for this session (variety decides how much it matters)
try { settings.seed = crypto.getRandomValues(new Uint32Array(1))[0]; } catch { settings.seed = Date.now() >>> 0; }
let saveTimer = 0;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* private window */ } }, 200); };

const $ = (id) => document.getElementById(id);
const engine = createEngine(settings);
const sound = createSound();
sound.settings.on = settings.sound; sound.setVolume(settings.volume);
const ui = { focus: -1, hover: -1, lastSuggestions: [], inputHint: '' };

// ------------------------------------------------------------------------------------------------- notes in
function noteOn(k, vel) { engine.noteOn(k, vel); sound.noteOn(k, vel); followRange(k); practiceCheck(); if (settings.view === 'learn') learn?.onNote(k, true); }
function noteOff(k) { engine.noteOff(k); sound.noteOff(k); if (settings.view === 'learn') learn?.onNote(k, false); }
function pedal(on) { engine.pedal(on); sound.pedal(on); }
const input = createInput({
  onNote: (k, on, v) => (on ? noteOn(k, v) : noteOff(k)),
  onPedal: pedal,
  onStatus: showStatus,
  onRaw: (bytes, name) => monitor(bytes, name)
});
input.typing.enabled = settings.typing;
input.state.device = settings.device; input.state.channel = settings.channel;

function showStatus(st) {
  const pill = $('midi-pill');
  const ok = /^connected/.test(st.status);
  pill.dataset.state = ok ? 'ok' : st.blocked || !st.supported ? 'bad' : 'idle';
  $('midi-text').textContent = ok ? st.status.replace(/^connected: /, '') : st.supported ? (st.status === 'not connected' ? 'Connect MIDI keyboard' : st.status) : 'No Web MIDI in this browser';
  $('midi-detail').textContent = st.status;
  const sel = $('set-device');
  const keep = settings.device;
  sel.innerHTML = '<option value="all">All inputs</option>' + st.devices.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
  sel.value = st.devices.some((d) => d.id === keep) ? keep : 'all';
  $('typing-octave').textContent = `C${input.typing.octave}`;
  ui.inputHint = ok ? 'your keyboard is connected' : 'no keyboard yet: press Connect, or play with A W S E D F … on the computer keyboard, or click the keys';
}
const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ------------------------------------------------------------------------------------------------- the keyboard's range
function setRange(lo, hi) {
  lo = Math.max(21, Math.min(lo, 108 - 12)); hi = Math.max(lo + 12, Math.min(108, hi));
  // start and end on white keys
  while ([1, 3, 6, 8, 10].includes(lo % 12)) lo--;
  while ([1, 3, 6, 8, 10].includes(hi % 12)) hi++;
  settings.range = [lo, hi]; save(); rangeLabel();
}
function rangeLabel() {
  const [lo, hi] = settings.range; const n = (k) => `${NAMES_FLAT[k % 12]}${Math.floor(k / 12) - 1}`;
  let keys = 0; for (let k = lo; k <= hi; k++) keys++;
  $('range-label').textContent = `${n(lo)}–${n(hi)} · ${keys} keys`;
}
function zoom(dir) { const [lo, hi] = settings.range; const mid = (lo + hi) / 2; const half = Math.max(6, (hi - lo) / 2 + dir * 6); setRange(Math.round(mid - half), Math.round(mid + half)); }
function pan(dir) { const [lo, hi] = settings.range; setRange(lo + dir * 12, hi + dir * 12); }
function followRange(k) {
  if (!settings.follow) return;
  const [lo, hi] = settings.range;
  if (k < lo) setRange(lo - Math.ceil((lo - k) / 12) * 12, hi - Math.ceil((lo - k) / 12) * 12);
  else if (k > hi) setRange(lo + Math.ceil((k - hi) / 12) * 12, hi + Math.ceil((k - hi) / 12) * 12);
}

// ------------------------------------------------------------------------------------------------- pictures
const map = createMap($('map'));
const keyboard = createKeyboard($('keys'));
const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let lastFrame = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (reduced && now - lastFrame < 120) return;
  lastFrame = now;
  engine.tick(now);
  const st = engine.state;
  // which path is in focus: the one pointed at, else the practice target, else the nearest
  const target = practice.target ? practiceSuggestion(st) : null;
  if (target) { st.suggestions = [target, ...st.suggestions.filter((x) => x.name !== target.name)].slice(0, settings.count); }
  ui.focus = ui.hover >= 0 && ui.hover < st.suggestions.length ? ui.hover : st.suggestions.length && settings.focusMode !== 'none' ? 0 : -1;
  ui.lastSuggestions = st.suggestions;
  const queue = ui.focus >= 0 ? engine.queueFor(ui.focus) : engine.queueFor(-1);
  const view = { ...ui, queue, scaleNow: queue[0]?.scale?.pcs || null, scaleNext: queue[1]?.scale?.pcs || null, showContext: settings.showContext, showPaths: settings.showPaths, showWords: settings.showWords, showHistory: settings.showHistory, range: settings.range, names: settings.names, scaleDots: settings.scaleDots, split: settings.split, splitNote: settings.splitNote };
  if (settings.view === 'learn' && learn) { // the lesson decides what the keyboard shows: the next note, or the next chord's keys
    const lv = learn.keyboardView();
    keyboard.draw({ ...st, suggestions: lv.focus ? [lv.focus] : [], noteName: lv.noteName }, { ...view, focus: lv.focus ? 0 : -1, scaleNow: lv.scale, scaleNext: null, scaleDots: !!lv.scale }, now);
    return;
  }
  map.draw(st, view, now);
  keyboard.draw(st, view, now);
  headerKey(st);
}

let shownKey = '';
function headerKey(st) {
  const k = st.key; const text = `${k.name}${settings.keyMode === 'lock' ? ' · locked' : ''}`;
  if (text !== shownKey) { shownKey = text; $('key-name').textContent = text; }
  $('key-meter').style.width = `${Math.round((settings.keyMode === 'lock' ? 1 : k.confidence) * 100)}%`;
  $('key-alt').textContent = settings.keyMode === 'lock' ? 'locked' : k.runnerUp ? `or ${k.runnerUp}` : 'listening…';
}

// pointer: suggestions on the map (hover = focus, click = hear it), keys on the keyboard (press, or latch)
const mapEl = $('map');
mapEl.addEventListener('pointermove', (e) => { const r = mapEl.getBoundingClientRect(); const i = map.hitTest(e.clientX - r.left, e.clientY - r.top); if (i !== ui.hover) { ui.hover = i; if (i >= 0 && settings.audition && e.pointerType === 'mouse') hear(i); } mapEl.style.cursor = i >= 0 ? 'pointer' : 'default'; });
mapEl.addEventListener('pointerleave', () => { ui.hover = -1; });
mapEl.addEventListener('pointerdown', (e) => { const r = mapEl.getBoundingClientRect(); const i = map.hitTest(e.clientX - r.left, e.clientY - r.top); if (i >= 0) { ui.hover = i; hear(i, true); } });
let lastHeard = { i: -1, t: 0 };
function hear(i, force) {
  const sg = engine.state.suggestions[i]; if (!sg) return;
  const now = performance.now();
  if (!force && lastHeard.i === i && now - lastHeard.t < 1500) return;
  lastHeard = { i, t: now };
  sound.ensure(); sound.audition(sg.voicing.notes, 0.55);
}
const keysEl = $('keys');
const pointerKeys = new Map();
keysEl.addEventListener('pointerdown', (e) => {
  const r = keysEl.getBoundingClientRect(); const k = keyboard.keyAt(e.clientX - r.left, e.clientY - r.top); if (k === null) return;
  sound.ensure(); keysEl.setPointerCapture(e.pointerId);
  if (settings.latch) { if (engine.state.down.has(k)) noteOff(k); else noteOn(k, 0.75); return; }
  pointerKeys.set(e.pointerId, k); noteOn(k, 0.75);
});
const lift = (e) => { const k = pointerKeys.get(e.pointerId); if (k === undefined) return; pointerKeys.delete(e.pointerId); noteOff(k); };
keysEl.addEventListener('pointerup', lift); keysEl.addEventListener('pointercancel', lift);
keysEl.addEventListener('pointermove', (e) => {
  if (!pointerKeys.has(e.pointerId) || settings.latch) return;
  const r = keysEl.getBoundingClientRect(); const k = keyboard.keyAt(e.clientX - r.left, e.clientY - r.top);
  if (k !== null && k !== pointerKeys.get(e.pointerId)) { noteOff(pointerKeys.get(e.pointerId)); pointerKeys.set(e.pointerId, k); noteOn(k, 0.7); }
});
keysEl.addEventListener('wheel', (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) { e.preventDefault(); pan(Math.sign(e.deltaX || e.deltaY)); } else if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.sign(e.deltaY)); } }, { passive: false });

// ------------------------------------------------------------------------------------------------- modules
// practice: follow a progression from the library; its next chord is the path in focus, voiced from your hand
const practice = { list: [], target: null, index: 0, streak: 0, hits: 0, started: 0 };
function practiceSetup() {
  practice.list = findProgressions({ limit: 200 });
  const sel = $('set-practice');
  sel.innerHTML = '<option value="">Choose a progression…</option>' + practice.list.map((p, i) => `<option value="${i}">${escapeHtml(p.name)} — ${p.numerals.join(' ')}</option>`).join('');
  sel.value = settings.practiceId;
  practiceStart();
}
function practiceKey() {
  if (settings.practiceKey !== 'auto') return settings.practiceKey;
  return engine.state.key.name.split(' ')[0];
}
function practiceStart() {
  const p = practice.list[Number(settings.practiceId)];
  practice.index = 0; practice.hits = 0; practice.streak = 0; practice.started = performance.now();
  if (!settings.modules.practice || !p) { practice.target = null; practicePanel(); return; }
  practice.chords = progressionInKey(p, practiceKey()).chords;
  practice.target = practice.chords[0];
  practicePanel();
}
function practiceSuggestion(st) {
  if (!practice.target) return null;
  try {
    const chord = readChord(practice.target);
    const voicing = engine.voiceFrom(st.live && st.left.length ? st.left : (st.lastLeft.length ? st.lastLeft : [48, 52, 55]), chord);
    return { name: chord.name, numeral: practice.list[Number(settings.practiceId)]?.numerals[practice.index] || '', mood: 'home', words: 'practice: play this next', voicing, chord, score: 1 };
  } catch { return null; }
}
function practiceCheck() {
  if (!practice.target) return;
  setTimeout(() => {
    const cur = engine.state.current; if (!cur || cur.single) return;
    let want; try { want = readChord(practice.target); } catch { return; }
    const same = cur.root === want.root && want.pcs.every((p) => cur.pcs.includes(p) || p === (want.root + 7) % 12);
    if (!same) return;
    practice.hits++; practice.streak++;
    practice.index = (practice.index + 1) % practice.chords.length;
    practice.target = practice.chords[practice.index];
    practicePanel(true);
  }, 120);
}
function practicePanel(flash) {
  const el = $('practice-panel');
  el.hidden = !settings.modules.practice;
  if (!settings.modules.practice) return;
  if (!practice.target) { $('practice-next').textContent = 'Choose a progression in Settings'; $('practice-score').textContent = ''; return; }
  const p = practice.list[Number(settings.practiceId)];
  $('practice-name').textContent = `${p.name} in ${practiceKey()}`;
  $('practice-next').textContent = `Next: ${practice.target}`;
  $('practice-seq').innerHTML = practice.chords.map((c, i) => `<span class="${i === practice.index ? 'now' : ''}">${escapeHtml(c)}</span>`).join('<i>›</i>');
  $('practice-score').textContent = practice.hits ? `${practice.hits} chords · streak ${practice.streak}` : 'play the highlighted chord';
  if (flash) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}

// metronome: on the audio clock, with tap tempo
const metro = { on: false, next: 0, beat: 0, timer: 0, taps: [] };
function metroToggle(on = !metro.on) {
  metro.on = on; $('metro-go').textContent = on ? 'Stop' : 'Start';
  clearInterval(metro.timer);
  if (!on) return;
  const ctx = sound.ensure(); if (!ctx) return;
  metro.next = ctx.currentTime + 0.05; metro.beat = 0;
  metro.timer = setInterval(() => {
    while (metro.next < ctx.currentTime + 0.12) {
      const at = metro.next; const beat = metro.beat;
      setTimeout(() => { sound.click(beat % 4 === 0); const dot = $('metro-dot'); dot.dataset.beat = String(beat % 4); dot.classList.remove('tick'); void dot.offsetWidth; dot.classList.add('tick'); }, Math.max(0, (at - ctx.currentTime) * 1000));
      metro.next += 60 / settings.bpm; metro.beat++;
    }
  }, 25);
}
function tap() {
  const now = performance.now(); metro.taps = metro.taps.filter((x) => now - x < 2500); metro.taps.push(now);
  if (metro.taps.length >= 3) { const d = (metro.taps[metro.taps.length - 1] - metro.taps[0]) / (metro.taps.length - 1); settings.bpm = Math.round(60000 / d); $('set-bpm').value = settings.bpm; $('bpm-out').textContent = settings.bpm; save(); }
}

// MIDI monitor
const monitorLines = [];
function monitor(bytes, name) {
  if (!settings.modules.monitor) return;
  const [st, a = 0, b = 0] = bytes; const type = st & 0xf0; const ch = (st & 15) + 1;
  const what = type === 0x90 && b ? `note on  ${a} vel ${b}` : type === 0x80 || type === 0x90 ? `note off ${a}` : type === 0xb0 ? `CC ${a} = ${b}${a === 64 ? ' (sustain)' : ''}` : type === 0xe0 ? `pitch bend ${((b << 7) | a) - 8192}` : `0x${st.toString(16)} ${a} ${b}`;
  monitorLines.unshift(`ch${String(ch).padStart(2)}  ${what}   ${name || ''}`);
  monitorLines.length = Math.min(monitorLines.length, 14);
  $('monitor-log').textContent = monitorLines.join('\n');
}

// ------------------------------------------------------------------------------------------------- settings drawer
function bindSettings() {
  const on = (id, ev, fn) => $(id).addEventListener(ev, fn);
  const set = (k, v, refresh = true) => { settings[k] = v; save(); if (refresh) engine.refresh(); };
  on('midi-pill', 'click', () => { sound.ensure(); input.connect(); });
  on('btn-connect', 'click', () => { sound.ensure(); input.connect(); });
  on('btn-settings', 'click', () => openDrawer(true));
  on('btn-close', 'click', () => openDrawer(false));
  on('drawer-scrim', 'click', () => openDrawer(false));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') openDrawer(false); });
  on('set-device', 'change', (e) => { settings.device = e.target.value; save(); input.chooseDevice(e.target.value); });
  on('set-channel', 'change', (e) => { settings.channel = Number(e.target.value); save(); input.chooseChannel(settings.channel); });
  on('set-typing', 'change', (e) => { settings.typing = e.target.checked; input.typing.enabled = e.target.checked && settings.view !== 'rhythm'; save(); });
  on('set-latch', 'change', (e) => { settings.latch = e.target.checked; save(); engine.allOff(); sound.allOff(); });
  on('set-split', 'change', (e) => { set('split', e.target.value); $('row-split-note').hidden = e.target.value !== 'note'; $('row-span').hidden = e.target.value !== 'auto'; });
  on('set-split-note', 'change', (e) => set('splitNote', Number(e.target.value)));
  on('set-span', 'input', (e) => { set('handSpan', Number(e.target.value)); $('span-out').textContent = `${e.target.value} semitones`; });
  on('set-maxleft', 'change', (e) => set('maxLeft', Number(e.target.value)));
  on('set-chordfrom', 'change', (e) => set('chordFrom', e.target.value));
  on('set-keymode', 'change', (e) => { set('keyMode', e.target.value); $('row-lock').hidden = e.target.value !== 'lock'; });
  on('set-lockkey', 'change', (e) => set('lockedKey', e.target.value));
  on('set-memory', 'input', (e) => { set('keyMemory', Number(e.target.value), false); $('memory-out').textContent = `${e.target.value} s`; });
  on('btn-resetkey', 'click', () => engine.resetKey());
  on('set-count', 'input', (e) => { set('count', Number(e.target.value)); $('count-out').textContent = e.target.value; });
  on('set-colour', 'change', (e) => set('colour', e.target.value));
  on('set-focus', 'change', (e) => set('focusMode', e.target.value, false));
  for (const m of Object.keys(MOODS)) on(`mood-${m}`, 'change', (e) => { settings.moods = { ...settings.moods, [m]: e.target.checked }; save(); engine.refresh(); });
  on('set-words', 'change', (e) => set('showWords', e.target.checked, false));
  on('feeling', 'change', (e) => set('feeling', e.target.value));
  on('set-variety', 'input', (e) => { set('variety', Number(e.target.value) / 100); $('variety-out').textContent = `${e.target.value}%`; });
  on('set-context', 'change', (e) => set('useContext', e.target.checked));
  on('set-showcontext', 'change', (e) => set('showContext', e.target.checked, false));
  on('set-paths', 'change', (e) => set('showPaths', e.target.checked, false));
  on('set-audition', 'change', (e) => set('audition', e.target.checked, false));
  on('set-names', 'change', (e) => set('names', e.target.value, false));
  on('set-scale', 'change', (e) => set('scaleDots', e.target.checked, false));
  on('set-follow', 'change', (e) => set('follow', e.target.checked, false));
  on('set-preset', 'change', (e) => { const r = RANGES[e.target.value]; if (r) setRange(r[0], r[1]); e.target.value = ''; });
  on('set-sound', 'change', (e) => { settings.sound = e.target.checked; sound.settings.on = e.target.checked; if (!e.target.checked) sound.allOff(); save(); });
  on('set-volume', 'input', (e) => { settings.volume = Number(e.target.value); sound.setVolume(settings.volume); save(); });
  on('mod-history', 'change', (e) => set('showHistory', e.target.checked, false));
  on('mod-practice', 'change', (e) => { settings.modules = { ...settings.modules, practice: e.target.checked }; save(); $('row-practice').hidden = !e.target.checked; practiceStart(); });
  on('set-practice', 'change', (e) => { settings.practiceId = e.target.value; save(); practiceStart(); });
  on('set-practicekey', 'change', (e) => { settings.practiceKey = e.target.value; save(); practiceStart(); });
  on('practice-restart', 'click', practiceStart);
  on('mod-metronome', 'change', (e) => { settings.modules = { ...settings.modules, metronome: e.target.checked }; save(); $('metro-panel').hidden = !e.target.checked; if (!e.target.checked) metroToggle(false); });
  on('metro-go', 'click', () => metroToggle());
  on('metro-tap', 'click', tap);
  on('set-bpm', 'input', (e) => { settings.bpm = Number(e.target.value); $('bpm-out').textContent = e.target.value; save(); });
  on('mod-monitor', 'change', (e) => { settings.modules = { ...settings.modules, monitor: e.target.checked }; save(); $('monitor-panel').hidden = !e.target.checked; });
  on('zoom-in', 'click', () => zoom(-1)); on('zoom-out', 'click', () => zoom(1));
  on('pan-left', 'click', () => pan(-1)); on('pan-right', 'click', () => pan(1));
  on('btn-panic', 'click', () => { engine.allOff(); sound.allOff(); });
  on('btn-reset', 'click', () => { try { localStorage.removeItem(STORE); } catch { /* */ } location.reload(); });
  on('btn-clear', 'click', () => engine.clearHistory());

  // reflect the stored settings in the controls
  const notes = []; for (let k = 36; k <= 72; k++) notes.push(`<option value="${k}">${NAMES_FLAT[k % 12]}${Math.floor(k / 12) - 1}</option>`);
  $('set-split-note').innerHTML = notes.join('');
  const keys = []; for (const sc of ['major', 'minor']) for (const n of NAMES_FLAT) keys.push(`<option>${n} ${sc}</option>`);
  $('set-lockkey').innerHTML = keys.join('');
  $('set-practicekey').innerHTML = '<option value="auto">the detected key</option>' + NAMES_FLAT.map((n) => `<option>${n}</option>`).join('');
  const val = (id, v) => { $(id).value = String(v); }; const chk = (id, v) => { $(id).checked = !!v; };
  val('set-channel', settings.channel); chk('set-typing', settings.typing); chk('set-latch', settings.latch);
  val('set-split', settings.split); val('set-split-note', settings.splitNote); val('set-span', settings.handSpan); $('span-out').textContent = `${settings.handSpan} semitones`;
  val('set-maxleft', settings.maxLeft); val('set-chordfrom', settings.chordFrom);
  $('row-split-note').hidden = settings.split !== 'note'; $('row-span').hidden = settings.split !== 'auto';
  val('set-keymode', settings.keyMode); val('set-lockkey', settings.lockedKey); $('row-lock').hidden = settings.keyMode !== 'lock';
  val('set-memory', settings.keyMemory); $('memory-out').textContent = `${settings.keyMemory} s`;
  val('set-count', settings.count); $('count-out').textContent = settings.count; val('set-colour', settings.colour); val('set-focus', settings.focusMode);
  for (const m of Object.keys(MOODS)) chk(`mood-${m}`, settings.moods[m]);
chk('set-context', settings.useContext); chk('set-showcontext', settings.showContext);
    $('feeling').innerHTML = Object.entries(FEELINGS).map(([id, f]) => `<option value="${id}" title="${escapeHtml(f.idea)}">${f.label}</option>`).join('');
  val('feeling', settings.feeling); val('set-variety', Math.round(settings.variety * 100)); $('variety-out').textContent = `${Math.round(settings.variety * 100)}%`;
  chk('set-words', settings.showWords); chk('set-paths', settings.showPaths); chk('set-audition', settings.audition);
  val('set-names', settings.names); chk('set-scale', settings.scaleDots); chk('set-follow', settings.follow);
  chk('set-sound', settings.sound); val('set-volume', settings.volume);
  chk('mod-history', settings.showHistory); chk('mod-practice', settings.modules.practice); $('row-practice').hidden = !settings.modules.practice;
  val('set-practicekey', settings.practiceKey);
  chk('mod-metronome', settings.modules.metronome); $('metro-panel').hidden = !settings.modules.metronome; val('set-bpm', settings.bpm); $('bpm-out').textContent = settings.bpm;
  chk('mod-monitor', settings.modules.monitor); $('monitor-panel').hidden = !settings.modules.monitor;
}
function openDrawer(open) { $('drawer').dataset.open = open ? 'true' : 'false'; $('drawer-scrim').hidden = !open; if (open) $('btn-close').focus(); }

// the moods' legend (also in the drawer, as the filters)
$('legend').innerHTML = Object.entries(MOODS).map(([, m]) => `<span><i style="background:${m.color}"></i>${m.label}</span>`).join('');
$('mood-list').innerHTML = Object.entries(MOODS).map(([id, m]) => `<label class="check"><input type="checkbox" id="mood-${id}"><i style="background:${m.color}"></i><b>${m.label}</b><small>${m.idea}</small></label>`).join('');

bindSettings();
practiceSetup();
rangeLabel();
showStatus(input.state);
if (window.top !== window.self && !/^https?:\/\/(localhost|127\.)/.test(location.href)) $('frame-note').hidden = false;
engine.on((type) => { if (type === 'chord') practicePanel(); });
// a page reopened with MIDI already allowed reconnects by itself
if (navigator.permissions?.query) navigator.permissions.query({ name: 'midi' }).then((p) => { if (p.state === 'granted') input.connect(); }).catch(() => {});
requestAnimationFrame(frame);
// for tests and for anything that wants to play into the page
// ------------------------------------------------------------------------------------------------ tabs
// Harmony = the map and the keyboard; Rhythm = note values, a metronome and ear exercises (built the first time it opens)
let rhythm = null;
let learn = null;
function showView(view) {
  settings.view = ['rhythm', 'learn'].includes(view) ? view : 'harmony'; save();
  document.body.dataset.view = settings.view;
  document.querySelectorAll('.tabs [role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === settings.view)));
  $('rhythm-view').hidden = settings.view !== 'rhythm';
  $('learn-view').hidden = settings.view !== 'learn';
  input.typing.enabled = settings.view !== 'rhythm' && settings.typing; // letters must not play notes over the rhythm exercises
  if (settings.view === 'learn') {
    learn ||= createLearnTab({ root: $('learn-view'), settings, save, sound, voice: (from, chord) => engine.voiceFrom(from, chord), held: () => [...new Set([...engine.state.down.keys(), ...engine.state.held])] });
    learn.show(true);
  }
  if (settings.view === 'rhythm') {
    rhythm ||= createRhythmTab({ root: $('rhythm-view'), getContext: () => sound.ensure(), settings, save });
    rhythm.show(true);
  } else {
    rhythm?.show(false);
    if (settings.view === 'harmony') window.dispatchEvent(new Event('resize')); // the canvases were hidden: measure them again
  }
}
document.querySelectorAll('.tabs [role=tab]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
showView(settings.view);

window.ggsKeys = { noteOn, noteOff, pedal, engine, settings, setRange, showView, get rhythm() { return rhythm; }, get learn() { return learn; } };
