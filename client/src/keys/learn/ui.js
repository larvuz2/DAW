// The Chords & Scales tab: a path of lessons on the left, the exercise in the middle, the mode you are in on the right,
// and the keyboard below (the same one as Harmony) showing what to play: the next note, or the next chord's ghost
// keys with an arrow for each key that moves. Played on a MIDI keyboard, the computer keys or the mouse.
import { LESSONS, ROOTS, SCALES, BRIGHTNESS, scaleInfo, diatonicChords, buildLesson, matchChord, libraryFor, rngOf, mod12, sevenOf, spellingFor, pretty } from './model.js';

const DEFAULTS = { lesson: 's1', root: 'C', mode: 'ionian', hints: true, exact: true, octaves: 1, done: {}, progIndex: 0 };
const freshSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Date.now() * 2654435761) >>> 0; } };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createLearnTab({ root, settings, save, sound, voice, held }) {
  const st = settings.learn = { ...DEFAULTS, ...(settings.learn || {}) };
  st.done = { ...(st.done || {}) };
  const $ = (sel) => root.querySelector(sel);
  const lessonOf = (id) => LESSONS.find((l) => l.id === id) || LESSONS[0];
  const parts = [...new Set(LESSONS.map((l) => l.part))];
  const groups = [...new Set(Object.values(SCALES).map((s) => s.group))];

  root.innerHTML = `
  <div class="ln">
    <aside class="ln-path" aria-label="Lessons">${parts.map((p) => `<div class="ln-part"><small>${esc(p)}</small>${LESSONS.filter((l) => l.part === p).map((l) => `<button type="button" class="ln-lesson" data-id="${l.id}"><i></i><span>${esc(l.title)}</span></button>`).join('')}</div>`).join('')}</aside>
    <section class="ln-main">
      <div class="ln-top">
        <label class="ln-field">Key <select id="ln-root">${ROOTS.map((r) => `<option>${r}</option>`).join('')}</select></label>
        <label class="ln-field">Mode <select id="ln-mode">${groups.map((g) => `<optgroup label="${esc(g)}">${Object.entries(SCALES).filter(([, s]) => s.group === g).map(([id, s]) => `<option value="${id}">${esc(s.name)}${s.alias ? ` · ${esc(s.alias)}` : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>
        <label class="toggle" title="Ghost keys and dots on the keyboard. Off = test yourself"><input type="checkbox" id="ln-hints"> Show me the keys</label>
        <label class="toggle" id="ln-exact-row" title="Progressions: play the exact keys of the voicing (any octave), not just the right notes"><input type="checkbox" id="ln-exact"> Exact keys</label>
        <label class="ln-field" id="ln-oct-row">Octaves <select id="ln-oct"><option value="1">1</option><option value="2">2</option></select></label>
      </div>
      <div class="ln-card">
        <div class="ln-head"><small id="ln-where"></small><h2 id="ln-title"></h2><p class="help" id="ln-blurb"></p></div>
        <div class="ln-prompt" id="ln-prompt" aria-live="polite"></div>
        <div class="ln-strip" id="ln-strip"></div>
        <div class="ln-feedback" id="ln-feedback" aria-live="polite"></div>
        <div class="ln-actions">
          <button class="btn rh-play" type="button" id="ln-hear">▶ Hear it</button>
          <button class="btn" type="button" id="ln-again">↺ Again</button>
          <button class="btn" type="button" id="ln-skip">Skip →</button>
          <select id="ln-prog" aria-label="Progression from the library" hidden></select>
          <span class="grow"></span>
          <button class="btn" type="button" id="ln-next">Next lesson →</button>
        </div>
      </div>
    </section>
    <aside class="ln-mode" id="ln-mode-card" aria-label="The mode you are in"></aside>
  </div>`;

  // ------------------------------------------------------------------------------------------------ the exercise
  let lesson = lessonOf(st.lesson);
  let items = []; let index = 0; let pos = 0; // pos: the note inside a scale run
  let mistakes = 0; let right = 0; let armed = true; let finished = false; let flash = null; let feedbackTimer = 0;
  const item = () => items[index];
  const spellNow = () => spellingFor(st.root, st.mode).map(pretty);
  const note = (k) => `${spellNow()[mod12(k)]}${Math.floor(k / 12) - 1}`;

  function start(keepSeed) {
    lesson = lessonOf(st.lesson);
    const seed = keepSeed && lesson._seed ? lesson._seed : freshSeed(); lesson._seed = seed;
    items = buildLesson(lesson, { root: st.root, mode: st.mode, rand: rngOf(seed), voice, progIndex: st.progIndex, octaves: Number(st.octaves) || 1 });
    index = 0; pos = 0; mistakes = 0; right = 0; armed = true; finished = false; flash = null;
    renderAll();
  }
  function advance() {
    flash = { ok: true, t: performance.now() };
    if (index + 1 >= items.length) { finished = true; st.done[lesson.id] = true; save(); renderPath(); }
    else { index++; pos = 0; }
    renderCard();
  }
  /** Notes in: scales check note by note, chords check what is held after every change. */
  function onNote(k, on) {
    if (finished || !item()) return;
    const it = item();
    if (it.type === 'scale') {
      if (!on) return;
      const want = it.notes[pos];
      if (mod12(k) === mod12(want)) {
        right++; pos++;
        if (pos >= it.notes.length) { feedback(`✓ ${it.info.short} — ${mistakes ? `${mistakes} slip${mistakes > 1 ? 's' : ''}` : 'clean!'}`, 'good'); advance(); }
        else renderCard();
      } else {
        mistakes++; flash = { ok: false, t: performance.now() };
        feedback(`${note(k)} is not next: the next note is ${note(want)} (${it.info.degrees[pos % it.info.degrees.length] || '1'})`, 'bad');
      }
      return;
    }
    if (on) armed = true;
    if (!armed) return;
    checkChord();
  }
  function checkChord() {
    const it = item(); if (!it || it.type === 'scale') return;
    const notes = held();
    const r = matchChord(it.chord, notes, { inversion: it.inversion, shape: it.type === 'step' && st.exact ? it.notes : null });
    clearTimeout(feedbackTimer);
    if (r.ok) {
      right++; armed = false;
      feedback(`✓ ${it.chord.name}${it.label || it.numeral ? ` (${it.numeral || it.label})` : ''}`, 'good');
      advance();
      if (finished) feedback(`✓ ${lesson.title}: done${mistakes ? ` · ${mistakes} tries that were not it` : ' without a slip'}. Again for a new set, or the next lesson.`, 'good');
      return;
    }
    // say what is wrong once the hand has settled on enough notes
    if (new Set(notes.map(mod12)).size >= it.chord.required.length) {
      feedbackTimer = setTimeout(() => {
        const sp = spellNow();
        const parts = [];
        if (r.missing.length) parts.push(`missing ${r.missing.map((p) => it.chord.notes[it.chord.pcs.indexOf(p)] || sp[p]).join(', ')}`);
        if (r.extra.length) parts.push(`not in the chord: ${r.extra.map((p) => sp[p]).join(', ')}`);
        if (!parts.length && r.bassWrong) parts.push(`the lowest note must be ${it.chord.notes[it.chord.pcs.indexOf(it.chord.bass)] || sp[it.chord.bass]}`);
        if (!parts.length && r.shapeWrong) parts.push(`right notes — now the exact keys: ${it.notes.map(note).join(' ')}`);
        mistakes++; flash = { ok: false, t: performance.now() };
        feedback(`Not yet: ${parts.join('; ')}`, 'bad');
      }, 450);
    }
  }
  function feedback(text, kind) { const el = $('#ln-feedback'); el.textContent = text; el.dataset.kind = kind; }

  // ------------------------------------------------------------------------------------------------ what the keyboard shows
  /** → { focus (a path-like object for the keyboard's ghost keys and arrows), scale (pcs for the dots), noteName } */
  function keyboardView() {
    const it = item();
    const info = scaleInfo(st.root, st.mode);
    const out = { focus: null, scale: st.hints ? info.pcs : null, noteName: (k) => spellNow()[mod12(k)], flash };
    if (!it || !st.hints || finished) return out;
    if (it.type === 'scale') {
      const k = it.notes[pos];
      out.scale = it.info.pcs;
      out.focus = { name: note(k), numeral: it.info.degrees[it.info.pcs.indexOf(mod12(k))] || '', mood: 'home', voicing: { notes: [k], moves: [], stays: [], label: note(k) }, sub: `${it.info.short} · note ${pos + 1} of ${it.notes.length} · ${it.info.degrees[it.info.pcs.indexOf(mod12(k))]}` };
      return out;
    }
    const prev = index > 0 ? items[index - 1] : null;
    const moves = it.type === 'step' && prev ? it.moves : [];
    const stays = it.type === 'step' && prev ? prev.notes.filter((n) => it.notes.includes(n)) : [];
    out.focus = {
      name: it.chord.name, numeral: it.numeral || it.label || '', mood: 'home',
      voicing: { notes: it.notes, moves, stays, label: it.chord.name },
      sub: moves.length ? `${it.numeral || it.label || ''}  ·  move ${moves.length}: ${moves.map((m) => `${note(m.from)}→${note(m.to)}`).join('  ')}` : `${it.chord.formula.join(' ')}  ·  ${it.chord.notes.join(' ')}`
    };
    return out;
  }

  // ------------------------------------------------------------------------------------------------ hearing
  let hearTimers = [];
  function hear() {
    hearTimers.forEach(clearTimeout); hearTimers = [];
    sound.ensure();
    const it = item(); if (!it) return;
    if (it.type === 'scale') { it.notes.forEach((k, i) => hearTimers.push(setTimeout(() => sound.audition([k], 0.5), i * 260))); return; }
    if (it.type === 'step') { // the progression from here to the end
      items.slice(Math.max(0, index - 1)).forEach((s, i) => hearTimers.push(setTimeout(() => sound.audition(s.notes, 0.5), i * 900)));
      return;
    }
    sound.audition(it.notes, 0.55);
  }

  // ------------------------------------------------------------------------------------------------ drawing the panels
  function renderPath() {
    root.querySelectorAll('.ln-lesson').forEach((b) => { b.classList.toggle('sel', b.dataset.id === st.lesson); b.classList.toggle('done', !!st.done[b.dataset.id]); b.setAttribute('aria-current', String(b.dataset.id === st.lesson)); });
  }
  function renderCard() {
    const n = LESSONS.indexOf(lesson);
    $('#ln-where').textContent = `${lesson.part} · lesson ${n + 1} of ${LESSONS.length}${lesson.key ? ` · in ${scaleInfo(st.root, st.mode).short}` : ''}`;
    $('#ln-title').textContent = lesson.title;
    $('#ln-blurb').textContent = lesson.blurb;
    $('#ln-exact-row').hidden = lesson.kind !== 'progression';
    $('#ln-oct-row').hidden = lesson.kind !== 'scale';
    const prog = $('#ln-prog');
    prog.hidden = lesson.source !== 'library';
    if (!prog.hidden) {
      const lib = libraryFor(st.root, st.mode);
      prog.innerHTML = lib.length ? lib.map((p, i) => `<option value="${i}">${esc(p.name)} — ${esc(p.chords.map(pretty).join(' '))}</option>`).join('') : '<option>No progressions in this mode yet</option>';
      prog.value = String(st.progIndex % Math.max(1, lib.length));
    }
    const it = item();
    const P = $('#ln-prompt'); const S = $('#ln-strip');
    if (finished) {
      P.innerHTML = `<b class="ln-big">Done ✓</b><span>${right} right · ${mistakes} slips</span>`;
    } else if (it.type === 'scale') {
      const k = it.notes[pos];
      P.innerHTML = `<span class="ln-label">Play the scale ${index + 1 < items.length || items.length > 1 ? `(${index + 1} of ${items.length})` : ''}</span><b class="ln-big">${esc(it.info.title)}</b><span>${esc(it.info.steps.join(' '))} · next: <b>${esc(st.hints ? note(k) : '?')}</b></span>`;
      S.innerHTML = it.notes.map((x, i) => `<span class="ln-chip ${i < pos ? 'did' : i === pos ? 'now' : ''}">${esc(st.hints || i < pos ? spellOf(it, x) : '·')}<small>${esc(it.info.degrees[it.info.pcs.indexOf(mod12(x))] || '')}</small></span>`).join('');
    } else if (it.type === 'chord') {
      P.innerHTML = `<span class="ln-label">Play ${items.length > 1 ? `(${index + 1} of ${items.length})` : ''}</span><b class="ln-big">${esc(it.chord.name)}${it.numeral ? ` <em>${esc(it.numeral)}</em>` : ''}</b><span>${esc(it.chord.words)}${st.hints ? ` · ${esc(it.chord.notes.join(' · '))} · ${esc(it.chord.formula.join(' '))}` : ''}</span>`;
      S.innerHTML = lesson.kind === 'diatonic' ? items.map((x, i) => `<span class="ln-chip ${i < index ? 'did' : i === index ? 'now' : ''}">${esc(x.chord.name)}<small>${esc(x.numeral)}</small></span>`).join('') : items.map((x, i) => `<span class="ln-dot ${i < index ? 'did' : i === index ? 'now' : ''}"></span>`).join('');
    } else {
      // a progression: the chord now, the one coming, the rest after it — like the next pieces in a falling-block game
      const sc = (x) => modeFor(x);
      P.innerHTML = `<span class="ln-label">${index === 0 ? 'Start on' : 'Now play'}</span><b class="ln-big">${esc(it.chord.name)}${it.label ? ` <em>${esc(it.label)}</em>` : ''}</b><span>${index > 0 && it.moves.length ? `move ${it.moves.length} key${it.moves.length > 1 ? 's' : ''}: ${esc(it.moves.map((m) => `${note(m.from)} → ${note(m.to)}`).join(', '))}` : esc(it.chord.words)} · improvise: ${esc(sc(it))}</span>`;
      S.innerHTML = `<div class="ln-cards">${items.map((x, i) => `<button type="button" class="ln-ccard ${i < index ? 'did' : i === index ? 'now' : i === index + 1 ? 'next' : ''}" data-i="${i}"><small>${i === index ? 'now' : i === index + 1 ? 'next' : i < index ? '✓' : ''}</small><b>${esc(x.chord.name)}</b><em>${esc(x.label || '')}</em>${i > 0 && x.moves.length ? `<span>${esc(x.moves.map((m) => `${note(m.from)}→${note(m.to)}`).join(' '))}</span>` : '<span>&nbsp;</span>'}</button>`).join('')}</div>`;
      S.querySelectorAll('.ln-ccard').forEach((b) => b.addEventListener('click', () => { sound.ensure(); sound.audition(items[Number(b.dataset.i)].notes, 0.55); }));
    }
    if (!finished && !$('#ln-feedback').textContent) feedback(it?.type === 'scale' ? 'Play the notes one by one, from the bottom.' : it?.type === 'step' && index === 0 ? 'Play the first chord; then follow the arrows.' : 'Play the chord: all its notes together.', '');
  }
  const spellOf = (it, k) => it.info.notes[it.info.pcs.indexOf(mod12(k))] || note(k);
  function modeFor(it) {
    // the chord's own mode inside the key (ii → Dorian…): its degree in the 7-note scale, or the chord's own colour
    const dia = diatonicChords(st.root, sevenOf(st.mode));
    const d = dia.findIndex((c) => c.root === it.chord.root);
    const base = sevenOf(st.mode);
    if (d >= 0 && it.chord.pcs.every((p) => scaleInfo(st.root, base).pcs.includes(p))) {
      const order = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];
      if (SCALES[base].group === 'Greek modes') { const start = order.indexOf(base); return `${it.chord.rootName} ${SCALES[order[(start + d) % 7]].name}`; }
      return `${scaleInfo(st.root, base).short} from ${it.chord.rootName}`;
    }
    return /m(?!aj)/.test(it.chord.quality) ? `${it.chord.rootName} Dorian` : /7/.test(it.chord.quality) && !/maj/.test(it.chord.quality) ? `${it.chord.rootName} Mixolydian` : `${it.chord.rootName} Lydian`;
  }
  function renderMode() {
    const info = scaleInfo(st.root, st.mode); const sc = info.scale;
    const dia = sc.steps.length === 7 ? diatonicChords(st.root, st.mode) : null;
    const b = BRIGHTNESS.indexOf(st.mode);
    $('#ln-mode-card').innerHTML = `
      <small>You are in</small><h3>${esc(info.title)}</h3>
      <div class="ln-notes">${info.notes.map((n, i) => `<span class="${info.colour && info.degrees[i] === info.colour.degree ? 'colour' : ''}">${esc(n)}<small>${esc(info.degrees[i])}</small></span>`).join('')}</div>
      <p><b>Steps</b> ${esc(info.steps.join(' '))}</p>
      <p><b>What it is</b> ${esc(sc.vs)}.</p>
      ${info.colour ? `<p><b>Its colour note</b> ${esc(info.colour.note)} (${esc(info.colour.degree)}) — lean on it to sound like ${esc(sc.name)}.</p>` : ''}
      <p><b>Feels</b> ${esc(sc.feel)}.</p>
      ${b >= 0 ? `<div class="ln-bright" title="From the brightest mode to the darkest">${BRIGHTNESS.map((m, i) => `<i class="${i === b ? 'on' : ''}" title="${SCALES[m].name}"></i>`).join('')}<small>brighter ← → darker</small></div>` : ''}
      ${dia ? `<p><b>Its chords</b></p><div class="ln-dia">${dia.map((c, i) => `<button type="button" data-i="${i}">${esc(c.name)}<small>${esc(c.numeral)}</small></button>`).join('')}</div>` : `<p class="help">A ${esc(sc.name.toLowerCase())} has no chords of its own: play it over the chords of ${esc(scaleInfo(st.root, sevenOf(st.mode)).short)}.</p>`}
      <button class="btn" type="button" id="ln-hear-scale">▶ Hear the scale</button>`;
    $('#ln-mode-card').querySelectorAll('.ln-dia button').forEach((x) => x.addEventListener('click', () => { const c = dia[Number(x.dataset.i)]; sound.ensure(); sound.audition(closeOf(c), 0.55); }));
    $('#ln-hear-scale').addEventListener('click', () => { hearTimers.forEach(clearTimeout); hearTimers = []; sound.ensure(); const run = [...info.pcs.map((p) => 60 + mod12(p - 0) + (mod12(p) < mod12(info.rootPc) ? 12 : 0)).sort((x, y) => x - y)]; const r0 = run[0]; run.push(r0 + 12); run.forEach((k, i) => hearTimers.push(setTimeout(() => sound.audition([k], 0.5), i * 230))); });
  }
  const closeOf = (c) => { const out = []; let n = 52 + mod12(c.root - 52); out.push(n); for (const x of c.intervals.slice(1)) { const p = mod12(c.root + x); n += mod12(p - n) || 12; out.push(n); } return out; };
  function renderAll() { $('#ln-feedback').textContent = ''; renderPath(); renderCard(); renderMode(); }

  // ------------------------------------------------------------------------------------------------ controls
  $('#ln-root').value = st.root; $('#ln-mode').value = st.mode; $('#ln-hints').checked = st.hints; $('#ln-exact').checked = st.exact; $('#ln-oct').value = String(st.octaves);
  root.querySelectorAll('.ln-lesson').forEach((b) => b.addEventListener('click', () => { st.lesson = b.dataset.id; save(); start(); }));
  $('#ln-root').addEventListener('change', (e) => { st.root = e.target.value; save(); start(); });
  $('#ln-mode').addEventListener('change', (e) => { st.mode = e.target.value; save(); start(); });
  $('#ln-hints').addEventListener('change', (e) => { st.hints = e.target.checked; save(); renderCard(); });
  $('#ln-exact').addEventListener('change', (e) => { st.exact = e.target.checked; save(); });
  $('#ln-oct').addEventListener('change', (e) => { st.octaves = Number(e.target.value); save(); start(); });
  $('#ln-prog').addEventListener('change', (e) => { st.progIndex = Number(e.target.value) || 0; save(); start(); });
  $('#ln-hear').addEventListener('click', hear);
  $('#ln-again').addEventListener('click', () => start());
  $('#ln-skip').addEventListener('click', () => { if (!finished) { feedback('Skipped.', ''); advance(); } });
  $('#ln-next').addEventListener('click', () => { const i = LESSONS.indexOf(lesson); st.lesson = LESSONS[(i + 1) % LESSONS.length].id; save(); start(); });

  let built = false;
  return {
    show(on) { if (on && !built) { built = true; start(); } },
    onNote, keyboardView,
    get state() { return { st, lesson, items, index, pos, finished, right, mistakes }; },
    start
  };
}
