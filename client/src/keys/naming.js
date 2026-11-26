// Naming a chord the way a pianist hears it: from the bass up, by register and in the key.
//  - a 2nd an octave or more above the bass is a 9th (C3 G3 D4 = Cadd9 with no 3rd), within the octave it is a sus2;
//  - a 4th with a 3rd is an 11th, without one a sus4; a 6th with a seventh is a 13th;
//  - with no 3rd, the key says which one is meant (Cadd9 in C major, Cmadd9 in C minor) for everything that reads
//    the chord after (paths, scales, numerals); the name shows "(no3)";
//  - the bass is the root unless another root explains the notes clearly better (E2 C3 G3 = C/E, C3 E3 A3 D4 = C6/9
//    not Am(add11)/C).
// → { name: what the page shows, symbol: a name the harmony engine reads (readChord), root, bass, quality, pcs }
import { readChord } from '../../../packages/core/src/harmony.js';

const mod12 = (n) => ((n % 12) + 12) % 12;

/** Name the chord a set of MIDI notes makes. notes: sorted ascending. key: { pcs: Set } (the key's notes). */
export function nameChord(notes, { spell, keyPcs = null }) {
  const pcs = [...new Set(notes.map(mod12))];
  const bassNote = notes[0];
  const bass = mod12(bassNote);
  let best = null;
  for (const root of pcs) {
    const r = readFrom(root, notes, bassNote, keyPcs);
    if (!r) continue;
    let score = r.score;
    if (root === bass) score += 3;
    else if (r.bassRole) score += r.bassRole; // an inversion: the bass is the chord's 3rd, 5th or 7th
    if (!best || score > best.score + 1e-9) best = { ...r, root, score };
  }
  if (!best) return null;
  const slash = best.root === bass ? '' : `/${spell[bass]}`;
  const name = `${spell[best.root]}${best.display}${slash}`;
  // the symbol the harmony engine reads: the same chord, or the closest it knows (a no-3rd chord with the key's third)
  let symbol = null;
  for (const q of best.symbols) {
    const candidate = `${spell[best.root]}${q}${slash}`;
    try { readChord(candidate); symbol = candidate; break; } catch { /* try a plainer one */ }
  }
  if (!symbol) symbol = `${spell[best.root]}${slash}`;
  const quality = (() => { try { return readChord(symbol).quality; } catch { return ''; } })();
  return { name, symbol, root: best.root, bass, quality, pcs, noThird: best.noThird };
}

/** Read the notes with `root` as the chord's root: its quality and extensions, and how well that explains them. */
function readFrom(root, notes, bassNote, keyPcs) {
  const has = new Set(notes.map((n) => mod12(n - root)));
  // how far above the bass each interval first sounds: a 2nd within the octave is a sus2, above it a 9th
  const lowest = (iv) => Math.min(...notes.filter((n) => mod12(n - root) === iv).map((n) => n - bassNote));
  const H = (iv) => has.has(iv);
  let score = 0; let display = ''; const symbols = [];
  const third = H(4) ? 'M' : H(3) ? 'm' : null;
  const seventh = H(11) ? 'M7' : H(10) ? '7' : null;
  const explained = new Set([0]);
  const explain = (...ivs) => ivs.forEach((i) => explained.add(i));

  if (third === 'm' && H(6) && !H(7)) { // diminished family
    explain(3, 6);
    if (H(9) && !H(10)) { display = 'dim7'; explain(9); } else if (H(10)) { display = 'm7b5'; explain(10); } else display = 'dim';
    if (H(2)) { display += '(9)'; explain(2); }
    symbols.push(display.replace('(9)', ''), 'dim');
    score += 2;
  } else if (third === 'M' && H(8) && !H(7) && !H(9)) { // augmented family
    explain(4, 8);
    display = seventh === '7' ? '7#5' : seventh === 'M7' ? 'maj7#5' : 'aug';
    if (seventh) explain(seventh === '7' ? 10 : 11);
    symbols.push(display, 'aug');
    score += 2;
  } else if (third) {
    explain(third === 'M' ? 4 : 3);
    score += 2;
    if (H(7)) { explain(7); score += 1; }
    const m = third === 'm' ? 'm' : '';
    const nine = H(2); const b9 = H(1); const s9 = third === 'M' && H(3);
    const eleven = H(5); const s11 = H(6) && (H(7) || seventh); const thirteen = H(9); const b13 = H(8) && (seventh || H(7));
    const alt = [];
    if (seventh) {
      explain(seventh === 'M7' ? 11 : 10); score += 1;
      let core = third === 'm' ? (seventh === 'M7' ? 'mMaj' : 'm') : (seventh === 'M7' ? 'maj' : '');
      let num = 7;
      if (nine) { explain(2); num = 9; }
      if (eleven && (third === 'm' || !thirteen)) { explain(5); num = third === 'm' || seventh === '7' ? 11 : num; if (third === 'M' && seventh === 'M7') alt.push('11'); }
      if (thirteen) { explain(9); num = 13; }
      if (b9) { explain(1); alt.push('b9'); }
      if (s9) { explain(3); alt.push('#9'); }
      if (s11) { explain(6); alt.push('#11'); }
      if (b13) { explain(8); alt.push('b13'); }
      if (third === 'M' && seventh === '7' && num === 11 && !thirteen) { core = ''; }
      display = `${core}${num}${alt.join('')}`;
      const plain = `${core}${num}`;
      symbols.push(display, `${core}${num}${alt.slice(0, 1).join('')}`, plain, `${core}${num > 9 ? 9 : num}`, `${core}7`, m);
      score += 0.3 * (nine + thirteen + eleven) - 0.4 * alt.length;
    } else if (thirteen) { // a 6th chord
      explain(9); score += 1;
      if (nine) { explain(2); display = `${m}6/9`; } else display = `${m}6`;
      if (eleven && third === 'm') { explain(5); display += 'add11'; }
      symbols.push(display, `${m}6`, m);
    } else {
      const add = [];
      if (nine) { explain(2); add.push('add9'); }
      if (b9) { explain(1); add.push('addb9'); }
      if (s9) { explain(3); add.push('add#9'); }
      if (eleven) { explain(5); add.push('add11'); }
      if (s11) { explain(6); add.push('add#11'); }
      display = add.length ? `${m}(${add.join(',').replace(/add/g, '')})` : m;
      if (add.length === 1 && add[0] === 'add9') display = `${m}add9`;
      if (add.length === 1 && add[0] === 'add11') display = m ? 'm(add11)' : 'add11';
      symbols.push(display, `${m}${add[0] || ''}`, m);
      score -= 0.25 * Math.max(0, add.length - 1);
    }
  } else {
    // no third: suspended, or a chord with its third left out
    const four = H(5); const two = H(2);
    if (H(7)) { explain(7); score += 0.5; }
    const implied = keyPcs && keyPcs.has(mod12(root + 3)) && !keyPcs.has(mod12(root + 4)) ? 'm' : '';
    if (four) {
      explain(5);
      display = seventh === '7' ? (two ? '9sus4' : '7sus4') : seventh === 'M7' ? 'maj7sus4' : two && lowest(2) >= 12 ? 'sus4add9' : 'sus4';
      if (seventh) explain(seventh === 'M7' ? 11 : 10);
      if (two) explain(2);
      if (H(9) && seventh === '7') { explain(9); display = '13sus4'; }
      symbols.push(display, seventh === '7' ? '7sus4' : 'sus4');
      score += 1.6;
    } else if (two) {
      explain(2);
      const ninth = lowest(2) >= 12; // a 9th, not a 2nd: the chord with its 3rd left out
      if (seventh) {
        explain(seventh === 'M7' ? 11 : 10);
        display = `${seventh === 'M7' ? 'maj9' : '9'}(no3)`;
        symbols.push(`${implied}${seventh === 'M7' ? (implied ? 'Maj9' : 'maj9') : '9'}`, `${implied}${seventh === 'M7' ? 'maj7' : '7'}`);
        score += 1.4;
      } else if (ninth) {
        display = H(9) ? '6/9(no3)' : 'add9(no3)';
        if (H(9)) explain(9);
        symbols.push(H(9) ? `${implied}6/9` : `${implied}add9`, implied || '');
        // the open 5ths-and-9ths sound of a pianist's left hand: strong when it stands on its root
        score += 2.2;
      } else {
        display = seventh ? '7sus2' : 'sus2';
        symbols.push(display, 'sus2');
        score += 1.5;
      }
    } else if (seventh) {
      explain(seventh === 'M7' ? 11 : 10);
      display = seventh === 'M7' ? 'maj7(no3)' : '7(no3)';
      symbols.push(`${implied}${seventh === 'M7' ? (implied ? 'Maj7' : 'maj7') : '7'}`);
      score += 1;
    } else if (H(7)) {
      display = '5'; symbols.push('5'); score += 0.5;
    } else return null;
    if (H(9) && !explained.has(9) && seventh) { explain(9); display = display.replace('9', '13'); }
  }
  // notes this reading leaves unexplained count against it
  const unexplained = [...has].filter((i) => !explained.has(i)).length;
  score -= 1.5 * unexplained;
  // as an inversion, how natural the bass is: its 3rd or 5th (a little less for the 7th)
  const bi = mod12(bassNote - root);
  // (an inversion that also lacks its 5th is a weaker reading: Am11/C without E is more likely C with colours)
  const bassRole = (bi === 4 || bi === 3 ? 2.5 : bi === 7 ? 2.2 : bi === 10 || bi === 11 ? 1.2 : 0) - (H(7) ? 0 : 0.8);
  return { display, symbols, score, bassRole, noThird: !third };
}
