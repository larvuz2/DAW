// Chords & Scales: the lessons, from the very first scale to progressions where one key moves at a time.
// Pure functions (no DOM, no audio): scales and modes with their spelling and character, chord prompts, the chords of a
// mode, chains of chords that move one note, the library's progressions voiced so that each hand moves least, and the
// checks that decide whether what is under the hands is the chord or the note asked for. Seeded: same seed, same lesson.
import { readChord } from '../../../../packages/core/src/harmony.js';
import { romanToChord } from '../../../../packages/core/src/music.js';
import { findProgressions, progressionInKey, neoRiemannian } from '../../../../packages/core/src/chordflow.js';

export const mod12 = (n) => ((n % 12) + 12) % 12;
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
/** The roots offered, as a musician writes them. */
export const ROOTS = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const rootPc = (name) => ROOTS.indexOf(name) >= 0 ? ROOTS.indexOf(name) : pcOf(name);
/** 'Eb', 'E♭', 'F#', 'Cb' → pitch class. */
export function pcOf(name) {
  const m = /^([A-G])((?:b|♭|#|♯|x|𝄪)*)/u.exec(String(name)); if (!m) return 0;
  let pc = LETTER_PC[LETTERS.indexOf(m[1])];
  for (const c of m[2]) pc += c === 'b' || c === '♭' ? -1 : c === 'x' || c === '𝄪' ? 2 : 1;
  return mod12(pc);
}
const ACC = { '-2': '𝄫', '-1': '♭', 0: '', 1: '♯', 2: '𝄪' };
/** A note name for a pitch class written on a given letter (E♯, F♭, B𝄫 when the theory needs it). */
function onLetter(pc, letterIndex) {
  const L = mod12(letterIndex * 1) % 7; const nat = LETTER_PC[((letterIndex % 7) + 7) % 7];
  let d = mod12(pc - nat); if (d > 6) d -= 12;
  return Math.abs(d) <= 2 ? `${LETTERS[((letterIndex % 7) + 7) % 7]}${ACC[d]}` : `${LETTERS[L]}?`;
}
const letterOf = (name) => LETTERS.indexOf(String(name)[0]);
/** ASCII spelling (for the harmony library) → display (♭ ♯). */
export const pretty = (s) => String(s).replace(/([A-G])b/g, '$1♭').replace(/([A-G])#/g, '$1♯').replace(/b(\d)/g, '♭$1').replace(/#(\d)/g, '♯$1');
export const ascii = (s) => String(s).replace(/♭/g, 'b').replace(/♯/g, '#');

// ------------------------------------------------------------------------------------------------ scales and modes
/**
 * The scales. `letters`: which letter each degree is written on (so D Dorian has F♮ and B♮, F Lydian has B♮, not C♭).
 * `colour`: the interval that makes the mode itself (its "characteristic note"); `vs`: how it differs from major or minor;
 * `library`: the progression library's name for the mode; `parent`: the 7-note scale whose chords a pentatonic uses.
 */
export const SCALES = {
  ionian: { name: 'Ionian', alias: 'major', group: 'Greek modes', steps: [0, 2, 4, 5, 7, 9, 11], colour: 11, bright: 6, vs: 'the major scale itself: the yardstick the others are measured against', feel: 'bright, settled, at home', library: 'major' },
  dorian: { name: 'Dorian', group: 'Greek modes', steps: [0, 2, 3, 5, 7, 9, 10], colour: 9, bright: 4, vs: 'natural minor with a raised 6th (♮6)', feel: 'minor but hopeful: soul, funk, folk', library: 'dorian' },
  phrygian: { name: 'Phrygian', group: 'Greek modes', steps: [0, 1, 3, 5, 7, 8, 10], colour: 1, bright: 2, vs: 'natural minor with a lowered 2nd (♭2)', feel: 'dark, Spanish, metal', library: 'phrygian' },
  lydian: { name: 'Lydian', group: 'Greek modes', steps: [0, 2, 4, 6, 7, 9, 11], colour: 6, bright: 7, vs: 'major with a raised 4th (♯4)', feel: 'dreamy, floating, film music', library: 'lydian' },
  mixolydian: { name: 'Mixolydian', group: 'Greek modes', steps: [0, 2, 4, 5, 7, 9, 10], colour: 10, bright: 5, vs: 'major with a lowered 7th (♭7)', feel: 'bluesy, rock, sunny swagger', library: 'mixolydian' },
  aeolian: { name: 'Aeolian', alias: 'natural minor', group: 'Greek modes', steps: [0, 2, 3, 5, 7, 8, 10], colour: 8, bright: 3, vs: 'the natural minor scale: major with ♭3, ♭6 and ♭7', feel: 'sad, serious, ballads', library: 'minor' },
  locrian: { name: 'Locrian', group: 'Greek modes', steps: [0, 1, 3, 5, 6, 8, 10], colour: 6, bright: 1, vs: 'Phrygian with a lowered 5th (♭5): its home chord is diminished', feel: 'unstable, never at rest', library: null },
  harmonicMinor: { name: 'Harmonic minor', group: 'Minor scales', steps: [0, 2, 3, 5, 7, 8, 11], colour: 11, vs: 'natural minor with a raised 7th: the leading tone that makes V major', feel: 'classical, exotic, dramatic', library: 'minor' },
  melodicMinor: { name: 'Melodic minor', group: 'Minor scales', steps: [0, 2, 3, 5, 7, 9, 11], colour: 9, vs: 'major with a lowered 3rd (jazz minor)', feel: 'smooth, jazzy, bittersweet', library: 'minor' },
  majorPentatonic: { name: 'Major pentatonic', group: 'Pentatonic & blues', steps: [0, 2, 4, 7, 9], letters: [0, 1, 2, 4, 5], colour: 9, vs: 'major without its 4th and 7th: no half steps, nothing clashes', feel: 'open, folk, country, pop melodies', library: 'major', parent: 'ionian' },
  minorPentatonic: { name: 'Minor pentatonic', group: 'Pentatonic & blues', steps: [0, 3, 5, 7, 10], letters: [0, 2, 3, 4, 6], colour: 10, vs: 'natural minor without its 2nd and 6th', feel: 'blues, rock riffs, soul', library: 'minor', parent: 'aeolian' },
  blues: { name: 'Blues', group: 'Pentatonic & blues', steps: [0, 3, 5, 6, 7, 10], letters: [0, 2, 3, 4, 4, 6], colour: 6, vs: 'minor pentatonic plus the ♭5, the "blue note"', feel: 'blues, gritty, vocal', library: 'minor', parent: 'aeolian' }
};
/** The Greek modes from the brightest to the darkest: each one lowers one note of the one before. */
export const BRIGHTNESS = ['lydian', 'ionian', 'mixolydian', 'dorian', 'aeolian', 'phrygian', 'locrian'];
/** The modes of one major scale, in order of the degree they start on. */
export const MODE_ORDER = ['ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian'];

const DEGREE = { 0: '1', 1: '♭2', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♯4', 7: '5', 8: '♭6', 9: '6', 10: '♭7', 11: '7' };
/**
 * A scale on a root, spelled: → { id, name, title ('D Dorian'), rootPc, pcs, notes (names), degrees ('1 2 ♭3…'),
 * steps ('W H W…'), colour { degree, note }, scale (the SCALES entry) }.
 */
const ENHARMONIC = { 'D♭': 'C♯', 'C♯': 'D♭', 'E♭': 'D♯', 'D♯': 'E♭', 'F♯': 'G♭', 'G♭': 'F♯', 'A♭': 'G♯', 'G♯': 'A♭', 'B♭': 'A♯', 'A♯': 'B♭' };
export function scaleInfo(rootName, id) {
  const a = spellScale(rootName, id);
  const other = ENHARMONIC[rootName];
  if (!other) return a;
  const cost = (x) => x.notes.reduce((n, t) => n + (/[𝄫𝄪]/u.test(t) ? 3 : /[♭♯]/u.test(t) ? 1 : 0), 0);
  const b = spellScale(other, id);
  return cost(b) < cost(a) ? b : a;
}
function spellScale(rootName, id) {
  const sc = SCALES[id] || SCALES.ionian; const r = rootPc(rootName);
  const L = letterOf(ascii(rootName).replace('?', ''));
  const letters = sc.letters || sc.steps.map((_, i) => i);
  const notes = sc.steps.map((s, i) => onLetter(mod12(r + s), L + letters[i]));
  const degrees = sc.steps.map((s) => (id === 'lydian' && s === 6 ? '♯4' : id === 'locrian' && s === 6 ? '♭5' : id === 'blues' && s === 6 ? '♭5' : DEGREE[s]));
  const gaps = sc.steps.map((s, i) => (sc.steps[i + 1] ?? 12) - s);
  const steps = gaps.map((g) => (g === 1 ? 'H' : g === 2 ? 'W' : g === 3 ? 'W+H' : `${g}`));
  const ci = sc.steps.indexOf(sc.colour);
  const rootShown = notes[0];
  return {
    id, name: sc.name, title: `${rootShown} ${sc.name}${sc.alias ? ` (${sc.alias})` : ''}`, short: `${rootShown} ${sc.name}`,
    rootPc: r, root: rootShown, pcs: sc.steps.map((s) => mod12(r + s)), notes, degrees, steps,
    colour: ci >= 0 ? { degree: degrees[ci], note: notes[ci] } : null, scale: sc
  };
}
/** The 7-note scale whose chords go with this one (a pentatonic borrows them from major or minor). */
export const sevenOf = (id) => (SCALES[id]?.steps.length === 7 ? id : SCALES[id]?.parent || 'ionian');

/** The notes of a scale exercise: from the root nearest `around` (default C4), up `octaves`, and back down if asked. */
export function scaleRun(rootName, id, { octaves = 1, down = true, around = 60 } = {}) {
  const sc = SCALES[id] || SCALES.ionian; const r = rootPc(rootName);
  let start = around - mod12(around - r); if (around - start > 6) start += 12;
  const up = [];
  for (let o = 0; o < octaves; o++) for (const s of sc.steps) up.push(start + 12 * o + s);
  up.push(start + 12 * octaves);
  return down ? [...up, ...up.slice(0, -1).reverse()] : up;
}

// ------------------------------------------------------------------------------------------------ chords
const INTERVAL = { 0: '1', 1: '♭9', 2: '2', 3: '♭3', 4: '3', 5: '4', 6: '♭5', 7: '5', 8: '♯5', 9: '6', 10: '♭7', 11: '7', 13: '♭9', 14: '9', 15: '♯9', 17: '11', 18: '♯11', 20: '♭13', 21: '13' };
const LETTER_STEP = { 0: 0, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 4, 8: 4, 9: 5, 10: 6, 11: 6, 13: 1, 14: 1, 15: 1, 17: 3, 18: 3, 20: 5, 21: 5 };
/** Names that teach better than the symbols. */
export const QUALITY_WORDS = {
  '': 'major', m: 'minor', dim: 'diminished', aug: 'augmented', sus2: 'suspended 2nd', sus4: 'suspended 4th',
  maj7: 'major seventh', 7: 'dominant seventh', m7: 'minor seventh', m7b5: 'half-diminished', dim7: 'diminished seventh',
  mMaj7: 'minor-major seventh', 6: 'major sixth', m6: 'minor sixth', add9: 'added ninth', madd9: 'minor added ninth',
  maj9: 'major ninth', 9: 'dominant ninth', m9: 'minor ninth', m11: 'minor eleventh', 13: 'dominant thirteenth', 'maj7#11': 'major seventh ♯11', '7sus4': 'seventh, suspended 4th', '6/9': 'six-nine'
};
/**
 * A chord, ready to teach: → { symbol (ASCII, for the library), name (display), words ('F minor'), root, rootName, bass,
 * intervals, pcs, notes (spelled), formula ('1 ♭3 5'), required (pcs that must sound), optional (pcs that may be left out) }.
 */
export function chordInfo(symbol) {
  const c = readChord(ascii(symbol));
  const L = letterOf(c.rootName);
  const iv = c.intervals;
  const notes = iv.map((x) => {
    let step = LETTER_STEP[x] ?? 0;
    if (x === 8 && iv.includes(10)) step = 5; // ♭13 / ♭6 beside a 7th
    if (x === 9 && c.quality === 'dim7') step = 6; // the diminished 7th is a B𝄫, not an A
    if (x === 6 && iv.includes(7)) step = 3; // ♯11 when the 5th is there
    return onLetter(mod12(c.root + x), L + step);
  });
  const formula = iv.map((x) => (x === 9 && c.quality === 'dim7' ? '𝄫7' : x === 6 && iv.includes(7) ? '♯11' : INTERVAL[x] || String(x)));
  // the 5th may be left out of any chord of four or more notes, and the 9th / 11th of an 11th or 13th chord
  const opt = new Set();
  if (iv.length >= 4 && iv.includes(7)) opt.add(mod12(c.root + 7));
  if (iv.includes(21) || iv.includes(17)) { if (iv.includes(14)) opt.add(mod12(c.root + 14)); }
  if (iv.includes(21) && iv.includes(17)) opt.add(mod12(c.root + 17));
  const pcs = [...new Set(iv.map((x) => mod12(c.root + x)))];
  const bassName = c.bass !== undefined && c.bass !== c.root ? notes[iv.findIndex((x) => mod12(c.root + x) === c.bass)] || '' : '';
  const quality = c.quality;
  return {
    symbol: c.name, name: pretty(c.name), root: c.root, rootName: notes[0], bass: c.bass ?? c.root, quality, intervals: iv, pcs,
    notes, formula, required: pcs.filter((p) => !opt.has(p)), optional: [...opt],
    words: `${notes[0]} ${QUALITY_WORDS[quality] ?? quality}${bassName ? ` over ${bassName}` : ''}`
  };
}

/** A close voicing of a chord with its lowest note in [lo, lo+12), in root position or an inversion (1, 2, 3). */
export function closeVoicing(chord, { inversion = 0, lo = 55 } = {}) {
  const pcs = []; for (const x of chord.intervals) { const p = mod12(chord.root + x); if (!pcs.includes(p)) pcs.push(p); }
  const order = [...pcs.slice(inversion % pcs.length), ...pcs.slice(0, inversion % pcs.length)];
  let n = lo + mod12(order[0] - lo); const out = [n];
  for (const p of order.slice(1)) { n += mod12(p - n) || 12; out.push(n); }
  return out;
}

/** Roman numeral for a degree's chord in a scale: case from its third, ° / + / ø for dim, aug, half-dim. */
function numeral(degreeSemis, majorScaleSteps, quality, index) {
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const d = degreeSemis - majorScaleSteps[index]; const acc = d < 0 ? '♭'.repeat(-d) : '♯'.repeat(d);
  const minorish = /^m|dim/.test(quality) && quality !== 'maj7';
  let r = ROMAN[index]; if (minorish) r = r.toLowerCase();
  const suffix = { dim: '°', aug: '+', m7b5: 'ø7', dim7: '°7', maj7: 'maj7', 7: '7', m7: '7', mMaj7: '(maj7)', 'maj7#5': '+maj7' }[quality] ?? '';
  return `${acc}${r}${suffix}`;
}
const TRIAD_Q = { '4,7': '', '3,7': 'm', '3,6': 'dim', '4,8': 'aug' };
const SEVENTH_Q = { '4,7,11': 'maj7', '4,7,10': '7', '3,7,10': 'm7', '3,6,10': 'm7b5', '3,6,9': 'dim7', '3,7,11': 'mMaj7', '4,8,11': 'maj7#5' };
/** The chords built on each degree of a 7-note scale (stacked thirds): → [{ symbol, numeral, degree, ...chordInfo }]. */
export function diatonicChords(rootName, id, { sevenths = false } = {}) {
  const sid = sevenOf(id); const info = scaleInfo(rootName, sid); const st = SCALES[sid].steps;
  return st.map((s, i) => {
    const at = (k) => mod12(st[(i + k) % 7] - s);
    const key = sevenths ? `${at(2)},${at(4)},${at(6)}` : `${at(2)},${at(4)}`;
    const q = (sevenths ? SEVENTH_Q : TRIAD_Q)[key] ?? '';
    const c = chordInfo(`${ascii(info.notes[i])}${q}`);
    return { ...c, numeral: numeral(s, SCALES.ionian.steps, q, i), degree: i + 1 };
  });
}

// ------------------------------------------------------------------------------------------------ checking
/**
 * Is the chord under the hands the one asked for? notes: the MIDI notes held (any order).
 * opts.inversion: the bass must be the chord's own bass (its 3rd, 5th…); opts.shape: a voicing whose notes, from the
 * bottom up, must be these pitch classes (the exact keys, in any octave).
 * → { ok, missing: [pcs], extra: [pcs], bassWrong }
 */
export function matchChord(target, notes, { inversion = false, shape = null } = {}) {
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  const have = new Set(sorted.map(mod12));
  const missing = target.required.filter((p) => !have.has(p));
  const extra = [...have].filter((p) => !target.pcs.includes(p));
  const bassWrong = inversion && sorted.length > 0 && mod12(sorted[0]) !== target.bass;
  let shapeWrong = false;
  if (shape && !missing.length && !extra.length) {
    const want = [...shape].sort((a, b) => a - b).map(mod12);
    const got = sorted.map(mod12);
    shapeWrong = want.length !== got.length || want.some((p, i) => p !== got[i]);
  }
  return { ok: sorted.length > 0 && !missing.length && !extra.length && !bassWrong && !shapeWrong, missing, extra, bassWrong, shapeWrong };
}

// ------------------------------------------------------------------------------------------------ seeded choices
export function rngOf(seed) {
  // mix the seed first: xorshift from a small seed starts out nearly the same for neighbouring seeds
  let s = Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) >>> 0 || 1;
  s ^= s >>> 15; s = Math.imul(s, 0x85ebca6b) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (arr, rand) => arr[Math.floor(rand() * arr.length)];

// ------------------------------------------------------------------------------------------------ one key at a time
const NAME_PC = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
/** What a set of 3 or 4 notes is, read as a triad or a seventh chord (an inversion gets a slash): → symbol | null. */
export function readShape(notes, { sevenths = false, sus = false, spell = NAME_PC } = {}) {
  const pcs = [...new Set(notes.map(mod12))];
  if (pcs.length !== notes.length) return null;
  const table = sevenths ? SEVENTH_Q : { ...TRIAD_Q, ...(sus ? { '2,7': 'sus2', '5,7': 'sus4' } : {}) };
  const bass = mod12(Math.min(...notes));
  let best = null;
  for (const r of pcs) {
    const key = pcs.filter((p) => p !== r).map((p) => mod12(p - r)).sort((a, b) => a - b).join(',');
    const q = table[key]; if (q === undefined) continue;
    const score = (r === bass ? 2 : 0) + (/sus/.test(q) ? -1 : 0);
    if (!best || score > best.score) best = { r, q, score };
  }
  if (!best) return null;
  return `${spell[best.r]}${best.q}${best.r === bass ? '' : `/${spell[bass]}`}`;
}

/**
 * A chain of chords where each step moves ONE key by a half or a whole step, staying in the scale (or, `chromatic`,
 * anywhere). Starts on the scale's home chord, close voiced around `lo`; never goes straight back, prefers chords not
 * heard yet, and when it can it ends at home. → [{ symbol, notes, moves: [{ from, to }] }]
 */
export function oneKeyChain(rootName, id, { length = 8, sevenths = false, chromatic = false, rand = Math.random, lo = 55 } = {}) {
  const sid = sevenOf(id); const pcs = new Set(scaleInfo(rootName, sid).pcs);
  const home = diatonicChords(rootName, sid, { sevenths })[0];
  const spell = spellingFor(rootName, sid);
  let notes = closeVoicing(home, { lo });
  const out = [{ symbol: readShape(notes, { sevenths, spell }) || home.symbol, notes, moves: [] }];
  const seen = new Map([[key(notes), 1]]);
  const homeKey = new Set(notes.map(mod12));
  for (let step = 1; step < length; step++) {
    const cands = [];
    notes.forEach((n, i) => {
      for (const d of [-2, -1, 1, 2]) {
        const m = n + d;
        if (!chromatic && !pcs.has(mod12(m))) continue;
        if (notes.includes(m) || m < 43 || m > 84) continue;
        const next = notes.map((x, j) => (j === i ? m : x)).sort((a, b) => a - b);
        const symbol = readShape(next, { sevenths, spell, sus: !sevenths });
        if (!symbol) continue;
        const k = key(next);
        if (out.length > 1 && k === key(out[out.length - 2].notes)) continue; // never straight back
        const last = step === length - 1;
        const atHome = [...new Set(next.map(mod12))].every((p) => homeKey.has(p));
        let w = 1 / (1 + 2 * (seen.get(k) || 0)) * (/sus|aug/.test(symbol) ? 0.2 : 1) * (Math.abs(d) === 1 ? 1.2 : 1);
        if (last && atHome) w *= 40; // end at home when one key can take us there
        if (!last && atHome) w *= 0.4;
        cands.push({ next, symbol, w, move: { from: n, to: m } });
      }
    });
    if (!cands.length) break;
    let r = rand() * cands.reduce((a, c) => a + c.w, 0); let c = cands[0];
    for (const x of cands) { r -= x.w; if (r <= 0) { c = x; break; } }
    notes = c.next; seen.set(key(notes), (seen.get(key(notes)) || 0) + 1);
    out.push({ symbol: c.symbol, notes, moves: [c.move] });
  }
  return out;
  function key(ns) { return [...ns].sort((a, b) => a - b).join(','); }
}
/** Note names for a key: flats in flat keys, sharps in sharp keys. */
export function spellingFor(rootName, id) {
  const info = scaleInfo(rootName, sevenOf(id));
  const names = [...NAME_PC];
  info.notes.forEach((n, i) => { names[info.pcs[i]] = ascii(n).replace('x', '##'); });
  return names.map((n) => (/bb|##|\?/.test(n) ? NAME_PC[NAME_PC.indexOf(n)] || n : n)).map((n, i) => (/bb|##|\?/.test(n) ? NAME_PC[i] : n));
}

/**
 * A list of chords voiced so that every hand moves least from chord to chord (the same voice leading as the live
 * paths): voice(fromNotes, chord) is the engine's voiceFrom. → [{ symbol, notes, moves }]
 */
export function voiceChain(symbols, voice, { lo = 55 } = {}) {
  const out = [];
  for (const s of symbols) {
    const c = readChord(ascii(s));
    if (!out.length) { out.push({ symbol: c.name, notes: closeVoicing(c, { lo }), moves: [] }); continue; }
    const v = voice(out[out.length - 1].notes, c);
    out.push({ symbol: c.name, notes: v.notes, moves: v.moves });
  }
  return out;
}

/** Line clichés: one voice walks down (or up) by half steps over a held chord. In a key's tonic, major or minor. */
export function lineCliche(rootName, id) {
  const minor = SCALES[sevenOf(id)].steps[2] === 3; const r = ascii(scaleInfo(rootName, sevenOf(id)).root);
  return minor ? [`${r}m`, `${r}mMaj7`, `${r}m7`, `${r}m6`, `${r}m7`, `${r}mMaj7`, `${r}m`] : [r, `${r}aug`, `${r}6`, `${r}7`, `${r}6`, `${r}aug`, r];
}
// outside the key, the spellings a player would write: G♯m and C♯m rather than A♭m and D♭m, D♭ rather than C♯
const NEO_MINOR = { 1: 'C#', 8: 'G#', 3: 'Eb', 6: 'F#', 10: 'Bb' };
const NEO_MAJOR = { 1: 'Db', 6: 'F#', 8: 'Ab', 3: 'Eb', 10: 'Bb' };
/** A walk of neo-Riemannian moves (P, L, R: each keeps two notes and moves one) from the key's tonic triad. */
export function neoWalk(rootName, id, { length = 8, rand = Math.random } = {}) {
  const minor = SCALES[sevenOf(id)].steps[2] === 3; const r = ascii(scaleInfo(rootName, sevenOf(id)).root);
  const spell = spellingFor(rootName, id); const info = scaleInfo(rootName, sevenOf(id));
  let c = `${r}${minor ? 'm' : ''}`; const out = [{ symbol: c, move: '' }]; let last = '';
  for (let i = 1; i < length; i++) {
    const m = pick(['P', 'L', 'R'].filter((x) => x !== last), rand); last = m;
    const n = neoRiemannian(c, m); c = `${n.quality === 'm' && NEO_MINOR[n.root] ? NEO_MINOR[n.root] : n.quality !== 'm' && NEO_MAJOR[n.root] && !info.pcs.includes(n.root) ? NEO_MAJOR[n.root] : spell[n.root]}${n.quality}`; out.push({ symbol: c, move: m });
  }
  return out;
}

/** The library's progressions that suit a mode (Ionian → major ones, Dorian → Dorian ones…), in that key. */
export function libraryFor(rootName, id) {
  const lib = SCALES[sevenOf(id)].library || 'minor';
  const key = ascii(scaleInfo(rootName, sevenOf(id)).root);
  return findProgressions({ limit: 200, scale: lib }).map((p) => ({ ...progressionInKey(p, key), numerals: p.numerals }));
}
/** Numerals → chords in a key and mode (I – IV – V – I, ii – V – I …). */
export function numeralsIn(numerals, rootName, id) {
  const lib = SCALES[sevenOf(id)].library || 'minor';
  return numerals.map((n) => romanToChord(n, ascii(scaleInfo(rootName, sevenOf(id)).root), lib === 'major' || lib === 'minor' ? lib : lib));
}

// ------------------------------------------------------------------------------------------------ the lessons
/**
 * The path, from the very first scale. kind: 'scale' (play a run), 'chord' (play the chord asked for), 'diatonic' (the
 * chords of the key, degree by degree), 'progression' (a chain: one key moves, a line cliché, P/L/R, the library).
 * `key: true` = the lesson uses the key and mode chosen at the top.
 */
export const LESSONS = [
  { id: 's1', part: 'Scales', title: 'The C major scale', kind: 'scale', items: [['C', 'ionian']], blurb: 'Every white key from C to C and back. Count the steps: whole, whole, half, whole, whole, whole, half — that pattern is "major" on any key.' },
  { id: 's2', part: 'Scales', title: 'Major scales: G, F, D, B♭', kind: 'scale', items: [['G', 'ionian'], ['F', 'ionian'], ['D', 'ionian'], ['B♭', 'ionian']], blurb: 'The same W W H W W W H pattern from other notes. G needs one sharp (F♯), F one flat (B♭), D two sharps, B♭ two flats.' },
  { id: 's3', part: 'Scales', title: 'Natural minor: A, E, D', kind: 'scale', items: [['A', 'aeolian'], ['E', 'aeolian'], ['D', 'aeolian']], blurb: 'Minor = W H W W H W W. A minor uses the same white keys as C major, starting on A: they are relatives.' },
  { id: 's4', part: 'Scales', title: 'Harmonic & melodic minor', kind: 'scale', items: [['A', 'harmonicMinor'], ['A', 'melodicMinor']], blurb: 'Raise the 7th of natural minor and you get harmonic minor (that G♯ leans hard into A). Raise the 6th too and it is melodic minor.' },
  { id: 's5', part: 'Modes', title: 'The modes of C major', kind: 'scale', items: MODE_ORDER.map((m, i) => [['C', 'D', 'E', 'F', 'G', 'A', 'B'][i], m]), blurb: 'Only white keys, a different home note each time: D to D is Dorian, E to E Phrygian, F to F Lydian, G to G Mixolydian, A to A Aeolian, B to B Locrian.' },
  { id: 's6', part: 'Modes', title: 'All seven modes from one note', kind: 'scale', key: true, items: 'brightness', blurb: 'The seven modes on the key chosen above, from the brightest (Lydian) to the darkest (Locrian). Each lowers one note of the one before: listen to the colour change.' },
  { id: 's7', part: 'Modes', title: 'Pentatonics & blues', kind: 'scale', items: [['C', 'majorPentatonic'], ['A', 'minorPentatonic'], ['A', 'blues']], blurb: 'Five notes, no half steps: nothing can sound wrong. Add the ♭5 to minor pentatonic and you have the blues scale.' },
  { id: 's8', part: 'Modes', title: 'Your key & mode', kind: 'scale', key: true, items: 'key', blurb: 'The scale chosen at the top, up and down. Change the key or the mode and play it again.' },
  { id: 'c1', part: 'Chords', title: 'Major triads', kind: 'chord', roots: ['C', 'F', 'G', 'D', 'A', 'E'], types: [''], count: 8, blurb: 'A major triad is the root, the major 3rd (4 half steps up) and the 5th (3 more). Play the three notes together.' },
  { id: 'c2', part: 'Chords', title: 'Minor triads', kind: 'chord', roots: ['A', 'D', 'E', 'C', 'G', 'F'], types: ['m'], count: 8, blurb: 'Lower the 3rd of a major triad by a half step: minor. Root, ♭3 (3 half steps), 5th.' },
  { id: 'c3', part: 'Chords', title: 'Major or minor, all 12 roots', kind: 'chord', roots: ROOTS, types: ['', 'm'], count: 12, blurb: 'Now on black keys too. Think of the shape: 4 + 3 half steps is major, 3 + 4 is minor.' },
  { id: 'c4', part: 'Chords', title: 'The chords of your key', kind: 'diatonic', key: true, sevenths: false, blurb: 'Stack every other note of the scale on each degree: these are the seven chords that belong to the key and mode chosen at the top.' },
  { id: 'c5', part: 'Chords', title: 'Diminished & augmented', kind: 'chord', roots: ['B', 'C', 'F♯', 'G', 'E', 'A♭'], types: ['dim', 'aug'], count: 8, blurb: 'Diminished: two minor 3rds (3 + 3) — tense. Augmented: two major 3rds (4 + 4) — floating, unresolved.' },
  { id: 'c6', part: 'Chords', title: 'Suspended chords', kind: 'chord', roots: ['C', 'D', 'G', 'A', 'E', 'F'], types: ['sus2', 'sus4'], count: 8, blurb: 'Replace the 3rd with the 2nd (sus2) or the 4th (sus4): neither major nor minor, open and waiting.' },
  { id: 'c7', part: 'Chords', title: 'Inversions', kind: 'chord', roots: ['C', 'F', 'G', 'A', 'D', 'E'], types: ['', 'm'], inversions: true, count: 10, blurb: 'The same three notes with a different one at the bottom: 1st inversion has the 3rd in the bass, 2nd inversion the 5th. The lowest key you play must be the one asked for.' },
  { id: 'c8', part: 'Chords', title: 'Seventh chords', kind: 'chord', roots: ['C', 'D', 'F', 'G', 'A', 'B♭'], types: ['maj7', '7', 'm7', 'm7b5', 'dim7'], count: 10, blurb: 'Add a 7th on top of a triad. maj7 = dreamy, 7 = bluesy and pulling home, m7 = mellow, m7♭5 = sad tension, dim7 = maximum tension.' },
  { id: 'c9', part: 'Chords', title: 'Seventh chords of your key', kind: 'diatonic', key: true, sevenths: true, blurb: 'The seven chords of the key with their 7ths. In major: Imaj7 ii7 iii7 IVmaj7 V7 vi7 viiø7.' },
  { id: 'c10', part: 'Chords', title: 'Sixths & added ninths', kind: 'chord', roots: ['C', 'F', 'G', 'D', 'A', 'E♭'], types: ['6', 'm6', 'add9', 'madd9'], count: 8, blurb: 'Colours on a triad without a 7th: the 6th (sweet, vintage) or the 9th (= the 2nd, open and modern).' },
  { id: 'c11', part: 'Chords', title: 'Ninth chords', kind: 'chord', roots: ['C', 'F', 'G', 'D', 'B♭', 'E♭'], types: ['maj9', '9', 'm9'], count: 8, blurb: 'A seventh chord plus the 9th. The 5th may be left out: the chord still reads.' },
  { id: 'c12', part: 'Chords', title: '11ths, 13ths & ♯11', kind: 'chord', roots: ['C', 'D', 'F', 'G', 'A', 'E♭'], types: ['m11', '13', 'maj7#11'], count: 8, blurb: 'Big jazz chords. Leave the 5th out, and the 9th or 11th of a 13 chord: the 3rd, the 7th and the colour note are what matter.' },
  { id: 'p1', part: 'Progressions', title: 'I – IV – V – I', kind: 'progression', key: true, source: 'numerals', numerals: ['I', 'IV', 'V', 'I'], minorNumerals: ['i', 'iv', 'V', 'i'], blurb: 'The first progression everyone learns. Follow the ghost keys: from one chord to the next, only the keys with an arrow move.' },
  { id: 'p2', part: 'Progressions', title: 'Move one key: triads', kind: 'progression', key: true, source: 'oneKey', sevenths: false, blurb: 'Every new chord is one key away: hold two notes, move the third by a half or a whole step, inside the mode chosen above. A new chain each time.' },
  { id: 'p3', part: 'Progressions', title: 'Move one key: sevenths', kind: 'progression', key: true, source: 'oneKey', sevenths: true, blurb: 'Four-note chords, one key moving each time (Cmaj7 → Am7 is just B → A). The richest way to connect chords.' },
  { id: 'p4', part: 'Progressions', title: 'Line cliché', kind: 'progression', key: true, source: 'cliche', blurb: 'One voice walks by half steps over a held chord: Am – Am(maj7) – Am7 – Am6 (Bond themes, "Stairway"), or C – C+ – C6 – C7.' },
  { id: 'p5', part: 'Progressions', title: 'P, L, R: film-score moves', kind: 'progression', key: true, source: 'neo', blurb: 'Neo-Riemannian moves keep two notes and move one: P swaps major/minor, L moves the root down a half step, R moves the 5th up a whole step. Film composers love them.' },
  { id: 'p6', part: 'Progressions', title: 'ii – V – I', kind: 'progression', key: true, source: 'numerals', numerals: ['ii7', 'V7', 'Imaj7', 'Imaj7'], minorNumerals: ['iiø7', 'V7', 'i7', 'i7'], blurb: 'The cadence of jazz. Voiced smoothly, the 7th of each chord falls a half step into the 3rd of the next.' },
  { id: 'p7', part: 'Progressions', title: 'Famous progressions', kind: 'progression', key: true, source: 'library', blurb: 'The progression library, filtered to the mode chosen at the top, voiced so your hand moves least. Choose one from the list.' }
];

/**
 * The exercise items for a lesson: scales → [{ type: 'scale', root, id, info, notes }];
 * chords → [{ type: 'chord', chord, inversion }]; diatonic → the chords of the key in order;
 * progressions → [{ type: 'step', chord, notes, moves, label }].
 */
export function buildLesson(lesson, { root = 'C', mode = 'ionian', rand = Math.random, voice = null, progIndex = 0, octaves = 1 } = {}) {
  if (lesson.kind === 'scale') {
    const items = lesson.items === 'key' ? [[root, mode]] : lesson.items === 'brightness' ? BRIGHTNESS.map((m) => [root, m]) : lesson.items;
    return items.map(([r, id]) => ({ type: 'scale', root: r, id, info: scaleInfo(r, id), notes: scaleRun(r, id, { octaves }) }));
  }
  if (lesson.kind === 'chord') {
    const out = []; let last = '';
    while (out.length < lesson.count) {
      const r = pick(lesson.roots, rand); const q = pick(lesson.types, rand);
      if (`${r}${q}` === last) continue; last = `${r}${q}`;
      const base = chordInfo(`${ascii(r)}${q}`);
      if (lesson.inversions) {
        const inv = Math.floor(rand() * 3);
        const bassPc = mod12(base.root + base.intervals[inv]);
        const chord = inv ? { ...base, bass: bassPc, name: `${base.name}/${base.notes[inv]}`, words: `${base.words}, ${inv === 1 ? '1st inversion (3rd in the bass)' : '2nd inversion (5th in the bass)'}` } : { ...base, words: `${base.words}, root position` };
        out.push({ type: 'chord', chord, inversion: true, notes: closeVoicing(base, { inversion: inv, lo: 52 }) });
      } else out.push({ type: 'chord', chord: base, inversion: false, notes: closeVoicing(base, { lo: 52 }) });
    }
    return out;
  }
  if (lesson.kind === 'diatonic') {
    const chords = diatonicChords(root, mode, { sevenths: lesson.sevenths });
    return [...chords, chords[0]].map((c) => ({ type: 'chord', chord: c, inversion: false, numeral: c.numeral, notes: closeVoicing(c, { lo: 52 }) }));
  }
  // progressions
  const minor = SCALES[sevenOf(mode)].steps[2] === 3;
  let steps;
  if (lesson.source === 'oneKey') {
    steps = oneKeyChain(root, mode, { sevenths: lesson.sevenths, rand, length: 8 });
  } else {
    let symbols; let labels = [];
    if (lesson.source === 'numerals') { labels = minor ? lesson.minorNumerals : lesson.numerals; symbols = numeralsIn(labels, root, mode); }
    else if (lesson.source === 'cliche') symbols = lineCliche(root, mode);
    else if (lesson.source === 'neo') { const w = neoWalk(root, mode, { rand }); symbols = w.map((x) => x.symbol); labels = w.map((x) => x.move); }
    else { const lib = libraryFor(root, mode); const p = lib[progIndex % Math.max(1, lib.length)] || lib[0]; symbols = p ? [...p.chords, p.chords[0]] : ['C']; labels = p ? [...p.numerals, p.numerals[0]] : []; }
    steps = voiceChain(symbols, voice || ((from, c) => ({ notes: closeVoicing(c), moves: [] })));
    steps.forEach((s, i) => { s.label = labels[i] || ''; });
  }
  const dia = diatonicChords(root, mode, { sevenths: true });
  return steps.map((s) => {
    const chord = chordInfo(s.symbol.replace(/\/.*/, ''));
    const deg = dia.findIndex((d) => d.root === chord.root);
    return { type: 'step', chord: { ...chord, name: pretty(s.symbol), bass: mod12(Math.min(...s.notes)) }, notes: s.notes, moves: s.moves, label: s.label || (deg >= 0 ? dia[deg].numeral.replace(/maj7|7|ø7|°7|\(maj7\)|\+maj7/, '') : '') };
  });
}
