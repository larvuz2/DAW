// GGS Keys' Rhythm tab: every generated bar fills its meter exactly, the wrong answers are real alternatives (full
// bars, all different from the answer and from each other), checking marks onsets, and the counting reads right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { METERS, VALUES, N, R, TRIP, barTicks, total, sig, onsets, nameOf, generateBar, distractors, check, counts, barOf, rngOf } from '../src/keys/rhythm/model.js';
import { renderBar } from '../src/keys/rhythm/notation.js';

test('4/4 is the first meter and the values are in ticks of 24 per quarter', () => {
  assert.equal(Object.keys(METERS)[0], '4/4');
  assert.deepEqual(['w', 'h', 'q', 'e', 's'].map((b) => VALUES[b].ticks), [96, 48, 24, 12, 6]);
  assert.equal(N('q', 1).ticks, 36);
  assert.equal(total(TRIP()), 24);
});

test('names in Spanish and English', () => {
  assert.equal(nameOf(N('w')).es, 'Redonda');
  assert.equal(nameOf(N('h')).es, 'Blanca');
  assert.equal(nameOf(N('q')).es, 'Negra');
  assert.equal(nameOf(N('e')).es, 'Corchea');
  assert.equal(nameOf(N('s')).es, 'Semicorchea');
  assert.match(nameOf(R('q')).es, /silencio/i);
  assert.match(nameOf(N('q', 1)).en, /dotted quarter/i);
});

test('every generated bar fills its meter, at every level, and the same seed gives the same bar', () => {
  for (const id of Object.keys(METERS)) {
    for (let level = 1; level <= 4; level++) {
      const rand = rngOf(level * 977 + id.length);
      for (let i = 0; i < 60; i++) {
        const bar = generateBar(id, level, rand);
        assert.equal(total(bar), barTicks(METERS[id]), `${id} level ${level}: ${sig(bar)}`);
        assert.ok(bar.some((e) => !e.rest), `${id} level ${level}: a bar with no note`);
      }
    }
  }
  assert.equal(sig(generateBar('4/4', 3, rngOf(42))), sig(generateBar('4/4', 3, rngOf(42))));
});

test('level 1 uses only whole, half and quarter values; triplets appear only at level 4', () => {
  const rand = rngOf(7);
  for (let i = 0; i < 200; i++) {
    for (const e of generateBar('4/4', 1, rand)) assert.ok(['w', 'h', 'q'].includes(e.base) && !e.tuplet, sig([e]));
  }
  let trips = 0; const r4 = rngOf(8);
  for (let i = 0; i < 200; i++) if (generateBar('4/4', 4, r4).some((e) => e.tuplet)) trips++;
  assert.ok(trips > 0, 'level 4 writes some triplets');
});

test('three wrong answers: full bars, all different', () => {
  for (const id of Object.keys(METERS)) {
    for (let level = 1; level <= 4; level++) {
      const rand = rngOf(level + 31 * id.length);
      for (let i = 0; i < 25; i++) {
        const answer = generateBar(id, level, rand);
        const wrong = distractors(answer, id, level, rand);
        assert.equal(wrong.length, 3, `${id} L${level} ${sig(answer)}`);
        const sigs = new Set([sig(answer), ...wrong.map(sig)]);
        assert.equal(sigs.size, 4, `${id} L${level}: duplicates`);
        for (const w of wrong) assert.equal(total(w), barTicks(METERS[id]));
      }
    }
  }
});

test('check: the same rhythm is right; a moved onset is marked', () => {
  const answer = [N('q'), N('e'), N('e'), N('h')];
  assert.equal(check(answer, [N('q'), N('e'), N('e'), N('h')]).ok, true);
  const r = check(answer, [N('q'), N('q'), N('h')]);
  assert.equal(r.ok, false);
  assert.equal(r.marks[0], true, 'the first note starts where it should');
  assert.deepEqual(onsets(answer), [0, 24, 36, 48]);
});

test('counting: "1 e & a" for sixteenths, "1 & a" in 6/8, rests in the count', () => {
  assert.deepEqual(counts([N('s'), N('s'), N('s'), N('s'), N('q'), N('h')], '4/4').slice(0, 5), ['1', 'e', '&', 'a', '2']);
  assert.deepEqual(counts(barOf('e', 0, '6/8'), '6/8'), ['1', '&', 'a', '2', '&', 'a']);
  assert.deepEqual(counts(TRIP(), '2/4').length, 3);
});

test('barOf fills a bar with one value and rests for what is left', () => {
  assert.equal(sig(barOf('h', 1, '4/4')), sig([N('h', 1), R('q')]));
  assert.equal(barOf('q', 0, '3/4').length, 3);
  assert.equal(total(barOf('e', 0, '7/8', { triplet: true })), barTicks(METERS['7/8']));
});

test('the notation draws one element per note and maps ticks to x from left to right', () => {
  const els = [N('q'), N('e'), N('e'), R('q'), N('q')];
  const r = renderBar(els, '4/4', { width: 600 });
  assert.match(r.svg, /^<svg/);
  assert.ok(r.xAt(0) < r.xAt(48) && r.xAt(48) < r.xAt(95));
  assert.ok(r.xAt(0) >= r.left && r.xAt(96) <= r.right + 1);
});
