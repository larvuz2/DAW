// GGS Keys' Chords & Scales tab: scales spelled as a musician writes them, the chords of every mode, the checks that
// decide whether the chord under the hand is the one asked for, and progressions where one key moves at a time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, SCALES, BRIGHTNESS, scaleInfo, scaleRun, chordInfo, diatonicChords, matchChord, oneKeyChain, neoWalk, readShape, buildLesson, libraryFor, closeVoicing, rngOf, mod12 } from '../src/keys/learn/model.js';
import { createEngine, ENGINE_DEFAULTS } from '../src/keys/engine.js';

test('scales are spelled with one letter per degree', () => {
  assert.equal(scaleInfo('D', 'dorian').notes.join(' '), 'D E F G A B C');
  assert.equal(scaleInfo('F', 'lydian').notes.join(' '), 'F G A B C D E');
  assert.equal(scaleInfo('E♭', 'ionian').notes.join(' '), 'E♭ F G A♭ B♭ C D');
  assert.equal(scaleInfo('F♯', 'ionian').notes.join(' '), 'F♯ G♯ A♯ B C♯ D♯ E♯');
  assert.equal(scaleInfo('A', 'harmonicMinor').notes.join(' '), 'A B C D E F G♯');
  assert.equal(scaleInfo('A', 'blues').notes.join(' '), 'A C D E♭ E G');
  // D♭ minor would need F♭ and B𝄫: it is written as C♯ minor
  assert.equal(scaleInfo('D♭', 'aeolian').title, 'C♯ Aeolian (natural minor)');
});

test('every mode has its step pattern, its colour note, and the brightness order lowers one note at a time', () => {
  assert.equal(scaleInfo('C', 'ionian').steps.join(' '), 'W W H W W W H');
  assert.equal(scaleInfo('C', 'aeolian').steps.join(' '), 'W H W W H W W');
  assert.deepEqual(scaleInfo('C', 'lydian').colour, { degree: '♯4', note: 'F♯' });
  assert.deepEqual(scaleInfo('C', 'dorian').colour, { degree: '6', note: 'A' });
  for (let i = 1; i < BRIGHTNESS.length; i++) {
    const a = SCALES[BRIGHTNESS[i - 1]].steps; const b = SCALES[BRIGHTNESS[i]].steps;
    assert.equal(a.filter((x, j) => x !== b[j]).length, 1, `${BRIGHTNESS[i - 1]} → ${BRIGHTNESS[i]}`);
  }
});

test('a scale run goes up an octave and back down from the root nearest C4', () => {
  assert.deepEqual(scaleRun('C', 'ionian'), [60, 62, 64, 65, 67, 69, 71, 72, 71, 69, 67, 65, 64, 62, 60]);
  assert.equal(scaleRun('G', 'ionian', { octaves: 2, down: false }).length, 15);
  assert.equal(scaleRun('A', 'aeolian')[0], 57);
});

test('chords: names, notes, formulas, and what may be left out', () => {
  const fm = chordInfo('Fm');
  assert.equal(fm.words, 'F minor'); assert.equal(fm.notes.join(' '), 'F A♭ C'); assert.equal(fm.formula.join(' '), '1 ♭3 5');
  assert.equal(chordInfo('Bdim7').notes.join(' '), 'B D F A♭');
  assert.equal(chordInfo('Caug').notes.join(' '), 'C E G♯');
  assert.equal(chordInfo('Cm7b5').name, 'Cm7♭5');
  assert.deepEqual(chordInfo('G13').optional.sort(), [2, 9]); // the 5th and the 9th of a 13th chord
});

test('the chords of a mode, with numerals', () => {
  assert.equal(diatonicChords('C', 'ionian').map((c) => `${c.numeral}:${c.symbol}`).join(' '), 'I:C ii:Dm iii:Em IV:F V:G vi:Am vii°:Bdim');
  assert.equal(diatonicChords('C', 'ionian', { sevenths: true }).map((c) => c.symbol).join(' '), 'Cmaj7 Dm7 Em7 Fmaj7 G7 Am7 Bm7b5');
  assert.equal(diatonicChords('D', 'dorian').map((c) => c.symbol).join(' '), 'Dm Em F G Am Bdim C');
  assert.equal(diatonicChords('A', 'harmonicMinor')[4].symbol, 'E', 'harmonic minor has a major V');
  assert.equal(diatonicChords('C', 'majorPentatonic')[0].symbol, 'C', 'a pentatonic borrows the chords of major');
});

test('matchChord: any voicing, the 5th left out, inversions, exact keys', () => {
  const fm = chordInfo('Fm');
  assert.equal(matchChord(fm, [53, 56, 60]).ok, true);
  assert.equal(matchChord(fm, [60, 65, 68, 72]).ok, true, 'any octave, doubled');
  const wrong = matchChord(fm, [53, 57, 60]);
  assert.equal(wrong.ok, false); assert.deepEqual(wrong.missing, [8]); assert.deepEqual(wrong.extra, [9]);
  assert.equal(matchChord(chordInfo('Cmaj7'), [48, 52, 59]).ok, true, 'a seventh chord without its 5th');
  const firstInv = { ...chordInfo('C'), bass: 4 };
  assert.equal(matchChord(firstInv, [52, 55, 60], { inversion: true }).ok, true);
  assert.equal(matchChord(firstInv, [48, 52, 55], { inversion: true }).bassWrong, true);
  assert.equal(matchChord(chordInfo('C'), [60, 64, 67], { shape: [64, 67, 72] }).shapeWrong, true);
  assert.equal(matchChord(chordInfo('C'), [52, 55, 60], { shape: [64, 67, 72] }).ok, true, 'the same keys an octave down');
});

test('one key moves: every step changes exactly one note, stays in the mode, and names the chord', () => {
  for (const [root, mode, sevenths] of [['C', 'ionian', false], ['C', 'ionian', true], ['D', 'dorian', false], ['A', 'aeolian', true], ['E', 'phrygian', false]]) {
    for (let seed = 1; seed < 20; seed++) {
      const chain = oneKeyChain(root, mode, { sevenths, rand: rngOf(seed) });
      const pcs = new Set(scaleInfo(root, mode).pcs);
      assert.ok(chain.length >= 4, `${root} ${mode}: ${chain.length}`);
      for (let i = 1; i < chain.length; i++) {
        const a = chain[i - 1].notes; const b = chain[i].notes;
        assert.equal(b.filter((n) => !a.includes(n)).length, 1, `${chain[i - 1].symbol} → ${chain[i].symbol}`);
        assert.equal(chain[i].moves.length, 1);
        assert.ok(Math.abs(chain[i].moves[0].to - chain[i].moves[0].from) <= 2);
        assert.ok(b.every((n) => pcs.has(mod12(n))));
        assert.equal(b.length, sevenths ? 4 : 3);
        assert.ok(chain[i].symbol);
        if (i > 1) assert.notEqual(b.join(), chain[i - 2].notes.join(), 'never straight back');
      }
    }
  }
  assert.equal(oneKeyChain('C', 'ionian', { rand: rngOf(5) }).map((x) => x.symbol).join(), oneKeyChain('C', 'ionian', { rand: rngOf(5) }).map((x) => x.symbol).join());
  assert.equal(readShape([60, 64, 69]), 'Am/C');
  assert.equal(readShape([64, 67, 69, 72], { sevenths: true }), 'Am7/E');
});

test('P, L and R keep two notes of the triad', () => {
  const walk = neoWalk('C', 'ionian', { rand: rngOf(3) });
  for (let i = 1; i < walk.length; i++) {
    const a = new Set(closeVoicing(chordInfo(walk[i - 1].symbol)).map(mod12));
    const b = closeVoicing(chordInfo(walk[i].symbol)).map(mod12);
    assert.equal(b.filter((p) => a.has(p)).length, 2, `${walk[i - 1].symbol} ${walk[i].move} ${walk[i].symbol}`);
  }
});

test('every lesson builds, in every mode, and progressions are voiced by the engine', () => {
  const engine = createEngine({ ...ENGINE_DEFAULTS });
  const voice = (from, chord) => engine.voiceFrom(from, chord);
  for (const mode of Object.keys(SCALES)) {
    for (const lesson of LESSONS) {
      const items = buildLesson(lesson, { root: 'E♭', mode, rand: rngOf(7), voice });
      assert.ok(items.length > 0, `${lesson.id} in ${mode}`);
      for (const it of items) {
        if (it.type === 'scale') { assert.ok(it.notes.length >= 11); continue; }
        assert.ok(it.notes.length >= 3, `${lesson.id} ${it.chord.name}`);
        // the keys shown are the chord asked for
        assert.equal(matchChord(it.chord, it.notes, { inversion: it.inversion }).ok, true, `${lesson.id} in ${mode}: ${it.chord.name} ${it.notes}`);
      }
    }
  }
  assert.ok(libraryFor('C', 'ionian').length > 20);
  assert.ok(libraryFor('D', 'dorian').length >= 3);
  const ii = buildLesson(LESSONS.find((l) => l.id === 'p6'), { root: 'C', mode: 'ionian', voice });
  assert.deepEqual(ii.map((x) => x.chord.symbol), ['Dm7', 'G7', 'Cmaj7', 'Cmaj7']);
  assert.ok(ii[1].moves.length <= 2, 'Dm7 → G7 moves two keys at most');
});

test('the lessons start from the very first scale', () => {
  assert.equal(LESSONS[0].title, 'The C major scale');
  assert.deepEqual([...new Set(LESSONS.map((l) => l.part))], ['Scales', 'Modes', 'Chords', 'Progressions']);
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
});
