// Where the playing comes from: the last three chords (two before and the one now) read together, so the next chord is
// chosen for the phrase, not only for the chord under the hands. Each finding names chords it points to, with a weight
// and the reason in words; engine.js adds them to the harmony engine's own ranking.
import { keyContext, readChord, analyzeChord } from '../../../packages/core/src/harmony.js';
import { romanToChord } from '../../../packages/core/src/music.js';
import { PROGRESSIONS } from '../../../packages/core/src/progressions.js';

const mod12 = (n) => ((n % 12) + 12) % 12;
/** What kind of triad a chord is built on (extensions do not change where a phrase is going). */
export const family = (c) => {
  const iv = c.intervals || [];
  if (iv.includes(3) && iv.includes(6) && !iv.includes(7)) return 'dim';
  if (iv.includes(4) && iv.includes(8) && !iv.includes(7)) return 'aug';
  if (iv.includes(3) && !iv.includes(4)) return 'min';
  if (iv.includes(4)) return 'maj';
  return 'sus';
};
const same = (a, b) => a.root === b.root && family(a) === family(b);
/** The kind of seventh a chord has: none, major (maj7), minor (7, m7, ø7) or diminished (°7). */
export const seventh = (c) => { const iv = c.intervals || []; return iv.includes(11) ? 'M7' : iv.includes(10) ? 'm7' : iv.includes(9) && family(c) === 'dim' ? 'd7' : ''; };
const dominant = (c) => (c.intervals || []).includes(4) && (c.intervals || []).includes(10);
const FUNC = { tonic: 'T', subdominant: 'S', dominant: 'D', 'secondary dominant': 'D→', chromatic: '·' };
const NOTE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

// the library, in every key it is asked for, read once per key
const libraryCache = new Map();
function library(key, scale) {
  const id = `${key} ${scale}`;
  if (libraryCache.has(id)) return libraryCache.get(id);
  const list = [];
  for (const p of PROGRESSIONS) {
    if ((p.scale === 'minor') !== (scale === 'minor')) continue;
    try { list.push({ name: p.name, numerals: p.numerals, chords: p.numerals.map((n) => readChord(romanToChord(n, key, scale))) }); } catch { /* a numeral the key cannot read */ }
  }
  libraryCache.set(id, list);
  return list;
}

/**
 * Read a window of chords (oldest first, the current one last) in a key.
 * → { window: [{ name, numeral, fn }], motion: [words], phrase: name of a known progression or null,
 *     points: [{ chord (symbol), weight 0–1, reason, tag }] }
 */
export function readContext(names, keyName) {
  const [key, scale] = keyName.split(' ');
  const ctx = keyContext(key, scale);
  const chords = [];
  for (const n of names.slice(-3)) { try { chords.push(readChord(n, ctx)); } catch { /* a dyad or a single note */ } }
  const out = { window: [], motion: [], phrase: null, points: [] };
  if (!chords.length) return out;
  const info = chords.map((c) => { try { return analyzeChord(c, key, scale); } catch { return {}; } });
  out.window = chords.map((c, i) => ({ name: c.name, numeral: info[i].numeral || '', fn: FUNC[info[i].function] || '·' }));
  const cur = chords[chords.length - 1];
  const prev = chords[chords.length - 2];
  const first = chords.length === 3 ? chords[0] : null;
  const point = (symbol, weight, reason, tag) => out.points.push({ chord: symbol, weight, reason, tag });
  const diatonicOn = (pc, sevenths) => {
    const d = ctx.degrees.indexOf(mod12(pc - ctx.tonic));
    if (d < 0) return null;
    const third = mod12(ctx.degrees[(d + 2) % 7] - ctx.degrees[d]); const fifth = mod12(ctx.degrees[(d + 4) % 7] - ctx.degrees[d]); const seventh = mod12(ctx.degrees[(d + 6) % 7] - ctx.degrees[d]);
    let q = third === 4 ? (fifth === 8 ? 'aug' : '') : fifth === 6 ? 'dim' : 'm';
    if (sevenths) q = q === '' ? (seventh === 11 ? 'maj7' : '7') : q === 'm' ? 'm7' : q === 'dim' ? (seventh === 10 ? 'm7b5' : 'dim7') : q;
    return `${NOTE[mod12(pc)]}${q}`;
  };
  const sev = chords.some((c) => /7|9|11|13/.test(c.quality));

  // 1. a known progression: the last three (or two) chords match it somewhere, its next chord follows
  for (const p of library(key, scale)) {
    const L = p.chords.length;
    for (const k of [3, 2]) {
      if (chords.length < k || L < k + 1) continue;
      const tail = chords.slice(-k);
      for (let i = 0; i < L; i++) {
        if (!tail.every((c, j) => same(c, p.chords[(i + j) % L]))) continue;
        const next = p.chords[(i + k) % L];
        if (same(next, cur)) continue;
        point(next.name, k === 3 ? 0.55 : 0.28, k === 3 ? `continues ${p.name}` : `as in ${p.name}`, 'phrase');
        if (k === 3 && !out.phrase) out.phrase = p.name;
      }
      if (out.phrase) break;
    }
  }
  // 2. cadences: a dominant wants home, more so after a predominant
  const fnCur = info[info.length - 1].function; const fnPrev = prev ? info[info.length - 2].function : null;
  if (fnCur === 'dominant') {
    const home = ctx.minor ? `${NOTE[ctx.tonic]}m${sev ? '7' : ''}` : `${NOTE[ctx.tonic]}${sev ? 'maj7' : ''}`;
    const strong = fnPrev === 'subdominant';
    point(home, strong ? 0.6 : 0.35, strong ? `${out.window[out.window.length - 2].numeral}–${out.window[out.window.length - 1].numeral} wants to resolve home` : 'the dominant resolves home', 'cadence');
    const deceptive = diatonicOn(ctx.tonic + ctx.degrees[5], sev);
    if (deceptive) point(deceptive, strong ? 0.32 : 0.2, 'deceptive cadence: the surprise instead of home', 'cadence');
  } else if (dominant(cur) && fnCur === 'secondary dominant') {
    const target = diatonicOn(cur.root + 5, sev) || `${NOTE[mod12(cur.root + 5)]}${sev ? 'm7' : 'm'}`;
    point(target, 0.5, `${out.window[out.window.length - 1].numeral} points at ${target}`, 'cadence');
  } else if (dominant(cur)) {
    point(`${NOTE[mod12(cur.root + 5)]}${sev ? 'maj7' : ''}`, 0.3, 'a dominant seventh falls a fifth', 'cadence');
  }
  // just resolved home: a new phrase starts somewhere else
  if (fnCur === 'tonic' && fnPrev === 'dominant') {
    for (const d of [3, 5, 1]) { const c = diatonicOn(ctx.tonic + ctx.degrees[d], sev); if (c) point(c, 0.16, 'after the cadence, a new phrase', 'phrase'); }
  }
  // 3. motion of the roots: falling fifths keep falling
  const rootMoves = chords.slice(1).map((c, i) => mod12(c.root - chords[i].root));
  if (rootMoves.length >= 2 && rootMoves.every((m) => m === 5)) {
    out.motion.push('roots falling in fifths');
    const n = diatonicOn(cur.root + 5, sev) || `${NOTE[mod12(cur.root + 5)]}${sev ? '7' : ''}`;
    point(n, 0.45, 'keeps the circle of fifths turning', 'motion');
  } else if (rootMoves.length >= 1 && rootMoves[rootMoves.length - 1] === 5) out.motion.push('root fell a fifth');
  // 4. the bass line: two steps the same way keep walking
  const bass = chords.map((c) => (c.bass ?? c.root));
  const steps = bass.slice(1).map((b, i) => { const d = mod12(b - bass[i]); return d > 6 ? d - 12 : d; });
  if (steps.length >= 2 && steps.every((s) => s !== 0 && Math.abs(s) <= 2 && Math.sign(s) === Math.sign(steps[0]))) {
    const dir = Math.sign(steps[0]);
    out.motion.push(dir < 0 ? 'bass walking down' : 'bass walking up');
    // the next scale step in that direction, as the root of a chord or as the bass under the current harmony
    const scalePcs = ctx.degrees.map((d) => mod12(ctx.tonic + d));
    let nb = bass[bass.length - 1];
    for (let k = 1; k <= 2; k++) { const c = mod12(nb + dir * k); if (scalePcs.includes(c)) { nb = c; break; } }
    const onIt = diatonicOn(nb, sev); if (onIt) point(onIt, 0.35, `the bass keeps walking ${dir < 0 ? 'down' : 'up'} to ${NOTE[nb]}`, 'motion');
    // or a chord of the key with that step as its third in the bass (C → C/B → Am7/G … style lines)
    for (let d = 0; d < 7; d++) {
      const r = scalePcs[d];
      if (scalePcs[(d + 2) % 7] !== nb) continue;
      const c = diatonicOn(r, false);
      if (c) point(`${c}/${NOTE[nb]}`, 0.22, `walking bass: ${c} over ${NOTE[nb]}`, 'motion');
    }
  }
  // 5. a loop: A B A → B again
  if (first && same(first, cur) && !same(prev, cur)) {
    out.motion.push('looping between two chords');
    point(prev.name, 0.3, `back to ${prev.name}: the loop`, 'loop');
  }
  // the chord just left is less likely next, unless the phrase loops
  if (prev && !(first && same(first, cur))) point(prev.name, -0.15, '', 'avoid');
  if (out.window.length >= 2) out.motion.unshift(out.window.map((w) => w.fn).join(' → '));
  return out;
}
