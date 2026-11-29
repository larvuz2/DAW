# GGS Keys — live harmony for a MIDI keyboard

Plug a USB keyboard into the computer and play. The **left hand names the chord**: by default the lowest notes you
play, within a tenth or so of the lowest one. The page shows that chord big in the middle, with the notes under it and
what each melody note is against it (9, ♯11, 13…). Around it are glowing **paths** to the chords you could play next,
each with:
- its numeral in the key;
- a mood: *home, pop, jazzy, darker, mysterious, brighter, tension*;
- how many notes move and which ones (`move 2: E→F G→A`).

The keyboard below shows the path in focus as **ghost keys**: the nearest path by default, or the one you point at.
An arrow runs from each key that moves to where it goes, and the keys that stay are outlined. The key you are playing
in is detected all the time, from what you played over the last 20 seconds or so (adjustable), or you can lock it.

Open it in the studio from **☰ → GGS Keys** (a new tab at `/keys.html`), or use the single-file version (below).

## How chords are named

GGS Keys names a chord the way a pianist plays it (`client/src/keys/naming.js`), from the bass up, by register and in
the key:
- **2nds and 9ths:** a 2nd within the octave above the bass is a sus2; an octave or more above, it is a 9th.
  C3 G3 D4 is **Cadd9(no3)**, not Csus2.
- **4ths and 11ths:** with a 3rd a 4th is an 11th; without one it is a sus4 (C F B♭ D = C9sus4).
- **6ths and 13ths:** with a seventh a 6th is a 13th (C E B♭ A = C13); without one it is a 6th (C6, C6/9, Cm6).
- **Alterations:** ♭9, ♯9, ♯11 and ♭13 are named (C7♯9, Cmaj7♯11, C13♭9); C E G♯ is Caug, and diminished and
  half-diminished chords have their own names.
- **No 3rd:** a chord without its 3rd shows "(no3)". The key decides which third the rest of the page assumes:
  Cadd9 in C major, Cmadd9 in C minor.
- **The root:** the bass is the root unless another reading clearly explains the notes better. E2 C3 G3 is C/E; C3 E3
  A3 D4 is C6/9, not Am(add11)/C.

**The right hand:** notes struck *together* with the left hand's chord, within about an eighth of a second, count as
its colours (C7 in the left hand + A4 = C13). A melody played after the chord does not rename it. The unit tests hold
the namer to 38 voicings (`client/test/keys.test.js`). Rootless voicings (E3 B♭3 D4 for C9) cannot be named without
their root and read as what they are on their own.

**What the keys make:** the band above the keyboard names the chord the ghost keys would make, big and at the left,
using the same namer, so it matches what the centre will show once you get there. With the fingers you have, that can
be simpler than the path's name: the Fmaj9 path with three fingers plays Fmaj7/A, and each path says so ("keys:
Fmaj7/A").

## Hosting it (Netlify)

`netlify.toml` builds only this page: import the repository in Netlify, pick the branch, keep the settings from the
file (build `node scripts/keys-standalone.mjs --out netlify/index.html`, publish `netlify`), and deploy. The site is the
one page at its root, over HTTPS, with a header that allows Web MIDI. Any other static host works the same way:
`npm ci`, then that build command, then serve the `netlify/` folder.

## Connecting the keyboard

1. Plug the keyboard in by USB (or a USB-MIDI interface) **before** pressing *Connect*.
2. Press **Connect MIDI keyboard** at the top and allow MIDI devices when the browser asks.
3. The pill turns green and shows the keyboard's name. More than one input? Choose one under *Settings → MIDI keyboard*.

| Browser | Web MIDI |
|---|---|
| Chrome, Edge, Opera | yes (asks once per site) |
| Brave | yes: allow *MIDI device control* for the site (shield or site settings) if it does not ask |
| Firefox | yes, after its permission prompt |
| Safari (macOS, iOS) | **no**: Safari has no Web MIDI. Play with the computer keyboard or the mouse, or use another browser |

Web MIDI needs a secure page: `https://…`, `http://localhost` / `127.0.0.1` (the studio on your computer), or a file
opened from disk. Inside an embedded frame (an artifact preview, for example) the browser may refuse MIDI. The page
says so; open it on its own there.

Without a keyboard: **A W S E D F T G Y H U J K O L P** play an octave and a half, **Z / X** move the octave, **space**
is the sustain pedal, and the drawn keys can be clicked or touched. With *Clicks hold notes*, chords can be built one
click at a time.

## What it listens to

- **Hands**: *the lowest notes (auto)*, *everything below a split* (a note you choose), or *all notes* (two-hand chords).
  In auto mode a wide gap with three or more notes above it is the right hand coming in low.
- **Chord from**: the left hand only, or the left hand with the right helping when the left plays one or two notes (a
  bass note, or a root and seventh, `C7` as a shell). This is the default. Or both hands.
- **Key**: the notes played, weighted by how long they sound (the left hand more), fade over the *memory*. A new key
  has to lead for about two seconds before the page follows it, so one borrowed chord does not switch it. *Forget what
  was played* starts over.
- **Sustain pedal** (CC 64) holds notes. Velocity-0 note-ons count as note-offs, as many keyboards send them.

## The paths

The next chords come from the studio's harmony engine (`packages/core/src/chordflow.js`: `suggestNext`, and
`substitutions` for tritone substitutes and approach chords). They are ranked by how tonal music usually moves, and
then one of each mood is picked before a second of any. Each path is **voiced from the notes under your left hand
now**:
- every permutation of the chord's root, third, seventh and colour tones is tried against your notes;
- the one that moves least is kept, with fewer moving fingers preferred, inversions allowed (C → F/C moves E→F and
  G→A), mud low down avoided, and the root required so the page can recognise the chord when you get there.

The paths stay after you let go, voiced from the last full chord. *Chord colour* chooses triads, sevenths or 9ths and
beyond, or follows what you play.

## Where you come from (the last three chords)

The paths are chosen for the phrase, not only for the chord under your hands. The current chord and the two before it
are read together (`client/src/keys/context.js`); each finding points at chords, with a reason:

| Finding | Points at | Example |
|---|---|---|
| a known progression (the 82 in the library) matches the last three (or two) chords | its next chord | Am7 › Dm7 › G7 is the jazz turnaround: Cmaj7 |
| a cadence: a dominant, more so after a predominant | home, and the deceptive vi | ii–V wants to resolve home |
| a secondary dominant | the chord it belongs to | A7 after Cmaj7 points at Dm7 |
| roots falling in fifths | the next fifth down | Em7 › A7 › Dm7: G7 |
| the bass walking two steps the same way | the next step, as a root or as a slash chord | C › C/B › Am: G, or the chord with that step as its third in the bass |
| a loop (A B A) | its other half | C › F › C: F |
| just resolved home | a new phrase (IV, vi, ii) | |
| the chord you just left | a little less likely, unless the phrase loops | |

These reasons are added to the harmony engine's own ranking, and reasons that agree add up (each counting half as
much as the one before). They can lift a chord well above the engine's own ranking, but by a capped amount. The best
path for the phrase is drawn in the middle and shown on the keys; among near-equals, the one that moves fewer fingers
wins. A path chosen this way says so with **◆** and its reason. Under the chord, *coming from* shows the three chords,
their functions (T rest, S move away, D tension) and the motion or progression they make.
*Settings → Paths → Choose paths from the last 3 chords* switches this off.

## Feeling, variety and surprises

Choose a **feeling** at the top: Free, Happy, Dreamy, Melancholic, Dark, Mysterious, Epic or Jazzy
(`client/src/keys/feelings.js`). A feeling does not pick chords by itself; it tilts the ranking in three ways:
- **degrees in the key:** happy likes I, IV, V, the Lydian II and the ♭VII lift; melancholic likes vi, iii and the
  minor iv;
- **kinds of chord:** major, minor, dominant, diminished, suspended, augmented;
- **root motion:** a fifth down for jazzy, a major third for dreamy and mysterious, a semitone or tritone for dark.

Degrees a feeling rejects (the Neapolitan ♭II when happy, a major I when dark) are left out unless the phrase itself
strongly asks for them.

It also **colours** the chords: add9 and 6 for happy; maj7, maj9 and maj7♯11 for dreamy; m9 and madd9 for
melancholic; 9, 13 and 7♭9 for jazzy. A colour never brings notes from outside the key into a chord that was inside it.

Each feeling has a few **surprises**, deliberate moves writers use for that feeling, each with its reason:
- happy: the Lydian II, the ♭VII lift, a major third up, the gospel I7, the key-change lift;
- dreamy: ♭VImaj7, IVmaj7♯11, a mediant drift down, a suspended hover;
- dark: the Neapolitan, a tritone away, sinking a semitone;
- jazzy: tritone substitute, backdoor ♭VII9, a ii–V to a new place, a Coltrane turn.

One surprise is drawn among the paths, marked **★**.

**Variety** (Settings → Paths, 60 % by default) makes it feel new: every new chord, and every visit, draws afresh among
the good candidates, always within the feeling and what the last three chords ask for. A chord you just played, or that
was just shown first, ranks a little lower. Holding a chord does not change the draw. At 0 % the same chords always give
the same paths.

## Now, next, then — and what to improvise with

Above the chord is the key; under it is the scale to improvise with over it, and its notes (`client/src/keys/scales.js`,
chord-scale theory):
- by degree: ii Dorian, iii Phrygian, IV Lydian, V Mixolydian, vi Aeolian, vii Locrian;
- dominants by where they go: Mixolydian into major, Phrygian dominant into minor, Lydian dominant for tritone subs and
  backdoor dominants, Altered or diminished for altered dominants;
- borrowed and chromatic major chords on Lydian.

On the right, like the next pieces in Tetris, **NOW → NEXT → THEN**, fading as they get further away: the chord in
focus on the keys, and the chord the paths would choose after it, each with its scale. Play something else and all of
it is read again. On the keyboard, blue dots mark the scale now and rings mark the notes the next scale adds.

## Chords & Scales (the second tab)

A path of 27 lessons, from the very first scale to progressions. The keyboard stays on screen and shows what to play:
- in a scale, the next note glows and the scale's notes have dots;
- in a chord, its keys show as ghost keys;
- in a progression, the next chord's keys show, with an arrow on each key that moves and an outline on the keys that
  stay.

You can play on a MIDI keyboard, the computer keys or with the mouse. Turn off **Show me the keys** to test
yourself.

**The key and mode** at the top apply to every lesson marked "in …". You can choose:
- the seven Greek modes;
- harmonic and melodic minor;
- major and minor pentatonic;
- blues.

**The mode card** on the right shows:
- the mode's notes, spelled one letter per degree (D♭ minor is written as C♯ minor);
- its steps (W H W W W H W);
- what it is, compared with major or minor;
- its colour note (the ♯4 of Lydian, the 6 of Dorian);
- how it feels;
- where it sits from bright to dark;
- its seven chords with numerals. Click a chord to hear it.

**The lessons:**
- **Scales:**
  - the C major scale;
  - major scales on G, F, D and B♭;
  - natural minor;
  - harmonic and melodic minor.
- **Modes:**
  - the modes of C major (the white keys from each note);
  - all seven modes from one note, from the brightest to the darkest;
  - pentatonics and blues;
  - your own key and mode.
- **Chords:**
  - major triads, then minor triads, then both on all 12 roots;
  - the chords of your key;
  - diminished and augmented;
  - suspended chords;
  - inversions (the lowest note must be the one asked for);
  - seventh chords, then the sevenths of your key;
  - sixths and added ninths;
  - ninths;
  - 11ths, 13ths and ♯11.

  A chord counts in any voicing and any octave. The 5th may be left out of chords with four or more notes. A wrong
  chord gets an answer that says which notes are missing and which do not belong.
- **Progressions:**
  - I–IV–V–I;
  - **Move one key: triads** and **Move one key: sevenths**: a new chain each time, inside your mode. Every chord is
    one key away from the last one, a half or a whole step.
  - line clichés;
  - P, L and R: the neo-Riemannian moves that keep two notes;
  - ii–V–I;
  - the progression library filtered to your mode.

  The progressions are voiced by the same voice leading as the live paths. **Exact keys** asks for the voicing shown
  (in any octave). Each chord card names the scale to improvise with over it.

The page keeps a ✓ on each finished lesson and remembers your key, mode and lesson in the browser.

## Rhythm (the third tab)

The **Rhythm** tab at the top of the page is for reading and hearing rhythm. It has no pitches, only note values.
- **Time signature:** 4/4 by default. Also 3/4, 2/4, 5/4, 2/2, 6/8, 9/8, 12/8, 5/8 (2+3) and 7/8 (2+2+3).
- **Tempo:** counts the meter's beat. That is a quarter in x/4, a half in 2/2, a dotted quarter in 6/8, 9/8 and 12/8,
  and an eighth in 5/8 and 7/8.
- **Metronome:** turns on and off. It clicks high on 1 and lower on the other beats. In 5/8 and 7/8 it also gives a
  soft click on the eighths inside each group.
- **Count-in:** an optional bar of clicks before the rhythm starts.
- **Loop.**
- **Level:**
  1. redonda, blanca, negra;
  2. adds corcheas and the quarter rest;
  3. adds semicorcheas, dotted values and the eighth rest;
  4. adds tresillos and syncopation.

The bar plays on the audio clock while you watch it. A playhead moves across the bar, the sounding note lights up,
the beat lights blink, and the counting is written under the notes:
- "1 e & a" for sixteenths;
- "1 & a" for eighths in compound time;
- "1 trip let" for triplets;
- rests are counted in brackets.

Each note sounds as a wooden attack plus a soft tone that holds for the note's length. That way a whole note and a
quarter note followed by rests sound different.

There are three modes:
- **Learn the values:** a card for each value, rest, dotted value and the triplet, with its Spanish and English name
  and how many beats it lasts. Click a card to see a bar of it big, hear it and count it.
- **Listen & choose:** hear a bar (the notes stay hidden), then pick it from four. The three wrong answers are
  look-alikes: the same bar with one beat changed, and one other bar.
- **Listen & write:** hear a bar, then write it from a palette of values. The palette has a dotted toggle, a rest
  toggle, a triplet button, Undo, Clear, and "Hear what I wrote". Check marks each note green or red by where it
  starts, and shows the bar you heard, counted.

The page keeps a score and a streak for each exercise. The settings are remembered in the browser.

## Settings and modules

- **Paths**: how many (3–6), which moods, labels on or off, hear a path when you point at it.
- **Keyboard**: 25 / 37 / 49 / 61 / 76 / 88 keys, zoom (+ / −, Ctrl + wheel), move (◀ ▶, Shift + wheel), note names,
  dots on the notes of the key, and following your hands when you play outside the view.
- **Sound**: a built-in electric piano, for a controller without speakers or to hear a path. Turn it off when the
  keyboard has its own sound.
- **Path of played chords**, with its numerals and the progression it makes (`ii-V-I`).
- **Practice a progression**: any of the 82 progressions in the library, in the detected key or one you choose. The next
  chord is the path in focus, voiced from your hand; play it to move on. It counts chords and a streak.
- **Metronome** with tap tempo, and a **MIDI monitor** that shows what the keyboard sends.

Settings are kept in the browser (`localStorage`).

## For developers

`client/keys.html` + `client/src/keys/`:
- `engine.js`: hands, chord reading, key, paths and voicings; no DOM, tested in `client/test/keys.test.js`;
- `input.js`: Web MIDI and the computer keyboard;
- `sound.js`: the built-in piano;
- `draw.js`: the two canvases;
- `main.js`: settings, modules and the Harmony | Chords & Scales | Rhythm tabs;
- `learn/`: `model.js` (scales and modes, chord spelling, the chords of a mode, checks, one-key chains, P/L/R walks,
  the library in a mode, the 27 lessons; tested in `client/test/learn.test.js`) and `ui.js` (the tab, and what the
  keyboard shows during a lesson);
- `rhythm/`: `model.js` (values, meters, seeded bars, look-alike wrong answers, checking, counting; tested in
  `client/test/rhythm.test.js`), `notation.js` (one bar as SVG), `player.js` (plays a bar on the audio clock), `ui.js` (the tab).

Vite builds it as a second page of the studio (`rollupOptions.input`). `npm run keys:file` (`scripts/keys-standalone.mjs`)
bundles it with esbuild into one HTML file, `client/dist/ggs-keys.html`; `--fragment` writes the page without its
`<html>` wrapper. The browser test is `e2e/keys.spec.js`: a pretend Web MIDI input against the real server.
