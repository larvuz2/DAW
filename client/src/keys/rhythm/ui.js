// The Rhythm tab: learn the note values (see and hear them), then two exercises — hear a bar and choose it among four,
// hear a bar and write it. A metronome, a count-in, tempo and time signature; the bar plays on the audio clock with a
// playhead, the note sounding lit, and the counting under it.
import { METERS, VALUES, N, R, TRIP, barTicks, total, sig, nameOf, generateBar, distractors, check, barOf, rngOf } from './model.js';
import { renderBar } from './notation.js';
import { createRhythmPlayer } from './player.js';

const LEVELS = {
  1: 'Level 1 · redonda, blanca, negra',
  2: 'Level 2 · + corcheas, silencio de negra',
  3: 'Level 3 · + semicorcheas, puntillos, silencio de corchea',
  4: 'Level 4 · + tresillos, síncopas'
};
const DEFAULTS = { meter: '4/4', bpm: 80, metronome: false, countIn: true, level: 1, mode: 'learn', loop: false, stats: { choose: { right: 0, total: 0, streak: 0 }, write: { right: 0, total: 0, streak: 0 } } };
const freshSeed = () => { try { return crypto.getRandomValues(new Uint32Array(1))[0]; } catch { return (Date.now() * 2654435761) >>> 0; } };

export function createRhythmTab({ root, getContext, settings, save }) {
  const st = settings.rhythm = { ...DEFAULTS, ...(settings.rhythm || {}) };
  st.stats = { choose: { ...DEFAULTS.stats.choose, ...(st.stats?.choose || {}) }, write: { ...DEFAULTS.stats.write, ...(st.stats?.write || {}) } };
  const player = createRhythmPlayer(getContext);
  const $ = (sel) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  root.innerHTML = `
  <div class="rh">
    <div class="rh-bar">
      <label class="rh-field"><span>Time signature</span><select id="rh-meter">${Object.entries(METERS).map(([id, m]) => `<option value="${id}">${esc(m.label)}</option>`).join('')}</select></label>
      <label class="rh-field rh-tempo"><span>Tempo</span><input type="range" id="rh-bpm" min="40" max="200" step="1"><input type="number" id="rh-bpm-n" min="40" max="200"><small id="rh-beat-unit"></small></label>
      <button class="btn rh-toggle" id="rh-metro" type="button" aria-pressed="false"><i></i>Metronome</button>
      <label class="toggle"><input type="checkbox" id="rh-countin"> Count-in bar</label>
      <label class="rh-field"><span>Level</span><select id="rh-level">${Object.entries(LEVELS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
    </div>
    <nav class="rh-modes" role="tablist">
      <button type="button" role="tab" data-mode="learn">Learn the values</button>
      <button type="button" role="tab" data-mode="choose">Listen &amp; choose</button>
      <button type="button" role="tab" data-mode="write">Listen &amp; write</button>
      <span class="rh-score" id="rh-score"></span>
    </nav>
    <div class="rh-stage">
      <div class="rh-caption"><b id="rh-title">Choose a value below</b><small id="rh-sub"></small></div>
      <div class="rh-staff" id="rh-staff"></div>
      <div class="rh-beats" id="rh-beats"></div>
      <div class="rh-actions">
        <button class="btn rh-play" id="rh-play" type="button">▶ Play</button>
        <label class="toggle"><input type="checkbox" id="rh-loop"> Loop</label>
        <span class="rh-count" id="rh-count" aria-live="polite"></span>
      </div>
    </div>
    <section class="rh-panel" id="rh-learn"></section>
    <section class="rh-panel" id="rh-choose">
      <div class="rh-q"><button class="btn rh-play" id="rh-hear" type="button">▶ Hear the rhythm</button><span id="rh-choose-msg">Listen, then choose the bar you heard.</span><button class="btn" id="rh-choose-next" type="button">Next →</button></div>
      <div class="rh-options" id="rh-options"></div>
    </section>
    <section class="rh-panel" id="rh-write">
      <div class="rh-q"><button class="btn rh-play" id="rh-hear-w" type="button">▶ Hear the rhythm</button><span id="rh-write-msg">Listen, then write the bar with the values below.</span><button class="btn" id="rh-write-next" type="button">Next →</button></div>
      <div class="rh-palette" id="rh-palette"></div>
      <div class="rh-q">
        <button class="btn" id="rh-undo" type="button">Undo</button><button class="btn" id="rh-clear" type="button">Clear</button>
        <button class="btn" id="rh-mine" type="button">▶ Hear what I wrote</button><button class="btn rh-check" id="rh-check" type="button">Check</button>
      </div>
      <div class="rh-answer" id="rh-answer"></div>
    </section>
  </div>`;

  // ------------------------------------------------------------------------------------------------ the stage
  let stage = { els: [], marks: null, ghost: false, hidden: false };
  let layout = null; let lastHi = -2;
  const beatUnit = () => { const m = METERS[st.meter]; return m.den === 2 ? 'half notes' : m.compound && m.groups.every((g) => g === 36) ? 'dotted quarters' : m.compound ? 'eighth notes' : 'quarter notes'; };
  function drawStage(hi = -1) {
    const box = $('#rh-staff');
    const width = Math.max(320, Math.min(1100, box.clientWidth || 900));
    if (stage.hidden) {
      const r = renderBar([], st.meter, { width, height: 170, showCounts: false });
      box.innerHTML = r.svg.replace('</svg>', `<text x="${width / 2}" y="85" text-anchor="middle" font-size="40" fill="var(--dim)" font-family="Inter, system-ui, sans-serif">?</text><line id="rh-ph" x1="0" y1="20" x2="0" y2="150" stroke="var(--left)" stroke-width="2" opacity="0"/></svg>`);
      layout = r;
    } else {
      const r = renderBar(stage.els, st.meter, { width, height: 170, highlight: hi, marks: stage.marks, ghost: stage.ghost });
      box.innerHTML = r.svg.replace('</svg>', '<line id="rh-ph" x1="0" y1="18" x2="0" y2="150" stroke="var(--left)" stroke-width="2" opacity="0"/></svg>');
      layout = r;
    }
    lastHi = hi;
    const m = METERS[st.meter];
    $('#rh-beats').innerHTML = m.groups.map((g, i) => `<i data-beat="${i}"></i>`).join('');
  }
  function setStage(els, title, sub = '', extra = {}) {
    stage = { els, marks: null, ghost: false, hidden: false, ...extra };
    $('#rh-title').textContent = title; $('#rh-sub').textContent = sub;
    drawStage();
  }

  // ------------------------------------------------------------------------------------------------ playing
  let playing = null; let endTimer = 0;
  function play(els, { countIn = st.countIn, loop = st.loop } = {}) {
    player.metronome(false);
    clearTimeout(endTimer);
    playing = player.play(els, st.meter, { bpm: st.bpm, metronome: st.metronome, countIn, loop });
    $('#rh-play').textContent = '■ Stop';
    if (playing && !loop) {
      const ms = ((playing.t0 - player.now()) + playing.bar) * 1000 + 250;
      endTimer = setTimeout(() => { stopPlay(); }, ms);
    }
  }
  function stopPlay() {
    clearTimeout(endTimer); player.stop(); playing = null;
    $('#rh-play').textContent = '▶ Play';
    drawStage(-1); $('#rh-count').textContent = '';
    if (st.metronome) player.metronome(true, st.meter, st.bpm);
  }
  // the playhead, the sounding note and the beat lights, from the audio clock
  function frame() {
    requestAnimationFrame(frame);
    if (root.hidden) return;
    const job = player.job || player.metro;
    const beats = $('#rh-beats')?.children || [];
    if (!job) { for (const b of beats) b.classList.remove('on'); return; }
    const t = (player.now() - job.t0) / job.tick; // ticks since the bar's start
    const bar = barTicks(METERS[st.meter]);
    const ph = root.querySelector('#rh-ph');
    if (t < 0) { // the count-in
      const m = METERS[st.meter]; const into = t + bar; let a = 0; let n = 0;
      for (let i = 0; i < m.groups.length; i++) { if (into >= a) n = i + 1; a += m.groups[i]; }
      $('#rh-count').textContent = `count-in: ${n}`;
      if (ph) ph.setAttribute('opacity', '0');
      return;
    }
    const pos = player.job ? (player.job.loop ? t % bar : Math.min(t, bar)) : t % bar;
    // the beat light
    const m = METERS[st.meter]; let a = 0; let beat = 0;
    for (let i = 0; i < m.groups.length; i++) { if (pos >= a) beat = i; a += m.groups[i]; }
    for (const b of beats) b.classList.toggle('on', Number(b.dataset.beat) === beat);
    $('#rh-count').textContent = player.job ? `beat ${beat + 1}` : '';
    if (!player.job) return;
    let hi = -1; let acc = 0;
    stage.els.forEach((e, i) => { if (pos >= acc && pos < acc + e.ticks) hi = i; acc += e.ticks; });
    if (hi !== lastHi && !stage.marks && !stage.hidden) drawStage(hi);
    const ph2 = root.querySelector('#rh-ph');
    if (ph2 && layout) { const x = layout.xAt(pos); ph2.setAttribute('x1', x); ph2.setAttribute('x2', x); ph2.setAttribute('opacity', '0.85'); }
  }
  requestAnimationFrame(frame);

  // ------------------------------------------------------------------------------------------------ learn
  const beatTicks = () => { const m = METERS[st.meter]; return m.den === 2 ? 48 : m.compound && m.groups.every((g) => g === 36) ? 36 : m.compound ? 12 : 24; };
  // a length in beats, as a musician says it: "1½ beats", "⅔ of a beat" (compound time has thirds)
  const FRACTIONS = [[0, ''], [1 / 6, '⅙'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [5 / 6, '⅚']];
  const beatsWord = (ticks) => {
    const b = ticks / beatTicks(); const whole = Math.floor(b + 1e-9); const rest = b - whole;
    const f = FRACTIONS.find(([v]) => Math.abs(v - rest) < 1e-6);
    const n = f ? `${whole || ''}${f[1]}` || '0' : b.toFixed(2);
    return `${n} ${b === 1 ? 'tiempo · beat' : 'tiempos · beats'}`;
  };
  function learnItems() {
    const len = barTicks(METERS[st.meter]);
    const items = [];
    for (const b of ['w', 'h', 'q', 'e', 's']) if (VALUES[b].ticks <= len) items.push({ kind: 'note', base: b, dots: 0 });
    for (const b of ['h', 'q', 'e']) if (VALUES[b].ticks * 1.5 <= len) items.push({ kind: 'dotted', base: b, dots: 1 });
    if (!METERS[st.meter].compound) items.push({ kind: 'triplet', base: 'e', dots: 0 }); // compound time divides the beat in three already
    for (const b of ['w', 'h', 'q', 'e', 's']) if (VALUES[b].ticks <= len) items.push({ kind: 'rest', base: b, dots: 0 });
    return items;
  }
  function learnBar(item) {
    const len = barTicks(METERS[st.meter]);
    if (item.kind === 'dotted') {
      const partner = { h: 'q', q: 'e', e: 's' }[item.base];
      const out = []; while (total(out) + VALUES[item.base].ticks * 2 <= len) out.push(N(item.base, 1), N(partner));
      if (!out.length) out.push(N(item.base, 1));
      for (const b of ['h', 'q', 'e', 's']) while (total(out) + VALUES[b].ticks <= len) out.push(R(b));
      return out;
    }
    if (item.kind === 'rest') { // a rest between notes, so it is heard as a silence
      const n = VALUES[item.base].ticks; const out = [];
      if (n >= len) return [R(item.base)];
      while (total(out) + n * 2 <= len) out.push(N(item.base), R(item.base));
      for (const b of ['h', 'q', 'e', 's']) while (total(out) + VALUES[b].ticks <= len) out.push(N(b));
      return out;
    }
    return barOf(item.base, item.dots, st.meter, { triplet: item.kind === 'triplet' });
  }
  function renderLearn() {
    const items = learnItems();
    $('#rh-learn').innerHTML = `<p class="help">Each card is one bar of ${esc(st.meter)} filled with that value. Click it to see it big, hear it and count it. The beat here is the ${beatUnit().replace(/s$/, '')}.</p>
      <div class="rh-cards">${items.map((it, i) => {
        const one = it.kind === 'triplet' ? TRIP()[0] : (it.kind === 'rest' ? R : N)(it.base, it.dots);
        const name = nameOf(one);
        const ticks = it.kind === 'triplet' ? 24 : one.ticks;
        const bar = learnBar(it);
        return `<button class="rh-card" type="button" data-i="${i}"><span class="rh-kind">${it.kind === 'rest' ? 'rest · silencio' : it.kind === 'dotted' ? 'dotted · con puntillo' : it.kind === 'triplet' ? 'triplet · tresillo' : 'note · figura'}</span>
          <b>${esc(name.es)}</b><small>${esc(name.en)} · ${it.kind === 'triplet' ? 'three in the time of 1 beat' : esc(beatsWord(ticks))}</small>
          ${renderBar(bar, st.meter, { width: 300, height: 100, showCounts: false }).svg}</button>`;
      }).join('')}</div>`;
    $('#rh-learn').querySelectorAll('.rh-card').forEach((b) => b.addEventListener('click', () => {
      const it = items[Number(b.dataset.i)];
      const one = it.kind === 'triplet' ? TRIP()[0] : (it.kind === 'rest' ? R : N)(it.base, it.dots);
      const nm = nameOf(one);
      const bar = learnBar(it);
      setStage(bar, `${nm.es} · ${nm.en}`, it.kind === 'triplet' ? 'three eighths in the time of two: count "1 trip let"' : `${beatsWord(it.kind === 'triplet' ? 24 : one.ticks)} each`);
      play(bar, { countIn: false });
    }));
  }

  // ------------------------------------------------------------------------------------------------ exercises
  let question = null; // { answer, options, answered, written }
  const score = () => {
    const s = st.stats[st.mode === 'write' ? 'write' : 'choose'];
    $('#rh-score').textContent = st.mode === 'learn' ? '' : `${s.right} / ${s.total} right · streak ${s.streak}`;
  };
  const tally = (mode, ok) => { const s = st.stats[mode]; s.total++; if (ok) { s.right++; s.streak++; } else s.streak = 0; save(); score(); };

  function newChoose() {
    const rand = rngOf(freshSeed());
    const answer = generateBar(st.meter, st.level, rand);
    const options = [answer, ...distractors(answer, st.meter, st.level, rand)].map((els) => ({ els, sig: sig(els) }));
    for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
    question = { answer, options, answered: false };
    setStage(answer, 'Which bar did you hear?', `${st.meter} · ${LEVELS[st.level].split(' · ')[1]}`, { hidden: true });
    $('#rh-choose-msg').textContent = 'Listen, then choose the bar you heard.';
    const box = $('#rh-options');
    box.innerHTML = options.map((o, i) => `<button class="rh-option" type="button" data-i="${i}"><span class="rh-letter">${'ABCD'[i]}</span>${renderBar(o.els, st.meter, { width: 420, height: 110, showCounts: false }).svg}</button>`).join('');
    box.querySelectorAll('.rh-option').forEach((b) => b.addEventListener('click', () => answerChoose(Number(b.dataset.i))));
    play(answer);
  }
  function answerChoose(i) {
    if (!question || question.answered) { if (question) play(question.options[i].els, { countIn: false }); return; }
    question.answered = true;
    const ok = question.options[i].sig === sig(question.answer);
    tally('choose', ok);
    root.querySelectorAll('.rh-option').forEach((b, k) => { const right = question.options[k].sig === sig(question.answer); b.classList.toggle('right', right); b.classList.toggle('wrong', k === i && !ok); });
    $('#rh-choose-msg').textContent = ok ? 'Right! Here it is, counted. Click any option to hear it.' : `Not that one — the answer is ${'ABCD'[question.options.findIndex((o) => o.sig === sig(question.answer))]}. Click any option to hear the difference.`;
    setStage(question.answer, ok ? 'Right!' : 'This is what you heard', 'count it along');
  }

  // write: a palette of values; each click adds one if it fits
  const palette = { dots: false, rest: false };
  function availableValues() {
    const lv = st.level; const out = ['w', 'h', 'q'];
    if (lv >= 2) out.push('e');
    if (lv >= 3) out.push('s');
    return out;
  }
  function renderPalette() {
    const vals = availableValues();
    const len = barTicks(METERS[st.meter]);
    const left = len - total(question?.written || []);
    $('#rh-palette').innerHTML = vals.map((b) => {
      const el = (palette.rest ? R : N)(b, palette.dots ? 1 : 0);
      const fits = el.ticks <= left && !(palette.dots && b === 's');
      const nm = nameOf(el);
      return `<button class="rh-pal" type="button" data-b="${b}" ${fits ? '' : 'disabled'} title="${esc(nm.en)}">${renderBar([el], st.meter, { width: 70, height: 74, showCounts: false, showTime: false }).svg}<small>${esc(nm.es)}</small></button>`;
    }).join('') + `<span class="rh-mods">
      <label class="toggle"><input type="checkbox" id="rh-dot" ${palette.dots ? 'checked' : ''} ${st.level >= 1 ? '' : 'disabled'}> dotted · puntillo</label>
      <label class="toggle"><input type="checkbox" id="rh-rest" ${palette.rest ? 'checked' : ''} ${st.level >= 2 ? '' : 'disabled'}> rest · silencio</label>
      ${st.level >= 4 && !METERS[st.meter].compound ? `<button class="btn" id="rh-trip" type="button" ${left >= 24 ? '' : 'disabled'}>+ tresillo (3 in 1 beat)</button>` : ''}</span>`;
    $('#rh-palette').querySelectorAll('.rh-pal').forEach((b) => b.addEventListener('click', () => addWritten((palette.rest ? R : N)(b.dataset.b, palette.dots ? 1 : 0))));
    $('#rh-dot').addEventListener('change', (e) => { palette.dots = e.target.checked; renderPalette(); });
    $('#rh-rest').addEventListener('change', (e) => { palette.rest = e.target.checked; renderPalette(); });
    $('#rh-trip')?.addEventListener('click', () => { for (const t of TRIP()) addWritten(t, true); renderPalette(); });
  }
  function addWritten(el, quiet) {
    if (!question || question.checked) return;
    const len = barTicks(METERS[st.meter]);
    if (total(question.written) + el.ticks > len) return;
    question.written.push(el);
    if (!quiet) renderPalette();
    showWritten();
  }
  function showWritten() {
    const len = barTicks(METERS[st.meter]);
    const left = len - total(question.written);
    setStage(question.written, question.written.length ? 'Your bar' : 'Write the bar you heard', left ? `${left === len ? 'empty' : 'still to write:'} ${left === len ? '' : beatsWord(left)}` : 'full — press Check', { ghost: true });
  }
  function newWrite() {
    const rand = rngOf(freshSeed());
    question = { answer: generateBar(st.meter, st.level, rand), written: [], checked: false };
    palette.dots = false; palette.rest = false;
    $('#rh-answer').innerHTML = '';
    $('#rh-write-msg').textContent = 'Listen, then write the bar with the values below.';
    renderPalette(); showWritten();
    play(question.answer);
  }
  function checkWrite() {
    if (!question || question.checked) return;
    const len = barTicks(METERS[st.meter]);
    if (total(question.written) < len) { $('#rh-write-msg').textContent = `The bar is not full yet: ${beatsWord(len - total(question.written))} to go.`; return; }
    const r = check(question.answer, question.written);
    question.checked = true;
    tally('write', r.ok);
    setStage(question.written, r.ok ? 'Right!' : 'Your bar — green is right, red is not', '', { marks: r.marks });
    $('#rh-answer').innerHTML = `<p class="help">${r.ok ? 'Exactly the bar you heard.' : 'The bar you heard, counted:'}</p>${r.ok ? '' : renderBar(question.answer, st.meter, { width: 720, height: 150, marks: r.answerMarks }).svg}`;
    $('#rh-write-msg').textContent = r.ok ? 'Well done. Next →' : 'Compare them, hear both, then try the next one.';
  }

  // ------------------------------------------------------------------------------------------------ controls
  function setMode(mode) {
    st.mode = mode; save(); stopPlay();
    root.querySelectorAll('.rh-modes [role=tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
    for (const id of ['learn', 'choose', 'write']) $(`#rh-${id}`).hidden = id !== mode;
    score();
    if (mode === 'learn') {
      renderLearn();
      // the value that makes the beat: a dotted quarter in 6/8, 9/8, 12/8; a half in 2/2; a quarter otherwise
      const m = METERS[st.meter]; const dotted = m.compound && m.groups.every((g) => g === 36);
      const base = m.den === 2 ? 'h' : m.compound && !dotted ? 'e' : 'q';
      const nm = nameOf(N(base, dotted ? 1 : 0));
      setStage(barOf(base, dotted ? 1 : 0, st.meter), `${nm.es} · ${nm.en}`, `the beat in ${st.meter} — click a card below to see, hear and count any value`);
    }
    if (mode === 'choose') newChoose();
    if (mode === 'write') newWrite();
  }
  function refreshAll() { $('#rh-beat-unit').textContent = `${beatUnit()} per minute`; setMode(st.mode); }
  $('#rh-meter').value = st.meter; $('#rh-bpm').value = st.bpm; $('#rh-bpm-n').value = st.bpm; $('#rh-countin').checked = st.countIn; $('#rh-level').value = String(st.level); $('#rh-loop').checked = st.loop;
  const metroBtn = () => { $('#rh-metro').setAttribute('aria-pressed', String(st.metronome)); $('#rh-metro').classList.toggle('on', st.metronome); };
  metroBtn();
  $('#rh-meter').addEventListener('change', (e) => { st.meter = e.target.value; save(); if (st.metronome && !playing) player.metronome(true, st.meter, st.bpm); refreshAll(); });
  const setBpm = (v) => { st.bpm = Math.max(40, Math.min(200, Number(v) || 80)); $('#rh-bpm').value = st.bpm; $('#rh-bpm-n').value = st.bpm; save(); if (st.metronome && !playing) player.metronome(true, st.meter, st.bpm); };
  $('#rh-bpm').addEventListener('input', (e) => setBpm(e.target.value));
  $('#rh-bpm-n').addEventListener('change', (e) => setBpm(e.target.value));
  $('#rh-metro').addEventListener('click', () => { st.metronome = !st.metronome; save(); metroBtn(); if (!playing) player.metronome(st.metronome, st.meter, st.bpm); });
  $('#rh-countin').addEventListener('change', (e) => { st.countIn = e.target.checked; save(); });
  $('#rh-loop').addEventListener('change', (e) => { st.loop = e.target.checked; save(); });
  $('#rh-level').addEventListener('change', (e) => { st.level = Number(e.target.value); save(); refreshAll(); });
  root.querySelectorAll('.rh-modes [role=tab]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#rh-play').addEventListener('click', () => { if (playing) { stopPlay(); return; } const els = st.mode === 'learn' ? stage.els : question?.answer || stage.els; play(els, { countIn: st.mode !== 'learn' && st.countIn }); });
  $('#rh-hear').addEventListener('click', () => question && play(question.answer));
  $('#rh-hear-w').addEventListener('click', () => question && play(question.answer));
  $('#rh-choose-next').addEventListener('click', newChoose);
  $('#rh-write-next').addEventListener('click', newWrite);
  $('#rh-undo').addEventListener('click', () => { if (question && !question.checked) { const last = question.written.pop(); if (last?.tuplet) { question.written = question.written.filter((e) => e.tuplet?.id !== last.tuplet.id); } renderPalette(); showWritten(); } });
  $('#rh-clear').addEventListener('click', () => { if (question && !question.checked) { question.written = []; renderPalette(); showWritten(); } });
  $('#rh-mine').addEventListener('click', () => { if (question?.written.length) play(question.written, { countIn: false }); });
  $('#rh-check').addEventListener('click', checkWrite);
  window.addEventListener('resize', () => drawStage(lastHi));

  let started = false;
  return {
    /** The tab was opened (the first time builds it) or closed (stops the sound). */
    show(on) {
      if (on && !started) { started = true; refreshAll(); }
      if (!on) { stopPlay(); player.metronome(false); }
      else if (st.metronome) player.metronome(true, st.meter, st.bpm);
    },
    get state() { return { st, question, stage, playing: !!playing }; },
    answerChoose, addWritten, checkWrite, newChoose, newWrite, setMode
  };
}
