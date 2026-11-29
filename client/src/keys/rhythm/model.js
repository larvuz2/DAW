// Rhythm, as numbers: note values, time signatures, bars of them, and the exercises' material (random bars for a
// level, wrong answers that look like the right one, checking a written answer). Ticks: 24 per quarter note, so
// sixteenths (6) and eighth-note triplets (8) are whole numbers. No DOM, no audio: ui.js draws and plays.
export const PPQ = 24;

/** The note values, with their names in Spanish and English. */
export const VALUES = {
  w: { ticks: 96, es: 'Redonda', en: 'Whole note', rest: { es: 'Silencio de redonda', en: 'Whole rest' } },
  h: { ticks: 48, es: 'Blanca', en: 'Half note', rest: { es: 'Silencio de blanca', en: 'Half rest' } },
  q: { ticks: 24, es: 'Negra', en: 'Quarter note', rest: { es: 'Silencio de negra', en: 'Quarter rest' } },
  e: { ticks: 12, es: 'Corchea', en: 'Eighth note', rest: { es: 'Silencio de corchea', en: 'Eighth rest' } },
  s: { ticks: 6, es: 'Semicorchea', en: 'Sixteenth note', rest: { es: 'Silencio de semicorchea', en: 'Sixteenth rest' } }
};

/**
 * Time signatures. beat: what is counted (ticks); groups: how a bar is split into beats (beams stay inside one).
 * 2/2 counts halves; 6/8, 9/8, 12/8 count dotted quarters (three eighths); 5/8 and 7/8 count uneven groups.
 */
export const METERS = {
  '4/4': { num: 4, den: 4, groups: [24, 24, 24, 24], label: '4/4 · common time' },
  '3/4': { num: 3, den: 4, groups: [24, 24, 24], label: '3/4 · waltz' },
  '2/4': { num: 2, den: 4, groups: [24, 24], label: '2/4 · march' },
  '5/4': { num: 5, den: 4, groups: [24, 24, 24, 24, 24], label: '5/4' },
  '2/2': { num: 2, den: 2, groups: [48, 48], beamGroup: 24, label: '2/2 · cut time' },
  '6/8': { num: 6, den: 8, groups: [36, 36], compound: true, label: '6/8 · two beats of three' },
  '9/8': { num: 9, den: 8, groups: [36, 36, 36], compound: true, label: '9/8' },
  '12/8': { num: 12, den: 8, groups: [36, 36, 36, 36], compound: true, label: '12/8 · four beats of three' },
  '5/8': { num: 5, den: 8, groups: [24, 36], compound: true, label: '5/8 · 2 + 3' },
  '7/8': { num: 7, den: 8, groups: [24, 24, 36], compound: true, label: '7/8 · 2 + 2 + 3' }
};
export const barTicks = (m) => m.groups.reduce((a, b) => a + b, 0);

// ---------------------------------------------------------------------------------------------------- elements
// an element: { base: 'w'|'h'|'q'|'e'|'s', dots: 0|1, rest, tuplet: null | { n: 3, id } , ticks }
let tupletIds = 0;
export const N = (base, dots = 0) => ({ base, dots, rest: false, tuplet: null, ticks: VALUES[base].ticks * (dots ? 1.5 : 1) });
export const R = (base, dots = 0) => ({ ...N(base, dots), rest: true });
/** Three eighth-note triplets in the time of one quarter (tresillo). */
export const TRIP = () => { const id = ++tupletIds; return [0, 1, 2].map(() => ({ base: 'e', dots: 0, rest: false, tuplet: { n: 3, id }, ticks: 8 })); };
export const sig = (els) => els.map((e) => `${e.rest ? 'r' : ''}${e.base}${e.dots ? '.' : ''}${e.tuplet ? '3' : ''}`).join(' ');
export const total = (els) => els.reduce((a, e) => a + e.ticks, 0);
/** Where each element starts, in ticks from the bar line. */
export const onsets = (els) => { let t = 0; return els.map((e) => { const s = t; t += e.ticks; return s; }); };

/** The name of an element, in Spanish and English. */
export function nameOf(e) {
  if (e.tuplet) return { es: 'Tresillo de corcheas', en: 'Eighth-note triplet' };
  const v = VALUES[e.base];
  const dot = e.dots ? { es: ' con puntillo', en: 'Dotted ' } : { es: '', en: '' };
  if (e.rest) return { es: `${v.rest.es}${dot.es}`, en: `${dot.en}${v.rest.en.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()) };
  return { es: `${v.es}${dot.es}`, en: `${dot.en}${v.en.toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()) };
}

// ---------------------------------------------------------------------------------------------------- cells
// what fills one beat (or two, or a whole bar) at each level; each level has everything below it too
const SIMPLE = { // a quarter-note beat (24)
  1: [() => [N('q')]],
  2: [() => [N('e'), N('e')], () => [R('q')]],
  3: [() => [N('s'), N('s'), N('s'), N('s')], () => [N('e'), N('s'), N('s')], () => [N('s'), N('s'), N('e')], () => [R('e'), N('e')], () => [N('e', 1), N('s')]],
  4: [() => TRIP(), () => [N('s'), N('e'), N('s')], () => [R('s'), N('s'), N('e')], () => [N('e'), R('e')]]
};
const SIMPLE_LONG = { // two or more quarter beats
  1: [[48, () => [N('h')]], [96, () => [N('w')]], [72, () => [N('h', 1)]]],
  2: [[48, () => [R('h')]]],
  3: [[48, () => [N('q', 1), N('e')]]],
  4: [[48, () => [N('e'), N('q'), N('e')]]]
};
const COMPOUND = { // a dotted-quarter beat (36)
  1: [() => [N('q', 1)]],
  2: [() => [N('q'), N('e')], () => [N('e'), N('e'), N('e')]],
  3: [() => [N('e'), N('q')], () => [R('q', 1)], () => [N('s'), N('s'), N('e'), N('e')], () => [N('e'), N('e'), R('e')]],
  4: [() => [N('e', 1), N('s'), N('e')], () => [N('s'), N('s'), N('s'), N('s'), N('s'), N('s')], () => [R('e'), N('e'), N('e')]]
};
const COMPOUND_LONG = { 1: [[72, () => [N('h', 1)]]], 2: [], 3: [], 4: [] };
const PAIR = { // an uneven group of two eighths (24) in 5/8 and 7/8
  1: [() => [N('q')]],
  2: [() => [N('e'), N('e')]],
  3: [() => [R('e'), N('e')], () => [N('s'), N('s'), N('e')]],
  4: [() => [N('e'), R('e')], () => [N('s'), N('s'), N('s'), N('s')]]
};
const upTo = (table, level) => Object.entries(table).filter(([l]) => Number(l) <= level).flatMap(([, list]) => list);

/** The cells that can fill a group of `len` ticks in a meter at a level (functions that make fresh elements). */
export function cellsFor(meter, len, level) {
  if (len === 36) return upTo(COMPOUND, level);
  if (meter.compound && len === 24) return upTo(PAIR, level);
  if (len === 48) return [...upTo(SIMPLE_LONG, level).filter(([l]) => l === 48).map(([, f]) => f)];
  return upTo(SIMPLE, level);
}

/** A seeded random source (the same seed gives the same bar). */
export function rngOf(seed) {
  let x = (seed >>> 0) || 0x9e3779b9;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
const pick = (rand, list) => list[Math.floor(rand() * list.length)];

/**
 * A random bar for a meter and a level. Long values (half, dotted half, whole) start where a player expects them
 * (a half note on beat 1 or 3 in 4/4), the newest values of the level turn up often, and a bar is never mostly rests.
 */
export function generateBar(meterId, level, rand) {
  const m = METERS[meterId];
  for (let attempt = 0; attempt < 40; attempt++) {
    const out = [];
    let pos = 0;
    const groups = m.groups.flatMap((g) => (m.num === 2 && m.den === 2 ? [24, 24] : [g])); // 2/2: fill by quarters
    let gi = 0;
    while (gi < groups.length) {
      const len = groups[gi];
      // a longer value across several beats, if it fits and starts on a strong beat
      const longs = (meterId === '2/2' || !m.compound ? upTo(SIMPLE_LONG, level) : upTo(COMPOUND_LONG, level)).filter(([l]) => {
        let span = 0; let k = gi; while (k < groups.length && span < l) span += groups[k++];
        const strong = pos === 0 || (barTicks(m) >= 96 && pos === barTicks(m) / 2) || (l === 48 && !m.compound && pos % 48 === 0);
        return span === l && strong && (l !== 96 || barTicks(m) === 96);
      });
      if (longs.length && rand() < (level === 1 ? 0.45 : 0.22)) {
        const [l, make] = pick(rand, longs);
        out.push(...make());
        let span = 0; while (span < l) span += groups[gi++];
        pos += l;
        continue;
      }
      const cells = cellsFor(m, len, level);
      // the level's new cells a little more often than the old ones
      const newest = len === 36 ? (COMPOUND[level] || []) : m.compound && len === 24 ? (PAIR[level] || []) : (SIMPLE[level] || []);
      const make = newest.length && rand() < 0.45 ? pick(rand, newest) : pick(rand, cells);
      out.push(...make());
      pos += len; gi++;
    }
    const rests = out.filter((e) => e.rest).reduce((a, e) => a + e.ticks, 0);
    if (rests > barTicks(m) / 2 || out[0]?.rest && out.length < 3) continue;
    if (level > 1 && out.length < 2) continue; // one note filling the bar is for the first level only
    if (total(out) === barTicks(m)) return out;
  }
  return m.groups.flatMap((g) => (g === 36 ? [N('q', 1)] : g === 48 ? [N('h')] : [N('q')]));
}

/** Split a bar into the groups its meter counts, with each group's elements (for mutations and beaming). */
function byGroup(els, meter) {
  const out = []; let gi = 0; let start = 0; let acc = 0; let cur = [];
  const groups = meter.groups;
  for (const e of els) {
    cur.push(e); acc += e.ticks;
    if (acc >= groups[gi] || gi === groups.length - 1 && false) {
      out.push({ start, len: acc, els: cur });
      start += acc; acc = 0; cur = []; gi++;
      while (gi < groups.length && start > groups.slice(0, gi).reduce((a, b) => a + b, 0)) gi++;
    }
  }
  if (cur.length) out.push({ start, len: acc, els: cur });
  return out;
}

/**
 * Three wrong answers that look like the right one: the same bar with one beat changed (the tricky ones), and a
 * bar of the same level, all different from each other.
 */
export function distractors(answer, meterId, level, rand, count = 3) {
  const m = METERS[meterId];
  const seen = new Set([sig(answer)]);
  const out = [];
  const groups = byGroup(answer, m);
  for (let tries = 0; tries < 200 && out.length < count; tries++) {
    let cand;
    const g = groups.length ? pick(rand, groups) : null;
    const cells = g ? cellsFor(m, g.len, Math.max(level, 2)).map((f) => f()).filter((c) => total(c) === g.len && sig(c) !== sig(g.els)) : [];
    if (out.length < count - 1 && cells.length && tries < 150) {
      const repl = pick(rand, cells);
      cand = groups.flatMap((x) => (x === g ? repl : x.els.map((e) => ({ ...e }))));
    } else cand = generateBar(meterId, level, rand);
    if (total(cand) !== barTicks(m) || seen.has(sig(cand))) continue;
    seen.add(sig(cand)); out.push(cand);
  }
  // a level with few possible bars (3/4 with whole beats only) borrows from the next one
  if (out.length < count && level < 4) {
    for (const extra of distractors(answer, meterId, level + 1, rand, count)) {
      if (out.length >= count) break;
      if (!seen.has(sig(extra))) { seen.add(sig(extra)); out.push(extra); }
    }
  }
  return out;
}

/**
 * Check a written bar against the answer, element by element on the same onsets: right, wrong (a different value or
 * a note for a rest), or missing. → { ok, marks: [true|false per written element], answerMarks }
 */
export function check(answer, written) {
  const a = onsets(answer).map((t, i) => `${t}:${sig([answer[i]])}`);
  const w = onsets(written).map((t, i) => `${t}:${sig([written[i]])}`);
  const marks = w.map((x) => a.includes(x));
  const answerMarks = a.map((x) => w.includes(x));
  return { ok: sig(answer) === sig(written), marks, answerMarks };
}

/** How to count each element aloud: "1 e & a" for quarter beats, "1 & a" for eighths in compound time, "1 trip let". */
export function counts(els, meterId) {
  const m = METERS[meterId];
  const starts = onsets(els);
  const groupStarts = []; let acc = 0; for (const g of m.groups) { groupStarts.push(acc); acc += g; }
  return els.map((e, i) => {
    const t = starts[i];
    let gi = groupStarts.length - 1; while (gi > 0 && groupStarts[gi] > t) gi--;
    const into = t - groupStarts[gi];
    const n = String(gi + 1);
    if (e.tuplet) return into === 0 ? n : into === 8 ? 'trip' : 'let';
    if (m.compound) return into === 0 ? n : into === 12 ? '&' : into === 24 ? 'a' : '·';
    if (meterId === '2/2') return into === 0 ? n : into === 24 ? '&' : into === 12 ? 'e' : into === 36 ? 'a' : '·';
    return into === 0 ? n : into === 12 ? '&' : into === 6 ? 'e' : 'a';
  });
}

/** A bar made of one value repeated (the Learn cards), with rests filling what is left. */
export function barOf(base, dots, meterId, { rest = false, triplet = false } = {}) {
  const m = METERS[meterId]; const len = barTicks(m);
  const out = [];
  if (triplet) { while (total(out) + 24 <= len) out.push(...TRIP()); }
  else { const one = (rest ? R : N)(base, dots); while (total(out) + one.ticks <= len) out.push((rest ? R : N)(base, dots)); }
  // what is left: the largest rests that fit
  for (const b of ['h', 'q', 'e', 's']) while (total(out) + VALUES[b].ticks <= len) out.push(R(b));
  return out;
}
