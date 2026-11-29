// Rhythm notation drawn as SVG on a one-line (percussion) staff: note heads, stems, flags, beams by beat, dots,
// triplet brackets, every rest, the time signature, and the counting under each note. Notes stand where they fall in
// the bar (proportional spacing), so what is seen is what is heard.
import { METERS, barTicks, onsets, counts as countOf } from './model.js';

const COL = { ink: 'var(--ink, #f2ead8)', dim: 'var(--dim, #8d8a80)', hot: 'var(--left, #ffa64a)', good: '#7fd6a3', bad: '#ff7a6b', line: 'rgba(200,210,255,0.35)' };

/**
 * els: the bar's elements · meterId · opts: { width, height, highlight (index), marks ([true|false]), showCounts,
 * showTime (the time signature), ghost (true: the rest of the bar is still to be written) }
 * → { svg, xAt(tick), left, right }
 */
export function renderBar(els, meterId, opts = {}) {
  const m = METERS[meterId];
  const W = opts.width || 640; const H = opts.height || 150;
  const showTime = opts.showTime !== false; const showCounts = opts.showCounts !== false;
  const staffY = Math.round(H * (showCounts ? 0.58 : 0.66));
  const left = showTime ? 58 : 18; const right = W - 18;
  const bar = barTicks(m);
  const usable = right - left - 16;
  const xAt = (t) => left + 10 + (usable * t) / bar;
  const starts = onsets(els);
  const stemLen = Math.max(30, H * 0.26);
  const topY = staffY - stemLen;
  const parts = [];
  const colorOf = (i) => (opts.marks ? (opts.marks[i] ? COL.good : COL.bad) : i === opts.highlight ? COL.hot : COL.ink);

  // staff line, bar lines, time signature
  parts.push(`<line x1="${left - 6}" y1="${staffY}" x2="${right}" y2="${staffY}" stroke="${COL.line}" stroke-width="1.2"/>`);
  parts.push(`<line x1="${right}" y1="${staffY - 18}" x2="${right}" y2="${staffY + 18}" stroke="${COL.dim}" stroke-width="1.6"/>`);
  if (showTime) {
    parts.push(`<text x="30" y="${staffY - 4}" text-anchor="middle" font-size="26" font-weight="700" fill="${COL.ink}" font-family="Georgia, 'Times New Roman', serif">${m.num}</text>`);
    parts.push(`<text x="30" y="${staffY + 22}" text-anchor="middle" font-size="26" font-weight="700" fill="${COL.ink}" font-family="Georgia, 'Times New Roman', serif">${m.den}</text>`);
  }
  // beat guides: a faint tick at each counted beat
  let acc = 0;
  for (const g of m.groups) { parts.push(`<line x1="${xAt(acc)}" y1="${staffY + 6}" x2="${xAt(acc)}" y2="${staffY + 12}" stroke="${COL.dim}" stroke-width="1" opacity="0.6"/>`); acc += g; }

  // which notes are beamed together: eighths and smaller in a row, inside one beat
  const beatLen = m.beamGroup || null;
  const groupOf = (t) => {
    if (beatLen) return Math.floor(t / beatLen);
    let a = 0; for (let i = 0; i < m.groups.length; i++) { a += m.groups[i]; if (t < a) return i; }
    return m.groups.length - 1;
  };
  const beamable = (e) => !e.rest && (e.base === 'e' || e.base === 's');
  const runs = []; let run = [];
  els.forEach((e, i) => {
    const prev = run.length ? els[run[run.length - 1]] : null;
    const same = prev && groupOf(starts[i]) === groupOf(starts[run[0]]) && (!!e.tuplet === !!prev.tuplet);
    if (beamable(e) && (!run.length || same)) run.push(i);
    else { if (run.length) runs.push(run); run = beamable(e) ? [i] : []; }
  });
  if (run.length) runs.push(run);
  const beamed = new Set(runs.filter((r) => r.length >= 2).flat());

  // notes and rests
  els.forEach((e, i) => {
    const x = xAt(starts[i]); const c = colorOf(i);
    if (e.rest) { parts.push(restSvg(e, x, staffY, c)); return; }
    const open = e.base === 'w' || e.base === 'h';
    parts.push(`<ellipse cx="${x}" cy="${staffY}" rx="7.6" ry="5.4" transform="rotate(-22 ${x} ${staffY})" fill="${open ? 'none' : c}" stroke="${c}" stroke-width="${open ? 2.2 : 1}"/>`);
    if (e.base !== 'w') parts.push(`<line x1="${x + 6.6}" y1="${staffY - 2}" x2="${x + 6.6}" y2="${topY}" stroke="${c}" stroke-width="1.8"/>`);
    if (e.dots) parts.push(`<circle cx="${x + 15}" cy="${staffY - 3}" r="2.6" fill="${c}"/>`);
    if (!beamed.has(i) && (e.base === 'e' || e.base === 's')) {
      for (let f = 0; f < (e.base === 's' ? 2 : 1); f++) {
        const y = topY + f * 8; const sx = x + 6.6;
        parts.push(`<path d="M${sx} ${y} C ${sx + 2} ${y + 8}, ${sx + 13} ${y + 10}, ${sx + 9} ${y + 22}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`);
      }
    }
  });
  // beams: the primary for every run, a second one between sixteenths (a stub for a lone one)
  for (const r of runs) {
    if (r.length < 2) continue;
    const xs = r.map((i) => xAt(starts[i]) + 6.6);
    const c = r.some((i) => i === opts.highlight) && !opts.marks ? COL.hot : opts.marks ? (r.every((i) => opts.marks[i]) ? COL.good : COL.bad) : COL.ink;
    parts.push(`<rect x="${xs[0] - 0.9}" y="${topY}" width="${xs[xs.length - 1] - xs[0] + 1.8}" height="5" fill="${c}"/>`);
    r.forEach((i, k) => {
      if (els[i].base !== 's') return;
      const nextS = k + 1 < r.length && els[r[k + 1]].base === 's';
      const prevS = k > 0 && els[r[k - 1]].base === 's';
      if (nextS) parts.push(`<rect x="${xs[k] - 0.9}" y="${topY + 8}" width="${xs[k + 1] - xs[k] + 1.8}" height="5" fill="${c}"/>`);
      else if (!prevS) { const dir = k === 0 ? 1 : -1; const len = 11; parts.push(`<rect x="${dir > 0 ? xs[k] - 0.9 : xs[k] - len}" y="${topY + 8}" width="${len + 0.9}" height="5" fill="${c}"/>`); }
    });
  }
  // triplet brackets
  const tuplets = new Map();
  els.forEach((e, i) => { if (e.tuplet) { const l = tuplets.get(e.tuplet.id) || []; l.push(i); tuplets.set(e.tuplet.id, l); } });
  for (const idx of tuplets.values()) {
    const x0 = xAt(starts[idx[0]]) + 2; const x1 = xAt(starts[idx[idx.length - 1]]) + 10; const y = topY - 12; const mid = (x0 + x1) / 2;
    parts.push(`<path d="M${x0} ${y + 6} V${y} H${mid - 8} M${mid + 8} ${y} H${x1} V${y + 6}" fill="none" stroke="${COL.dim}" stroke-width="1.2"/>`);
    parts.push(`<text x="${mid}" y="${y + 4}" text-anchor="middle" font-size="13" font-style="italic" font-weight="700" fill="${COL.dim}" font-family="Georgia, serif">3</text>`);
  }
  // the rest of the bar, still to be written
  if (opts.ghost) {
    const done = starts.length ? starts[starts.length - 1] + els[els.length - 1].ticks : 0;
    if (done < bar) parts.push(`<rect x="${xAt(done) - 6}" y="${staffY - stemLen - 6}" width="${right - 8 - xAt(done) + 6}" height="${stemLen + 22}" rx="8" fill="rgba(255,166,74,0.06)" stroke="rgba(255,166,74,0.45)" stroke-dasharray="5 4"/>`);
  }
  // counting under the notes
  if (showCounts) {
    const words = countOf(els, meterId);
    els.forEach((e, i) => {
      const beat = /^\d+$/.test(words[i]);
      parts.push(`<text x="${xAt(starts[i]) + 2}" y="${staffY + 36}" text-anchor="middle" font-size="${beat ? 15 : 12}" font-weight="${beat ? 700 : 400}" fill="${i === opts.highlight ? COL.hot : e.rest ? COL.dim : COL.ink}" opacity="${e.rest ? 0.55 : 0.9}" font-family="Inter, system-ui, sans-serif">${e.rest ? `(${words[i]})` : words[i]}</text>`);
    });
  }
  const svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${els.length} notes and rests in ${meterId}">${parts.join('')}</svg>`;
  return { svg, xAt, left, right, staffY, topY };
}

function restSvg(e, x, y, c) {
  const dot = e.dots ? `<circle cx="${x + 14}" cy="${y - 4}" r="2.6" fill="${c}"/>` : '';
  switch (e.base) {
    case 'w': return `<rect x="${x - 8}" y="${y}" width="16" height="6" fill="${c}"/>${dot}`;
    case 'h': return `<rect x="${x - 8}" y="${y - 6}" width="16" height="6" fill="${c}"/>${dot}`;
    case 'q': return `<path d="M${x - 2} ${y - 18} L${x + 5} ${y - 9} L${x - 2} ${y - 2} L${x + 5} ${y + 6} C ${x - 4} ${y + 3}, ${x - 6} ${y + 11}, ${x + 1} ${y + 15}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>${dot}`;
    default: {
      const n = e.base === 's' ? 2 : 1;
      let p = `<line x1="${x + 5}" y1="${y - 12}" x2="${x - 2}" y2="${y + 12}" stroke="${c}" stroke-width="2"/>`;
      for (let k = 0; k < n; k++) {
        const cy = y - 9 + k * 9; const tx = x + 5 - k * 2.6;
        p += `<circle cx="${tx - 7}" cy="${cy}" r="3.2" fill="${c}"/><path d="M${tx - 7} ${cy + 1} Q ${tx - 2} ${cy + 3}, ${tx} ${cy - 3}" fill="none" stroke="${c}" stroke-width="1.8"/>`;
      }
      return p + dot;
    }
  }
}
