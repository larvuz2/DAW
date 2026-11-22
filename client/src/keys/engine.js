// GGS Keys — the listening half: which notes sound, which of them are the left hand, what chord they make, what key the
// playing is in, and where it could go next (each next chord voiced from the notes under the left hand now, so the
// page can show which keys would move). No DOM here: main.js feeds notes in, draw.js reads the state out.
import { detectChords, detectKey, keyContext, readChord, analyzeChord, chordTension } from '../../../packages/core/src/harmony.js';
import { suggestNext, substitutions, identifyProgression } from '../../../packages/core/src/chordflow.js';
import { readContext, family, seventh } from './context.js';

export const NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const mod12 = (n) => ((n % 12) + 12) % 12;
// keys whose signature has sharps (spell with sharps there)
const SHARP_KEYS = new Set(['G major', 'D major', 'A major', 'E major', 'B major', 'F# major', 'E minor', 'B minor', 'F# minor', 'C# minor', 'G# minor', 'D# minor']);

/** The moods a next chord can be heard as, with the colour the page draws them in and a one-word idea of each. */
export const MOODS = {
  home: { label: 'home', color: '#7fd6a3', idea: 'resolves, comes to rest' },
  pop: { label: 'pop', color: '#ffcf5a', idea: 'familiar, bright and open' },
  jazzy: { label: 'jazzy', color: '#6fb4ff', idea: 'sevenths, ii–V pull, substitutes' },
  dark: { label: 'darker', color: '#b48cff', idea: 'borrowed from the minor side' },
  mysterious: { label: 'mysterious', color: '#4fd1c5', idea: 'chromatic, floating, unexpected' },
  bright: { label: 'brighter', color: '#ffe3a3', idea: 'lifts, Lydian and major colour' },
  tense: { label: 'tension', color: '#ff7a6b', idea: 'wants to move on' }
};

/** Settings the engine reads (main.js keeps the rest). */
export const ENGINE_DEFAULTS = {
  split: 'auto', // auto | note | all
  splitNote: 60, // with split "note": notes below it are the left hand
  handSpan: 16, // auto: the left hand is the lowest note and what lies within this many semitones of it (a tenth and a bit)…
  maxLeft: 4, // …up to this many notes
  chordFrom: 'left+', // left (left hand only) | left+ (the right hand helps when the left plays one or two notes) | both
  keyMode: 'auto', // auto | lock
  lockedKey: 'C major',
  keyMemory: 20, // seconds: how long what was played counts for the key
  colour: 'auto', // triads | sevenths | extended | auto (follows what you play)
  count: 5,
  useContext: true, // read the last three chords (the current one and two before) to choose the paths
  moods: { home: true, pop: true, jazzy: true, dark: true, mysterious: true, bright: true, tense: true }
};

export function createEngine(settings) {
  const s = settings;
  const down = new Map(); // key → { vel, t } physically held
  const held = new Set(); // keys still sounding because of the pedal
  let pedal = false;
  const pcWeight = new Array(12).fill(0); // the key detector's memory
  let lastDecay = performance.now();
  let key = { name: 'C major', tonic: 0, scale: 'major', confidence: 0, runnerUp: null, since: 0 };
  let pendingKey = null;
  let current = null; // the chord read now, or the last one when everything is let go
  let live = false; // true while notes sound
  const history = []; // chords in the order they were played: { name, numeral, t }
  let suggestions = [];
  let lastContext = { window: [], motion: [], phrase: null, points: [] };
  let leftNotes = [];
  let rightNotes = [];
  let version = 0; // goes up whenever something the page draws changed
  const listeners = new Set();

  const sounding = () => [...new Set([...down.keys(), ...held])].sort((a, b) => a - b);

  function hands(notes) {
    if (!notes.length) return [[], []];
    if (s.split === 'all') return [notes, []];
    if (s.split === 'note') return [notes.filter((n) => n < s.splitNote), notes.filter((n) => n >= s.splitNote)];
    // auto: the lowest note and what lies close above it is the left hand — cut at the widest gap inside that reach
    const low = notes[0];
    const reach = notes.filter((n) => n - low <= s.handSpan).slice(0, s.maxLeft);
    // the hands part at the widest gap (a fifth or more) up to the end of that reach — when something is really above
    // it: a note out of the left hand's reach, or a chord of three notes or more (the right hand coming in low). A spread
    // left hand alone (G2–F3–B3) has neither, and stays one hand.
    let cut = reach.length; let widest = 0;
    for (let i = 1; i <= reach.length && i < notes.length; i++) {
      const gap = notes[i] - notes[i - 1];
      if (gap >= 7 && gap > widest && (notes.length > reach.length || notes.length - i >= 3)) { widest = gap; cut = i; }
    }
    return [notes.slice(0, cut), notes.slice(cut)];
  }

  const spell = () => (SHARP_KEYS.has(key.name) ? NAMES_SHARP : NAMES_FLAT);
  const noteName = (n) => spell()[mod12(n)];

  /** Name what the left hand (and, when it needs help, the right) plays. */
  function readNow(left, right) {
    const sp = spell();
    const pool = s.chordFrom === 'both' || (s.chordFrom === 'left+' && new Set(left.map(mod12)).size < 3) ? [...left, ...right] : left;
    const pcs = [...new Set(pool.map(mod12))];
    if (!pool.length) return null;
    if (pcs.length === 1) return { name: sp[pcs[0]], root: pcs[0], quality: 'note', bass: mod12(pool[0]), single: true, pcs };
    if (pcs.length === 2) {
      // a shell or a dyad: name it by its interval above the lowest note
      const lo = mod12(pool[0]); const hi = pcs.find((p) => p !== lo); const iv = mod12(hi - lo);
      const Q = { 7: ['5', 'power fifth'], 4: ['', 'major third'], 3: ['m', 'minor third'], 10: ['7', 'shell: root + 7th'], 11: ['maj7', 'shell: root + maj7'], 9: ['6', 'shell: root + 6th'], 5: ['sus4', 'fourth'], 2: ['sus2', 'second'], 6: ['7(♭5)', 'tritone'], 8: ['+', 'augmented'], 1: ['', 'cluster'] };
      const q = Q[iv] || ['', 'interval'];
      if (iv === 1) return { name: `${sp[lo]}·${sp[hi]}`, root: lo, quality: 'dyad', bass: lo, pcs, hint: q[1] };
      const quality = { '5': '5', '': '', m: 'm', '7': '7', maj7: 'maj7', '6': '6', sus4: 'sus4', sus2: 'sus2', '7(♭5)': '7', '+': 'aug' }[q[0]];
      return { name: `${sp[lo]}${q[0]}`, root: lo, quality, bass: lo, pcs, hint: q[1], shell: true };
    }
    const found = detectChords(pool, { spell: (pc) => sp[pc] });
    if (!found.length) return null;
    const best = found[0];
    // other readings worth knowing (C6 = Am7/C), not the trivial ones (C5 inside C)
    const alternatives = found.slice(1, 4).filter((x) => x.quality !== '5' && x.score > best.score - 0.15 && x.root !== best.root).map((x) => x.name).slice(0, 2);
    return { name: best.name, root: best.root, quality: best.quality, bass: best.bass, pcs, alternatives, score: best.score };
  }

  // ------------------------------------------------------------------------------------------- the key, live
  function feedKey(note, weight) { pcWeight[mod12(note)] += weight; }
  function decayKey(now) {
    const dt = (now - lastDecay) / 1000;
    lastDecay = now;
    if (dt <= 0) return;
    const k = Math.pow(0.5, dt / Math.max(2, s.keyMemory));
    for (let i = 0; i < 12; i++) pcWeight[i] *= k;
    // what is held keeps counting while it sounds, the left hand more
    for (const n of sounding()) feedKey(n, dt * (leftNotes.includes(n) ? 1.6 : 1));
    if (current && !current.single && live) feedKey(current.root, dt * 0.8);
  }
  function judgeKey(now) {
    if (s.keyMode === 'lock') {
      const [tonicName, scale] = s.lockedKey.split(' ');
      const tonic = NAMES_FLAT.indexOf(tonicName) >= 0 ? NAMES_FLAT.indexOf(tonicName) : NAMES_SHARP.indexOf(tonicName);
      if (key.name !== s.lockedKey) { key = { name: s.lockedKey, tonic, scale, confidence: 1, runnerUp: null, since: now }; version++; }
      return;
    }
    const total = pcWeight.reduce((a, b) => a + b, 0);
    if (total < 1.5) return;
    const notes = pcWeight.map((w, pc) => ({ key: 60 + pc, length: Math.round(w * 100) }));
    const ranked = detectKey(notes, { count: 3 });
    if (!ranked.length) return;
    const top = ranked[0];
    const name = `${top.key} ${top.scale}`;
    const confidence = Math.max(0, Math.min(1, (top.score - (ranked[1]?.score ?? 0)) * 4 + top.score * 0.5));
    if (name === key.name) { key.confidence = confidence; key.runnerUp = ranked[1] ? `${ranked[1].key} ${ranked[1].scale}` : null; return; }
    // a new key must lead for a moment before the page follows it (no flicker on one borrowed chord)
    if (!pendingKey || pendingKey.name !== name) pendingKey = { name, since: now };
    if (now - pendingKey.since > 1800 || key.confidence < 0.05) {
      key = { name, tonic: top.tonic, scale: top.scale, confidence, runnerUp: ranked[1] ? `${ranked[1].key} ${ranked[1].scale}` : null, since: now };
      pendingKey = null;
      refreshSuggestions();
      version++;
    }
  }

  // ------------------------------------------------------------------------------------------- where to go next
  const IMPORTANCE = [4, 3, 10, 11, 9, 5, 2, 0, 14, 13, 15, 17, 18, 21, 20, 7, 6, 8, 1];
  /** The chord as the left hand would voice it, moving as little as it can from the notes it holds now. */
  function voiceFrom(fromNotes, chord) {
    const size = Math.max(1, Math.min(5, fromNotes.length || 3));
    const root = chord.root;
    const others = [...chord.intervals].sort((a, b) => (IMPORTANCE.indexOf(a) + 99 * (IMPORTANCE.indexOf(a) < 0)) - (IMPORTANCE.indexOf(b) + 99 * (IMPORTANCE.indexOf(b) < 0)))
      .filter((iv) => iv % 12 !== 0).map((iv) => mod12(root + iv));
    const uniq = [...new Set(others)];
    if (size === 1) {
      const n = fromNotes[0];
      const to = nearestWith(n, root);
      return finish(fromNotes, [to], chord);
    }
    const need = [root, ...uniq].slice(0, size);
    while (need.length < size) need.push(need[need.length % Math.max(1, need.length)]);
    let best = null;
    for (const perm of permutations(need)) {
      const to = fromNotes.map((n, i) => nearestWith(n, perm[i]));
      const sorted = [...to].sort((a, b) => a - b);
      let cost = 0; let moved = 0;
      to.forEach((t, i) => { const d = Math.abs(t - fromNotes[i]); cost += d; if (d) moved++; });
      cost += moved * 0.6;
      if (new Set(to).size < to.length) cost += 6;
      if (to.some((t, i) => i && (t < to[i - 1]) !== (fromNotes[i] < fromNotes[i - 1]))) cost += 1;
      const bassPc = mod12(sorted[0]);
      if (bassPc !== root) cost += bassPc === mod12(root + (chord.intervals.includes(10) ? 10 : chord.intervals.includes(11) ? 11 : 99)) ? 2.2 : 1.1;
      for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] < 3 && sorted[i - 1] < 52) cost += 1.5; // mud low down
      if (!best || cost < best.cost) best = { to, cost };
    }
    return finish(fromNotes, best.to, chord);
  }
  function nearestWith(n, pc) {
    const d = mod12(pc - n);
    return d <= 6 ? n + d : n - (12 - d);
  }
  function finish(from, to, chord) {
    const moves = from.map((f, i) => ({ from: f, to: to[i] })).filter((m) => m.from !== m.to);
    const stays = from.filter((f, i) => f === to[i]);
    return { notes: [...to].sort((a, b) => a - b), moves, stays, cost: moves.reduce((a, m) => a + Math.abs(m.to - m.from), 0), chord };
  }
  function* permutations(list) {
    if (list.length <= 1) { yield list; return; }
    const seen = new Set();
    for (let i = 0; i < list.length; i++) {
      if (seen.has(list[i])) continue;
      seen.add(list[i]);
      for (const rest of permutations([...list.slice(0, i), ...list.slice(i + 1)])) yield [list[i], ...rest];
    }
  }

  /** What a next chord sounds like from here: one mood, and a few words. */
  function moodOf(c, info, from) {
    const q = c.quality;
    const rootMove = from ? mod12(c.root - from.root) : 0;
    const t = info.tension ?? 0.4;
    if (info.kind === 'tritone substitute') return ['jazzy', 'tritone substitute'];
    if (info.kind === 'approach') return [/dim/.test(q) ? 'mysterious' : 'jazzy', info.numeral ? `leads into it (${info.numeral})` : 'approach chord'];
    if (info.function === 'secondary dominant' || /\/(?!\d)/.test(info.numeral || '') && /7/.test(q)) return ['jazzy', `secondary dominant ${info.numeral}`];
    if (info.kind === 'borrowed') {
      const mode = (info.borrowedFrom || '').split(' ').slice(1).join(' ');
      if (/lydian/.test(mode) && !/minor|phrygian/.test(mode)) return ['bright', `Lydian colour ${info.numeral}`];
      if (/mixolydian/.test(mode)) return ['pop', `bluesy ${info.numeral} · mixolydian`];
      if (/dorian/.test(mode) && !q.startsWith('m')) return ['jazzy', `${info.numeral} · dorian`];
      return ['dark', `borrowed ${info.numeral}${mode ? ` · ${mode}` : ''}`];
    }
    if (info.kind === 'chromatic' || info.pool === 'chromatic') {
      if (rootMove === 4 || rootMove === 8 || rootMove === 3 || rootMove === 9) return ['mysterious', `chromatic mediant ${info.numeral}`];
      return ['mysterious', `chromatic ${info.numeral}`];
    }
    if (/maj7#11|#11|lyd/.test(q)) return ['bright', `Lydian colour ${info.numeral}`];
    if (info.function === 'tonic' && /^(I|i)(?![iIvV])/.test(info.numeral || '')) return ['home', `back home ${info.numeral}`];
    if (info.function === 'dominant' || t > 0.55) return ['tense', `dominant pull ${info.numeral}`];
    if (/(7|9|11|13)/.test(q)) return ['jazzy', `${info.numeral} with colour`];
    if (q === 'm' || q === 'dim') return ['dark', `${info.numeral} minor shade`];
    return ['pop', `${info.numeral} ${info.function || ''}`.trim()];
  }

  /** Make a chord name richer or plainer to match the colour setting (and what is being played). */
  function colourise(name) {
    let mode = s.colour;
    if (mode === 'auto') mode = current && /(9|11|13|6\/9)/.test(current.quality || '') ? 'extended' : current && /7|6/.test(current.quality || '') ? 'sevenths' : 'triads';
    if (mode !== 'extended') return name;
    return name.replace(/^([A-G][b#]?)(maj7|m7|7)(?![\d#b])/, (m, r, q) => r + ({ maj7: 'maj9', m7: 'm9', 7: '9' }[q]));
  }

  function refreshSuggestions() {
    suggestions = [];
    if (!current || current.single && !current.root && current.root !== 0) return;
    const keyName = key.name.split(' ');
    const sevenths = s.colour === 'sevenths' || s.colour === 'extended' || (s.colour === 'auto' && /7|9|11|13|6/.test(current.quality || ''));
    const past = history.slice(-4).map((h) => h.name);
    if (!past.length || past[past.length - 1] !== current.name) past.push(current.name);
    let cands = [];
    try { cands = suggestNext(past.filter((x) => !/·/.test(x)), keyName[0], keyName[1], { count: 14, sevenths }); } catch { cands = []; }
    let subs = [];
    try { if (!current.single) subs = substitutions(current.name, keyName[0], keyName[1]).filter((x) => x.kind === 'tritone substitute' || x.kind === 'approach').slice(0, 4); } catch { subs = []; }
    // where the playing comes from: the current chord and the two before it
    const window = past.filter((x) => !/·/.test(x)).slice(-3);
    let context = { window: [], motion: [], phrase: null, points: [] };
    if (s.useContext) { try { context = readContext(window, key.name); } catch { /* a chord the key cannot read */ } }
    lastContext = context;
    const pool = [...cands.map((c) => ({ ...c, source: 'next' })), ...subs.map((x) => ({ chord: x.chord, numeral: x.numeral, kind: x.kind, why: x.why, score: 0.5, source: 'sub' }))];
    // chords the context points to that the engine did not offer join the pool
    for (const pt of context.points) if (pt.weight > 0 && !pool.some((x) => x.chord === pt.chord)) pool.push({ chord: pt.chord, score: 0.35, source: 'context' });
    const ctx = keyContext(keyName[0], keyName[1]);
    const from = current.single ? null : current;
    const seen = new Set([`${current.root}:${current.quality}`]);
    const scored = [];
    for (const p of pool) {
      let chord;
      try { chord = readChord(colourise(p.chord), ctx); } catch { try { chord = readChord(p.chord, ctx); } catch { continue; } }
      const sig = `${chord.root}:${chord.quality}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      let info = {};
      try { info = { ...analyzeChord(chord, keyName[0], keyName[1]), tension: chordTension(chord, ctx).tension }; } catch { info = {}; }
      info = { ...info, kind: p.kind === 'tritone substitute' || p.kind === 'approach' ? p.kind : info.kind, pool: p.pool };
      const [mood, words] = moodOf(chord, { ...info, numeral: info.numeral || p.numeral }, from);
      if (!s.moods[mood]) continue;
      const voicing = voiceFrom(leftNotes.length ? leftNotes : lastLeft, chord);
      // what the last three chords say about this one: the strongest reason wins the words, the weights add up
      const weights = []; let reason = ''; let best = 0;
      for (const pt of context.points) {
        let pc; try { pc = readChord(pt.chord, ctx); } catch { continue; }
        const exact = pc.root === chord.root && pc.quality === chord.quality && (pc.bass ?? null) === (chord.bass ?? null);
        // the same chord with or without a seventh counts (C for Cmaj7), another seventh does not (C7 is not home)
        const close = pc.root === chord.root && family(pc) === family(chord) && (!seventh(pc) || !seventh(chord) || seventh(pc) === seventh(chord));
        if (!exact && !close) continue;
        const w = pt.weight * (exact ? 1 : 0.8);
        weights.push(w);
        if (w > best && pt.reason) { best = w; reason = pt.reason; }
      }
      // reasons that agree add up, each counting half as much as the one before (two reasons beat one, ten do not win)
      const pos = weights.filter((w) => w > 0).sort((a, b) => b - a); const neg = weights.filter((w) => w < 0);
      const boost = pos.reduce((sum, w, i) => sum + w / 2 ** i, 0) + neg.reduce((a, b) => a + b, 0);
      // the context can lift a chord well above the engine's own ranking, never without limit
      const score = 0.6 * (p.score ?? 0.5) + Math.max(-0.2, Math.min(0.9, boost));
      scored.push({ name: chord.name, numeral: info.numeral || p.numeral || '', mood, words: best >= 0.2 ? reason : words, why: p.why || info.why || '', score, base: p.score ?? 0.5, context: best >= 0.2 ? reason : '', voicing, chord });
    }
    // the best first, then one of each mood before a second of any: the paths stay different from each other
    scored.sort((a, b) => b.score - a.score);
    const out = []; const used = new Map();
    const lead = scored.filter((c) => c.context).slice(0, 2);
    for (const c of lead) { out.push(c); used.set(c.mood, (used.get(c.mood) || 0) + 1); }
    for (const round of [0, 1, 2]) for (const c of scored) {
      if (out.length >= s.count) break;
      if (out.includes(c)) continue;
      if ((used.get(c.mood) || 0) > round) continue;
      out.push(c); used.set(c.mood, (used.get(c.mood) || 0) + 1);
    }
    // the path that fits the phrase best first (it is drawn in the middle and shown on the keys); among near-equals,
    // the one that moves fewer fingers
    out.sort((a, b) => (b.score - a.score > 0.05 ? 1 : a.score - b.score > 0.05 ? -1 : 0) || a.voicing.moves.length - b.voicing.moves.length || b.score - a.score);
    suggestions = out;
  }

  // ------------------------------------------------------------------------------------------- notes in
  let lastLeft = [];
  let settleTimer = 0;
  // what was sounding before this change: letting go of a chord one finger at a time must not rename it
  let before = [];
  function update() {
    const notes = sounding();
    const releasing = notes.length < before.length && notes.every((n) => before.includes(n));
    before = notes;
    const [l, r] = hands(notes);
    leftNotes = l; rightNotes = r;
    live = notes.length > 0;
    if (l.length && !releasing) lastLeft = l;
    const read = releasing ? null : readNow(l, r);
    if (read && (!current || read.name !== current.name || !sameNotes(read.pcs, current.pcs))) {
      const changed = !current || read.name !== current.name;
      current = { ...read, left: [...l] };
      if (changed) {
        // a chord counts in the history once it has stayed a moment (a rolled chord is one chord, not three)
        clearTimeout(settleTimer);
        const name = current.name;
        settleTimer = setTimeout(() => {
          if (current?.name !== name || current.single) return;
          if (history[history.length - 1]?.name !== name) {
            history.push({ name, numeral: numeralNow(current), t: performance.now() });
            if (history.length > 64) history.shift();
            refreshSuggestions(); version++; emit('chord', current);
          }
        }, 140);
      }
      refreshSuggestions();
    } else if (read && current) {
      current.left = [...l];
    } else if (releasing) {
      refreshSuggestions(); // the paths stay, voiced from the left hand that was there
    }
    version++;
  }
  const sameNotes = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function numeralNow(c) {
    if (!c || c.single || c.quality === 'dyad') return '';
    try { const k = key.name.split(' '); return analyzeChord(readChord(c.name), k[0], k[1]).numeral; } catch { return ''; }
  }

  const emit = (type, data) => { for (const fn of listeners) fn(type, data); };

  return {
    noteOn(note, vel = 0.8) {
      down.set(note, { vel, t: performance.now() });
      held.delete(note);
      feedKey(note, 0.6 + vel);
      update();
    },
    noteOff(note) {
      if (!down.has(note)) return;
      down.delete(note);
      if (pedal) held.add(note);
      update();
    },
    pedal(on) {
      pedal = on;
      if (!on) { held.clear(); update(); }
      version++;
    },
    allOff() { down.clear(); held.clear(); update(); },
    tick(now = performance.now()) { decayKey(now); judgeKey(now); },
    refresh() { refreshSuggestions(); version++; },
    resetKey() { pcWeight.fill(0); key.confidence = 0; version++; },
    clearHistory() { history.length = 0; refreshSuggestions(); version++; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get state() {
      return {
        // the chords played so far, read in the key as it stands now
        version, down, held, pedal, live, key, current, suggestions, noteName, context: lastContext,
        history: history.map((h) => ({ ...h, numeral: numeralNow(h) })),
        left: leftNotes, right: rightNotes, numeral: numeralNow(current), lastLeft,
        progression: history.length >= 2 ? (() => { try { const k = key.name.split(' '); return identifyProgression(history.slice(-4).map((h) => h.name), k[0], k[1])[0] || null; } catch { return null; } })() : null
      };
    },
    voiceFrom, colourise, spell
  };
}

/** What a note above a chord's root is called as a tension: 9, ♭9, #11, 13 … (chord tones by their degree). */
export function degreeName(note, root, quality = '') {
  const iv = mod12(note - root);
  const minor = /^m(?!aj)/.test(quality) || quality === 'dim' || quality === 'm7b5';
  const seventh = /7|9|11|13/.test(quality);
  return ({ 0: 'R', 1: '♭9', 2: '9', 3: minor ? '♭3' : '#9', 4: '3', 5: '11', 6: quality.includes('b5') || quality === 'dim' ? '♭5' : '#11', 7: '5', 8: '♭13', 9: seventh ? '13' : '6', 10: '♭7', 11: '7' })[iv];
}
