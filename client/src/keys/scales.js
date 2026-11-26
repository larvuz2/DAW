// What to play over a chord: the scale (mode) a player would choose for it, in its key and where it is going.
// Chord-scale theory, the version taught in jazz and pop: a chord's own degree in the key decides its mode (ii Dorian,
// iii Phrygian, IV Lydian, V Mixolydian, vi Aeolian, vii Locrian); chords from outside the key take the mode they were
// borrowed from or the one their notes allow; dominants depend on what they resolve to.
const NOTE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod12 = (n) => ((n % 12) + 12) % 12;
export const MODES = {
  Ionian: [0, 2, 4, 5, 7, 9, 11], Dorian: [0, 2, 3, 5, 7, 9, 10], Phrygian: [0, 1, 3, 5, 7, 8, 10], Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10], Aeolian: [0, 2, 3, 5, 7, 8, 10], Locrian: [0, 1, 3, 5, 6, 8, 10],
  'Melodic minor': [0, 2, 3, 5, 7, 9, 11], 'Lydian dominant': [0, 2, 4, 6, 7, 9, 10], Altered: [0, 1, 3, 4, 6, 8, 10],
  'Phrygian dominant': [0, 1, 4, 5, 7, 8, 10], 'Locrian ♮2': [0, 2, 3, 5, 6, 8, 10], 'Half-whole diminished': [0, 1, 3, 4, 6, 7, 9, 10],
  'Whole-half diminished': [0, 2, 3, 5, 6, 8, 9, 11], 'Whole tone': [0, 2, 4, 6, 8, 10], 'Major pentatonic': [0, 2, 4, 7, 9]
};

/**
 * The scale to improvise with over a chord.
 * chord: { root, intervals, quality }, key: { tonic, scale: 'major' | 'minor' }, next: the chord it goes to (optional).
 * → { name: 'D Dorian', mode, root, pcs: [pitch classes], why }
 */
export function chordScale(chord, key, next = null) {
  const iv = chord.intervals || []; const q = chord.quality || '';
  const deg = mod12(chord.root - key.tonic);
  const minorKey = key.scale === 'minor';
  const has = (x) => iv.includes(x);
  const dom = has(4) && has(10); const minor = has(3) && !has(4); const dim = has(3) && has(6) && !has(7);
  let mode; let why;
  if (/sus/.test(q)) { mode = has(10) ? 'Mixolydian' : 'Ionian'; why = 'suspended: the 4th is the colour, the 3rd is avoided'; }
  else if (has(8) && has(4) && !has(7)) { mode = 'Whole tone'; why = 'augmented: whole tones'; }
  else if (q === 'dim7') { mode = 'Whole-half diminished'; why = 'diminished seventh: whole, half, whole…'; }
  else if (dim || q === 'm7b5') { mode = minorKey && deg === 2 ? 'Locrian ♮2' : 'Locrian'; why = 'half-diminished: Locrian'; }
  else if (dom) {
    const target = next ? mod12(next.root - chord.root) : 5;
    const toMinor = next && (next.intervals || []).includes(3) && !(next.intervals || []).includes(4);
    if (/b9|#9|alt|#5|b13/.test(q)) { mode = /b9/.test(q) && !/#9|alt|#5|b13/.test(q) ? 'Half-whole diminished' : 'Altered'; why = 'an altered dominant: its tensions are the colour'; }
    else if (/#11/.test(q) || deg === 10 || deg === 1 || deg === 5 || target === 11) { mode = 'Lydian dominant'; why = 'a dominant that does not fall a fifth (tritone sub, backdoor, IV7): ♯11'; }
    else if ((minorKey && deg === 7) || (target === 5 && toMinor)) { mode = 'Phrygian dominant'; why = 'a dominant into a minor chord: ♭9 and ♭13'; }
    else { mode = 'Mixolydian'; why = 'a dominant into a major chord'; }
  } else if (minor) {
    if (has(11)) { mode = 'Melodic minor'; why = 'minor with a major seventh'; }
    else if (q === 'm6' || q === 'm13') { mode = 'Dorian'; why = 'minor sixth: Dorian'; }
    else if (minorKey) { mode = deg === 0 ? 'Aeolian' : deg === 5 ? 'Dorian' : deg === 7 ? 'Phrygian' : 'Dorian'; why = deg === 0 ? 'the minor key\'s tonic' : 'minor chord in a minor key'; }
    else { mode = { 2: 'Dorian', 4: 'Phrygian', 9: 'Aeolian', 5: 'Dorian', 7: 'Dorian' }[deg] || 'Dorian'; why = { 2: 'ii: Dorian', 4: 'iii: Phrygian', 9: 'vi: Aeolian', 5: 'borrowed iv: Dorian' }[deg] || 'minor chord: Dorian'; }
  } else {
    // major chords: I Ionian, IV Lydian, V (triad) Mixolydian; borrowed and chromatic majors float on Lydian
    if (has(6) || /#11/.test(q)) { mode = 'Lydian'; why = 'the ♯11 is in the chord'; }
    else if (!minorKey && deg === 0) { mode = 'Ionian'; why = 'I: the key itself'; }
    else if (!minorKey && deg === 7) { mode = 'Mixolydian'; why = 'V: the key from its fifth degree'; }
    else if (!minorKey && deg === 5) { mode = 'Lydian'; why = 'IV: Lydian'; }
    else if (minorKey && (deg === 3 || deg === 8)) { mode = deg === 3 ? 'Ionian' : 'Lydian'; why = deg === 3 ? 'bIII: the relative major' : 'bVI: Lydian'; }
    else if (minorKey && deg === 10) { mode = 'Mixolydian'; why = 'bVII: Mixolydian'; }
    else if (minorKey && deg === 7) { mode = 'Phrygian dominant'; why = 'major V in minor: the harmonic minor\'s colour'; }
    else { mode = 'Lydian'; why = 'a major chord from outside the key: Lydian keeps it bright'; }
  }
  const pcs = MODES[mode].map((s) => mod12(chord.root + s));
  return { name: `${NOTE[mod12(chord.root)]} ${mode}`, mode, root: mod12(chord.root), pcs, why };
}
