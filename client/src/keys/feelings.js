// Feelings: what each one prefers, and the surprises known to produce it. A feeling does not pick chords by itself:
// it tilts the harmony engine's ranking (degrees in the key, kinds of chord, the way the root moves), colours the chords
// (add9 for happy, maj7♯11 for dreamy, m9 for melancholic…), and offers a few deliberate surprises — moves with a
// reason, the ones writers reach for when they want that feeling. Weights are judgements; each surprise says why.
//
// Degrees are numeral roots as the harmony engine writes them in the key ("IV", "bVI", "ii", "V/V" …); motion is the
// interval the root rises, in semitones (5 = up a fourth = down a fifth, 8 = down a major third, 2 = up a step).
// A degree weighted −0.25 or less is one the feeling rejects: it is left out unless the phrase strongly asks for it.

/** A surprise: a chord built from the key's tonic (`from: 'key'`) or the current root (`from: 'chord'`); quality null = the
 *  current chord's own (major or minor). */
const S = (from, interval, quality, reason, weight = 1) => ({ from, interval, quality, reason, weight });

export const FEELINGS = {
  free: { label: 'Free', idea: 'no feeling: the harmony engine and where you come from', degrees: {}, families: {}, motion: {}, colour: {}, surprises: [] },
  happy: {
    label: 'Happy', idea: 'bright major chords, lifts, a sunny jump now and then',
    degrees: { I: 0.25, IV: 0.3, V: 0.25, ii: 0.15, vi: 0.05, 'V/V': 0.2, II: 0.2, bVII: 0.12, III: 0.12, iii: -0.1, iv: -0.3, i: -0.3, bII: -0.25, bVI: -0.05 },
    families: { maj: 0.2, dom: 0.05, min: -0.1, dim: -0.35, sus: 0.05 },
    motion: { 5: 0.15, 7: 0.15, 2: 0.2, 4: 0.12 },
    colour: { maj: [['add9', 0.4], ['6', 0.2], ['', 0.4]], min: [['m7', 0.5], ['', 0.5]] },
    surprises: [
      S('key', 2, '', 'II major: the Lydian lift brightens everything', 1),
      S('key', 10, '', 'bVII: the Mixolydian lift of a happy chorus', 0.8),
      S('chord', 4, '', 'a major third up: sudden sunshine (chromatic mediant)', 0.7),
      S('chord', 0, '7', 'the gospel push: the chord becomes a dominant and leans into IV', 0.6),
      S('key', 2, 'add9', 'the whole song steps up a tone: the key-change lift', 0.4)
    ]
  },
  dreamy: {
    label: 'Dreamy', idea: 'floating maj7 and 9ths, Lydian colour, soft mediant drifts',
    degrees: { IV: 0.3, I: 0.15, iii: 0.15, vi: 0.1, bVI: 0.25, bIII: 0.12, II: 0.2, V: -0.1 },
    families: { maj: 0.2, min: 0.05, dom: -0.25, dim: -0.3, sus: 0.15 },
    motion: { 4: 0.2, 8: 0.2, 3: 0.12, 9: 0.12, 2: 0.08 },
    colour: { maj: [['maj7', 0.45], ['maj9', 0.35], ['maj7#11', 0.2]], min: [['m9', 0.6], ['m11', 0.4]], sus: [['sus2', 1]] },
    surprises: [
      S('key', 8, 'maj7', 'bVImaj7: a borrowed chord that floats away from home', 1),
      S('key', 5, 'maj7#11', 'IVmaj7♯11: the Lydian shimmer', 0.9),
      S('chord', 8, 'maj7', 'a major third down: the chord drifts (chromatic mediant)', 0.7),
      S('chord', 0, 'sus2', 'the same root, suspended: hovering before it moves', 0.5)
    ]
  },
  melancholic: {
    label: 'Melancholic', idea: 'minor shades, the sighing minor iv, falling bass',
    degrees: { vi: 0.3, IV: 0.2, iii: 0.2, ii: 0.15, iv: 0.3, bVI: 0.15, I: 0.05, V: 0, i: 0.2 },
    families: { min: 0.25, maj: -0.05, dom: -0.1, dim: 0 },
    motion: { 9: 0.2, 10: 0.2, 5: 0.1, 11: 0.1 },
    colour: { min: [['m7', 0.45], ['m9', 0.3], ['madd9', 0.25]], maj: [['maj7', 0.6], ['add9', 0.4]] },
    surprises: [
      S('key', 5, 'm', 'the minor iv: a sigh borrowed from the minor key', 1),
      S('key', 8, 'maj7', 'bVImaj7: bittersweet, borrowed from the minor', 0.7),
      S('key', 4, '7', 'III7: leans hard into the sad vi', 0.6),
      S('chord', 10, null, 'a step down: the bass keeps falling', 0.5)
    ]
  },
  dark: {
    label: 'Dark', idea: 'minor, Neapolitan shadows, semitone and tritone pulls',
    degrees: { i: 0.2, iv: 0.2, bVI: 0.25, bII: 0.3, v: 0.15, 'vii°': 0.15, bIII: 0.1, V: 0.1, I: -0.3, IV: -0.2 },
    families: { min: 0.25, dim: 0.2, maj: -0.1, dom: 0.05 },
    motion: { 1: 0.25, 11: 0.2, 6: 0.25, 8: 0.15 },
    colour: { min: [['m', 0.4], ['madd9', 0.3], ['m6', 0.3]], dim: [['dim7', 1]] },
    surprises: [
      S('key', 1, '', 'bII: the Neapolitan, a dark shadow a semitone up', 1),
      S('chord', 6, 'm', 'a tritone away: the most distant chord, ominous', 0.7),
      S('chord', 11, 'm', 'a minor chord a semitone down: sinking', 0.6),
      S('key', 11, 'dim7', 'vii°7: every note pulls somewhere', 0.5)
    ]
  },
  mysterious: {
    label: 'Mysterious', idea: 'chromatic mediants, suspended and augmented colours, the unexpected that still fits',
    degrees: { bIII: 0.15, bVI: 0.15, III: 0.15, VI: 0.15, bII: 0.1 },
    families: { sus: 0.2, aug: 0.25, min: 0.05, maj: 0.05, dom: -0.1 },
    motion: { 3: 0.25, 4: 0.25, 8: 0.25, 9: 0.25, 6: 0.15 },
    colour: { min: [['mMaj7', 0.35], ['m9', 0.35], ['m', 0.3]], maj: [['maj7#11', 0.5], ['sus2', 0.25], ['', 0.25]] },
    surprises: [
      S('chord', 4, 'm', 'a chromatic mediant: unexpected, yet one note stays', 1),
      S('chord', 8, '', 'a major third down with a new colour: the floor shifts', 0.9),
      S('chord', 0, 'mMaj7', 'minor with a major seventh: the spy chord', 0.6),
      S('chord', 0, 'aug', 'augmented: neither here nor there', 0.5)
    ]
  },
  epic: {
    label: 'Epic', idea: 'the i–bVI–bIII–bVII drive, suspensions, rising steps',
    degrees: { i: 0.15, bVI: 0.3, bIII: 0.25, bVII: 0.3, iv: 0.15, IV: 0.1, V: 0.1, vi: 0.15 },
    families: { maj: 0.15, min: 0.1, sus: 0.15, dom: -0.2, dim: -0.3 },
    motion: { 8: 0.25, 10: 0.2, 2: 0.2, 5: 0.1, 7: 0.1 },
    colour: { maj: [['sus2', 0.25], ['add9', 0.35], ['', 0.4]], min: [['madd9', 0.4], ['m', 0.6]] },
    surprises: [
      S('key', 8, 'add9', 'bVI: the cinematic lift', 1),
      S('key', 10, 'sus2', 'bVII suspended: the drive before the climax', 0.8),
      S('chord', 2, null, 'one step up: rising stakes', 0.7),
      S('key', 0, 'add9', 'the major I after minor: the triumphant turn', 0.4)
    ]
  },
  jazzy: {
    label: 'Jazzy', idea: 'ii–V pull, tritone subs, extended chords, the cycle of fifths',
    degrees: { ii: 0.3, V: 0.3, I: 0.2, vi: 0.15, iii: 0.1, 'V/V': 0.15, bII: 0.1 },
    families: { dom: 0.2, min: 0.1, maj: 0.05, dim: 0 },
    motion: { 5: 0.35, 1: 0.1, 11: 0.1 },
    colour: { maj: [['maj9', 0.5], ['6/9', 0.3], ['maj7', 0.2]], min: [['m9', 0.5], ['m11', 0.3], ['m7', 0.2]], dom: [['13', 0.4], ['9', 0.3], ['7b9', 0.3]] },
    surprises: [
      S('chord', 6, '7', 'tritone substitute: the bass slides by a semitone instead', 1),
      S('key', 10, '9', 'backdoor bVII9: home through the back', 0.8),
      S('chord', 7, 'm9', 'a ii–V to a new place: the chord becomes the V of somewhere', 0.6),
      S('chord', 4, 'maj9', 'up a major third: a Coltrane turn', 0.5)
    ]
  }
};

/** What kind of chord this is, as the feelings see it. */
export function kindOf(c) {
  const iv = c.intervals || [];
  if (iv.includes(4) && iv.includes(10)) return 'dom';
  if (iv.includes(3) && iv.includes(6) && !iv.includes(7)) return 'dim';
  if (iv.includes(4) && iv.includes(8) && !iv.includes(7)) return 'aug';
  if (iv.includes(3) && !iv.includes(4)) return 'min';
  if (iv.includes(4)) return 'maj';
  return 'sus';
}

/** The numeral's root (degree and its accidental, the case saying major or minor): "bVI", "ii", "V/V", "vii°". */
export function degreeToken(numeral = '') {
  const sec = /^(?:[A-Za-z°ø+0-9#b()]*)\/(V|IV|ii|iii|vi)$/.exec(numeral);
  if (sec && /^V/.test(numeral)) return `V/${sec[1]}`;
  const m = /^([b#]?)(iii|vii|ii|iv|vi|v|i|III|VII|II|IV|VI|V|I)(°?)/.exec(numeral);
  return m ? `${m[1]}${m[2]}${m[3]}` : '';
}
