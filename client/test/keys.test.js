// GGS Keys' engine: the left hand names the chord, the key follows the playing, and every next chord is voiced from
// the notes under the hand now, moving as little as it can.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, ENGINE_DEFAULTS, degreeName } from '../src/keys/engine.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// (variety 0: the same chords always give the same paths, so the checks below are exact)
function engine(over = {}) { return createEngine({ ...structuredClone(ENGINE_DEFAULTS), variety: 0, ...over }); }
const play = (e, notes) => { e.allOff(); for (const n of notes) e.noteOn(n, 0.8); };

test('the lowest notes are the left hand and name the chord; the rest is melody', () => {
  const e = engine();
  play(e, [48, 52, 55, 76]);
  assert.deepEqual(e.state.left, [48, 52, 55]);
  assert.deepEqual(e.state.right, [76]);
  assert.equal(e.state.current.name, 'C');
  // a spread left hand (G2–F3–B3) stays one hand
  play(e, [43, 53, 59]);
  assert.deepEqual(e.state.left, [43, 53, 59]);
  assert.equal(e.state.current.name, 'G7');
  // …and a melody note above it does not split it (G2 F3 B3 + D5)
  play(e, [43, 53, 59, 74]);
  assert.deepEqual(e.state.left, [43, 53, 59]);
  assert.deepEqual(e.state.right, [74]);
  // a bass note under a close chord in the same octave range: the chord is the right hand
  play(e, [36, 48, 52, 55]);
  assert.deepEqual(e.state.left, [36]);
  // a bass note with a chord far above: the right hand fills in the chord
  play(e, [36, 72, 76, 79]);
  assert.deepEqual(e.state.left, [36]);
  assert.equal(e.state.current.name, 'C');
  // a shell (root + 7th) is named as one
  play(e, [48, 58]);
  assert.equal(e.state.current.name, 'C7');
});

test('a split point and "both hands" work as the settings say', () => {
  const e = engine({ split: 'note', splitNote: 60 });
  play(e, [48, 55, 64, 67]);
  assert.deepEqual(e.state.left, [48, 55]);
  const both = engine({ split: 'all' });
  play(both, [48, 55, 64, 71]);
  assert.equal(both.state.current.name, 'Cmaj7');
});

test('C major: F is two notes away (E→F, G→A), Am is one (G→A) — as the page draws them', () => {
  const e = engine();
  play(e, [48, 52, 55]);
  const byName = Object.fromEntries(e.state.suggestions.map((s) => [s.name, s]));
  assert.ok(byName.F && byName.Am, `paths: ${e.state.suggestions.map((s) => s.name)}`);
  assert.deepEqual(byName.F.voicing.moves.map((m) => [m.from, m.to]), [[52, 53], [55, 57]]);
  assert.deepEqual(byName.F.voicing.stays, [48]);
  assert.deepEqual(byName.Am.voicing.moves.map((m) => [m.from, m.to]), [[55, 57]]);
  // one path moves a single finger, and the paths are of different moods
  assert.ok(e.state.suggestions.some((x) => x.voicing.moves.length <= 1));
  assert.ok(new Set(e.state.suggestions.map((s) => s.mood)).size >= 4);
});

test('G7 resolves to Cmaj7 by its guide tones; letting go keeps the chord and its paths', async () => {
  const e = engine();
  play(e, [43, 53, 59]);
  const c = e.state.suggestions.find((s) => s.name === 'Cmaj7');
  assert.ok(c);
  assert.deepEqual(c.voicing.moves.map((m) => [m.from, m.to]), [[43, 48], [53, 52]]);
  e.noteOff(43); e.noteOff(53); // released one finger at a time
  assert.equal(e.state.current.name, 'G7');
  e.noteOff(59);
  assert.equal(e.state.live, false);
  assert.equal(e.state.current.name, 'G7');
  assert.deepEqual(e.state.lastLeft, [43, 53, 59]);
});

test('the key follows the playing, and the history reads in it', async () => {
  const e = engine();
  let clock = performance.now(); // a clock that only moves forward: two seconds per chord
  for (const chord of [[50, 53, 57, 60], [43, 53, 59], [48, 52, 55, 59], [45, 52, 55, 60]]) {
    play(e, chord); await wait(170);
    clock = Math.max(clock, performance.now());
    for (let i = 1; i <= 20; i++) e.tick((clock += 100));
  }
  assert.ok(['C major', 'A minor'].includes(e.state.key.name), e.state.key.name);
  assert.deepEqual(e.state.history.map((h) => h.name), ['Dm7', 'G7', 'Cmaj7', 'Am7']);
  e.clearHistory();
  assert.equal(e.state.history.length, 0);
});

test('the sustain pedal holds notes; moods and counts follow the settings', () => {
  const e = engine({ count: 3, moods: { home: true, pop: true, jazzy: false, dark: false, mysterious: false, bright: false, tense: true } });
  play(e, [48, 52, 55]);
  assert.ok(e.state.suggestions.length <= 3);
  assert.ok(e.state.suggestions.every((s) => ['home', 'pop', 'tense'].includes(s.mood)));
  e.pedal(true); e.noteOff(48);
  assert.ok(e.state.held.has(48));
  e.pedal(false);
  assert.equal(e.state.held.size, 0);
});

test('tensions are named against the chord', () => {
  assert.equal(degreeName(62, 48, 'maj7'), '9');
  assert.equal(degreeName(66, 48, '7'), '#11');
  assert.equal(degreeName(63, 48, 'm7'), '♭3');
  assert.equal(degreeName(69, 48, '7'), '13');
});

test('the paths follow the last three chords: a ii–V wants home, a secondary dominant its target, a loop its other half', async () => {
  const run = async (seq, key = 'C major') => {
    const e = engine({ keyMode: 'lock', lockedKey: key });
    e.tick();
    for (const ch of seq) { play(e, ch); await wait(170); }
    return e.state;
  };
  // Am7 – Dm7 – G7: the turnaround, roots falling in fifths, and Cmaj7 first because of where it comes from
  let st = await run([[45, 52, 55, 60], [50, 53, 57, 60], [43, 53, 59]]);
  assert.deepEqual(st.context.window.map((w) => w.name), ['Am7', 'Dm7', 'G7']);
  assert.ok(st.context.motion.some((m) => /fifths/.test(m)));
  assert.equal(st.suggestions[0].name, 'Cmaj7');
  assert.match(st.suggestions[0].context, /resolve home/);
  // C7 is not "home": a dominant seventh on the tonic does not get the cadence's reason
  const c7 = st.suggestions.find((x) => x.name === 'C7');
  assert.ok(!c7 || !/resolve home/.test(c7.context));
  // Cmaj7 – A7: A7 is V7/ii and points at Dm7
  st = await run([[48, 52, 55, 59], [45, 55, 61]]);
  assert.equal(st.suggestions[0].name, 'Dm7');
  // C – F/C – C: a loop, the paths offer its other half first
  st = await run([[48, 52, 55], [48, 53, 57], [48, 52, 55]]);
  assert.ok(st.context.motion.some((m) => /loop/.test(m)));
  assert.equal(st.suggestions[0].chord.root, 5);
  // switched off, the same chord gets the engine's own ranking and no context
  const e = engine({ keyMode: 'lock', lockedKey: 'C major', useContext: false });
  e.tick();
  for (const ch of [[50, 53, 57, 60], [43, 53, 59]]) { play(e, ch); await wait(170); }
  assert.equal(e.state.context.window.length, 0);
  assert.ok(e.state.suggestions.every((x) => !x.context));
});


test('a feeling tilts the paths and brings its surprises; variety draws anew for a new session, not for a held chord', async () => {
  const paths = async (feeling, seed, variety = 0.6) => {
    const e = engine({ keyMode: 'lock', lockedKey: 'C major', feeling, seed, variety });
    e.tick();
    for (const ch of [[48, 52, 55], [45, 52, 57, 60]]) { play(e, ch); await wait(170); }
    return e;
  };
  // dreamy: major sevenths and ninths, a floating borrowed chord
  let e = await paths('dreamy', 11);
  assert.ok(e.state.suggestions.some((x) => /maj7|maj9|m9|m11/.test(x.name)), e.state.suggestions.map((x) => x.name).join(' '));
  assert.ok(e.state.suggestions.some((x) => x.surprise), 'one surprise among the paths');
  // jazzy: a tritone substitute or backdoor dominant is offered as the surprise, with its reason
  e = await paths('jazzy', 11);
  const sp = e.state.suggestions.find((x) => x.surprise);
  assert.ok(sp && /tritone|backdoor|ii–V|Coltrane/.test(sp.surprise));
  // happy: no Neapolitan (bII major) among the paths
  for (const seed of [1, 2, 3, 4, 5]) {
    e = await paths('happy', seed);
    assert.ok(!e.state.suggestions.some((x) => x.numeral.startsWith('bII')), `seed ${seed}: ${e.state.suggestions.map((x) => x.numeral)}`);
  }
  // new sessions draw differently; the same session holding the same chord does not
  const sets = new Set();
  for (const seed of [101, 202, 303, 404]) sets.add((await paths('happy', seed)).state.suggestions.map((x) => x.name).join(' '));
  assert.ok(sets.size >= 2, 'different sessions, different paths');
  e = await paths('happy', 7);
  const before = e.state.suggestions.map((x) => x.name).join(' ');
  e.refresh();
  assert.equal(e.state.suggestions.map((x) => x.name).join(' '), before);
});

test('the queue: now, next and then, each with a scale to improvise with', async () => {
  const e = engine({ keyMode: 'lock', lockedKey: 'C major' });
  e.tick();
  for (const ch of [[45, 52, 55, 60], [50, 53, 57, 60], [43, 53, 59]]) { play(e, ch); await wait(170); }
  const q = e.queueFor(0);
  assert.deepEqual(q.map((x) => x.role), ['now', 'next', 'then']);
  assert.equal(q[0].name, 'G7');
  assert.equal(q[0].scale.name, 'G Mixolydian');
  assert.equal(q[1].name, 'Cmaj7');
  assert.equal(q[1].scale.name, 'C Ionian');
  assert.ok(q[2].name && q[2].scale.pcs.length >= 5);
});

// Voicings a pianist plays, and the name they expect (the left hand within its reach; right-hand colours struck with
// the chord count, a melody after it does not).
const NOTE_PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const pitches = (s) => s.split(' ').map((x) => { const m = /^([A-G][b#]?)(-?\d)$/.exec(x); return (Number(m[2]) + 1) * 12 + NOTE_PC[m[1]]; });
const VOICINGS = [
  ['C3 E3 Bb3 D4', 'C9'], ['C3 Bb3 D4 E4', 'C9'], ['C3 E3 B3 D4', 'Cmaj9'], ['C3 Eb3 Bb3 D4', 'Cm9'], ['C3 E3 G3 D4', 'Cadd9'],
  ['C3 G3 D4', 'Cadd9(no3)'], ['C3 D3 G3', 'Csus2'], ['C3 F3 G3', 'Csus4'], ['C3 F3 G3 Bb3', 'C7sus4'], ['C3 F3 Bb3 D4', 'C9sus4'],
  ['C3 G3 Bb3 D4', 'C9(no3)'], ['C3 Bb3 D4 F4', 'C9sus4'], ['C3 Eb3 Bb3 F4', 'Cm11'], ['C3 Eb3 G3 F4', 'Cm(add11)'],
  ['C3 E3 Bb3 A4', 'C13'], ['C3 Bb3 E4 A4', 'C13'], ['C3 E3 B3 A4', 'Cmaj13'], ['C3 E3 Bb3 F#4', 'C7#11'], ['C3 E3 Bb3 Db4', 'C7b9'],
  ['C3 E3 Bb3 D#4', 'C7#9'], ['C3 E3 A3 D4', 'C6/9'], ['C3 Eb3 A3', 'Cm6'], ['C3 Eb3 Gb3 A3', 'Cdim7'], ['C3 E3 G#3', 'Caug'],
  ['C3 Eb3 Gb3 Bb3', 'Cm7b5'], ['E2 C3 G3', 'C/E'], ['C2 E3 G3', 'C'], ['C3 E3 B3 F#4', 'Cmaj7#11'], ['C3 Eb3 B3 D4', 'CmMaj9'],
  ['C3 E3 G3 A3', 'C6'], ['C3 G3 E4', 'C'], ['C3 Bb3 E4', 'C7'], ['C3 B3 E4', 'Cmaj7'], ['A2 G3 C4 E4', 'Am7'],
  ['C3 G3 D4 A4', 'C6/9(no3)'], ['D3 C4 F4 A4', 'Dm7'], ['G2 F3 B3 E4', 'G13'], ['F2 Eb3 A3 D4', 'F13']
];

test('chords are named the way a pianist plays them: 9ths, 11ths, 13ths, sus, altered, no-3rd, inversions', () => {
  const wrong = [];
  for (const [voicing, want] of VOICINGS) {
    const e = engine({ keyMode: 'lock', lockedKey: 'C major' });
    e.tick();
    for (const n of pitches(voicing)) e.noteOn(n, 0.8); // struck together
    const got = e.state.current?.label || e.state.current?.name;
    if (got !== want) wrong.push(`${voicing}: ${got} (want ${want})`);
  }
  assert.deepEqual(wrong, []);
  // a chord with no 3rd still reads in the key for the paths: Cadd9(no3) is Cadd9 in C major, Cmadd9 in C minor
  const e = engine({ keyMode: 'lock', lockedKey: 'C minor' });
  e.tick();
  for (const n of pitches('C3 G3 D4')) e.noteOn(n, 0.8);
  assert.equal(e.state.current.label, 'Cadd9(no3)');
  assert.equal(e.state.current.name, 'Cmadd9');
});

test('a melody note played after the chord does not rename it', async () => {
  const e = engine({ keyMode: 'lock', lockedKey: 'C major' });
  e.tick();
  for (const n of pitches('C3 E3 Bb3')) e.noteOn(n, 0.8);
  await wait(300);
  e.noteOn(69, 0.8); // A4, later
  assert.equal(e.state.current.label, 'C7');
});

test('the chord the ghost keys make is named as the page will name it once played', () => {
  const e = engine({ keyMode: 'lock', lockedKey: 'C major' });
  e.tick();
  play(e, [48, 52, 55]);
  const f = e.state.suggestions.find((x) => x.name === 'F');
  assert.equal(f.voicing.label, 'F/C');
});

test('a diminished or augmented path keeps its altered fifth, so its keys are that chord', () => {
  const e = engine({ keyMode: 'lock', lockedKey: 'C major' });
  e.tick();
  play(e, [48, 55, 62]);
  for (const sg of e.state.suggestions) {
    if (!/dim|aug|\+/.test(sg.name)) continue;
    assert.match(sg.voicing.label, /dim|aug|m7b5|\+/, `${sg.name} plays as ${sg.voicing.label}`);
  }
  const bdim = e.voiceFrom([48, 55, 62], { root: 11, intervals: [0, 3, 6, 9], name: 'Bdim7', quality: 'dim7' });
  assert.ok(bdim.notes.some((n) => n % 12 === 5), `Bdim7 keeps F: ${bdim.notes}`);
});
