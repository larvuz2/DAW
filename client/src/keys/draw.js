// GGS Keys — the pictures. Two canvases: the chord map (what you play, big in the middle, and the paths it could take,
// drawn as living lines out to the chords at their ends) and the keyboard (what is pressed, the left hand and the right
// in their own colours, and the chord in focus as ghost keys: which notes to move, and where to).
import { MOODS, degreeName } from './engine.js';

const TAU = Math.PI * 2;
const C = {
  bg0: '#070912', bg1: '#0d1224', ink: '#f2ead8', dim: '#8d8a80', faint: 'rgba(200,210,255,0.08)',
  left: '#ffa64a', right: '#9fd0ff', pedal: '#c9a26e', white: '#d9d5cc', whiteHi: '#efebe2', black: '#14161c', blackHi: '#262a33'
};
const SANS = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const MONO = '"JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a)).toFixed(3)})`; };
const ease = (u) => { const x = Math.max(0, Math.min(1, u)); return x * x * (3 - 2 * x); };
const isBlack = (k) => [1, 3, 6, 8, 10].includes(((k % 12) + 12) % 12);

function fit(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width * dpr)); const h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, W: r.width, H: r.height };
}

// ------------------------------------------------------------------------------------------------ the chord map
export function createMap(canvas) {
  const hits = []; // [{ x, y, w, h, index }]
  const anim = { name: '', since: 0, prevName: '', taken: null, takenAt: 0, lastVersion: -1 };

  function draw(st, ui, now) {
    const { g, W, H } = fit(canvas);
    const t = now / 1000;
    // the night, and a glow that breathes with what sounds
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, C.bg0); bg.addColorStop(1, C.bg1);
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const cx = W / 2; const cy = Math.min(H * 0.62, H - 150);
    const lit = st.live ? 1 : 0.55;
    const halo = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.55);
    halo.addColorStop(0, `rgba(255,150,60,${(0.06 + 0.06 * lit + 0.02 * Math.sin(t * 1.3)).toFixed(3)})`); halo.addColorStop(1, 'rgba(255,150,60,0)');
    g.fillStyle = halo; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) { // dust in the air
      const r = (i * 7919) % 1000 / 1000; const q = (i * 104729) % 1000 / 1000;
      const x = ((r * W + t * (4 + 6 * q)) % (W + 40)) - 20; const y = (q * H + Math.sin(t * 0.3 + i) * 8);
      g.fillStyle = `rgba(255,220,170,${(0.03 + 0.05 * Math.sin(t * (0.5 + q) + i) ** 2).toFixed(3)})`;
      g.beginPath(); g.arc(x, y, 0.6 + q * 1.4, 0, TAU); g.fill();
    }
    hits.length = 0;
    const cur = st.current;
    if (!cur) {
      g.textAlign = 'center'; g.fillStyle = hexA(C.ink, 0.85); g.font = `300 ${Math.min(54, W / 12)}px ${SANS}`;
      g.fillText('Play a chord', cx, cy - 10);
      g.font = `400 14px ${SANS}`; g.fillStyle = C.dim;
      g.fillText('the lowest notes are your left hand: they name the chord · the rest is melody', cx, cy + 22);
      g.fillText(ui.inputHint, cx, cy + 44);
      return;
    }
    const curLabel = cur.label || cur.name;
    if (curLabel !== anim.name) {
      anim.prevName = anim.name; anim.name = curLabel; anim.since = now;
      const hit = ui.lastSuggestions?.find((x) => x.name === cur.name || (x.chord && x.chord.root === cur.root && x.chord.quality === cur.quality));
      if (hit) { anim.taken = hit; anim.takenAt = now; }
    }
    const since = (now - anim.since) / 1000;

    // ---- the paths: lines out to each next chord, the nearest one first
    const list = ui.showPaths ? st.suggestions : [];
    const n = list.length;
    const narrow = W < 700; const sc = narrow ? Math.max(0.62, W / 700) : 1;
    const rx = Math.min(W * 0.4, 560); const ry = Math.min(cy - 70, 300);
    const nodes = list.map((sg, i) => {
      const a = n === 1 ? -Math.PI / 2 : -Math.PI + (Math.PI * (i + 0.5)) / n; // left to right over the top
      const order = [2, 1, 3, 0, 4, 5]; // the nearest path stays in the middle
      const slot = n <= 1 ? 0 : order.indexOf(i) >= 0 && order.indexOf(i) < n ? order.indexOf(i) : i;
      void slot;
      return { sg, i, x: cx + Math.cos(a) * rx, y: cy - 30 + Math.sin(a) * ry * (narrow ? 0.75 : 0.95) };
    });
    // the nearest path in the middle: re-seat nodes so suggestion 0 is at the top centre
    if (n > 1) {
      const seats = nodes.map((p) => ({ x: p.x, y: p.y })).sort((a, b) => a.y - b.y);
      const mid = Math.floor(n / 2);
      const orderSeats = [];
      for (let k = 0; k < n; k++) orderSeats.push(k === 0 ? mid : k % 2 ? mid - Math.ceil(k / 2) : mid + Math.ceil(k / 2));
      const byX = nodes.map((p) => ({ x: p.x, y: p.y })).sort((a, b) => a.x - b.x);
      nodes.forEach((p, k) => { const s = byX[Math.max(0, Math.min(n - 1, orderSeats[k]))]; p.x = s.x; p.y = s.y; });
      // keep every chord and its words on the screen
      for (const p of nodes) p.x = Math.max(62 * sc + 20, Math.min(W - 62 * sc - 20, p.x));
      if (narrow) nodes.forEach((p, k) => { if (k % 2) p.y += 26; });
      void seats;
    }
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const p of nodes) {
      const mood = MOODS[p.sg.mood] || MOODS.pop;
      const focus = ui.focus === p.i;
      const ease1 = Math.max(0.25, 1 - p.sg.voicing.moves.length * 0.22);
      const x0 = cx; const y0 = cy - Math.min(120, W / 7) * 0.98; // above the chord's numeral line
      const mx = (x0 + p.x) / 2; const my = Math.min(y0, p.y + 60) - 30 + Math.abs(p.x - x0) * 0.05;
      const grad = g.createLinearGradient(x0, y0, p.x, p.y);
      grad.addColorStop(0, hexA(C.left, 0.0)); grad.addColorStop(0.35, hexA(mood.color, (focus ? 0.55 : 0.28) * lit)); grad.addColorStop(1, hexA(mood.color, (focus ? 0.9 : 0.5) * lit));
      g.strokeStyle = grad; g.lineCap = 'round';
      for (const [w, a] of [[10 * ease1 + (focus ? 6 : 0), 0.12], [2.5 * ease1 + (focus ? 1.5 : 0), 1]]) {
        g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, p.x, p.y + 60); g.stroke();
      }
      g.globalAlpha = 1;
      // light travelling along the path
      const pulses = 2 + Math.round(3 * ease1);
      for (let k = 0; k < pulses; k++) {
        const u = ((t * (0.22 + 0.15 * ease1) + k / pulses + p.i * 0.13) % 1);
        const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * p.x;
        const by = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * (p.y + 60);
        const r = (focus ? 9 : 6) * Math.sin(u * Math.PI);
        const gl = g.createRadialGradient(bx, by, 0, bx, by, r * 2.4);
        gl.addColorStop(0, hexA(mood.color, 0.85 * lit)); gl.addColorStop(1, hexA(mood.color, 0));
        g.fillStyle = gl; g.beginPath(); g.arc(bx, by, r * 2.4, 0, TAU); g.fill();
      }
    }
    g.restore();
    // ---- the chords at the ends of the paths
    for (const p of nodes) {
      const sg = p.sg; const mood = MOODS[sg.mood] || MOODS.pop; const focus = ui.focus === p.i;
      const taken = anim.taken && anim.taken.name === sg.name && now - anim.takenAt < 900;
      const size = Math.round((focus ? 34 : 28) * sc);
      g.textAlign = 'center';
      const glow = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 90);
      glow.addColorStop(0, hexA(mood.color, (focus ? 0.22 : 0.1) * lit + (taken ? 0.3 : 0))); glow.addColorStop(1, hexA(mood.color, 0));
      g.fillStyle = glow; g.beginPath(); g.arc(p.x, p.y, 90, 0, TAU); g.fill();
      g.font = `${focus ? 500 : 400} ${size}px ${SANS}`; g.fillStyle = hexA(focus ? '#ffffff' : C.ink, (focus ? 1 : 0.88) * (0.6 + 0.4 * lit));
      g.fillText(sg.name, p.x, p.y);
      g.font = `400 12px ${MONO}`; g.fillStyle = hexA(mood.color, 0.95);
      g.fillText(`${sg.numeral}`, p.x, p.y + 18);
      const moves = sg.voicing.moves.map((m) => `${st.noteName(m.from)}→${st.noteName(m.to)}`).join('  ');
      g.font = `400 ${Math.round(11 * sc)}px ${MONO}`; g.fillStyle = hexA(C.ink, 0.62);
      // with the fingers you have, the chord may come out simpler than its name (Fmaj9 → Fmaj7/A): say what the keys make
      const plays = sg.voicing.label && sg.voicing.label !== sg.name ? `keys: ${sg.voicing.label} · ` : '';
      g.fillText(`${plays}${moves ? `${sg.voicing.moves.length === 1 ? 'move 1' : `move ${sg.voicing.moves.length}`}: ${moves}` : 'same notes'}`, p.x, p.y + 34);
      if (ui.showWords) {
        g.font = `500 9.5px ${SANS}`; g.fillStyle = hexA(mood.color, 0.9);
        const label = mood.label.toUpperCase().split('').join(String.fromCharCode(8202));
        g.fillText(label, p.x, p.y - size + 2);
        // a path chosen for where the phrase is going says so (◆) and why
        g.font = `${sg.context ? 500 : 400} ${Math.round(10.5 * sc)}px ${SANS}`; g.fillStyle = sg.context ? hexA('#7fd6a3', 0.85) : hexA(C.ink, 0.45);
        if (!narrow) g.fillText(sg.context ? `◆ ${sg.words}` : sg.words, p.x, p.y + 49);
      }
      const w = Math.max(120, g.measureText(sg.words).width + 20);
      hits.push({ x: p.x - w / 2, y: p.y - size - 12, w, h: size + 76, index: p.i });
    }

    // ---- the chord you play, big in the middle
    const enter = ease(since / 0.35);
    g.textAlign = 'center';
    if (anim.prevName && since < 0.3) {
      g.font = `200 ${Math.min(110, W / 7.5)}px ${SANS}`; g.fillStyle = hexA(C.ink, 0.5 * (1 - since / 0.3));
      g.fillText(anim.prevName, cx, cy - 8 * (1 + since * 20));
    }
    const ring = Math.max(0, 1 - since / 0.8);
    if (ring > 0 && st.live) {
      g.strokeStyle = hexA(C.left, 0.35 * ring); g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(cx, cy - 30, 80 + (1 - ring) * 160, 40 + (1 - ring) * 70, 0, 0, TAU); g.stroke();
    }
    // the name fits 40 % of the width, however long it is (Cadd9(no3), C13b9…)
    let big = Math.min(120, W / 7);
    g.font = `250 ${big}px ${SANS}`;
    const wide = g.measureText(curLabel).width;
    if (wide > W * 0.4) { big *= (W * 0.4) / wide; g.font = `250 ${big}px ${SANS}`; }
    g.fillStyle = hexA(st.live ? '#fff6e6' : C.ink, (0.25 + 0.75 * enter) * (st.live ? 1 : 0.6));
    g.fillText(curLabel, cx, cy + 10 * (1 - enter));
    g.font = `400 14px ${MONO}`; g.fillStyle = hexA(C.left, 0.9 * lit);
    g.fillText([`${st.key.name}`, st.numeral, cur.hint, cur.alternatives?.length ? `or ${cur.alternatives[0]}` : ''].filter(Boolean).join('  ·  '), cx, cy - big * 0.82);
    // the notes under it: the left hand (the chord) in amber, the right hand (melody) in blue with what each is
    const leftNotes = st.live ? st.left : cur.left || [];
    const rightNotes = st.live ? st.right : [];
    const chips = [...leftNotes.map((k) => ({ k, hand: 'L' })), ...rightNotes.map((k) => ({ k, hand: 'R' }))];
    const cw = 46; let x = cx - (chips.length * cw) / 2 + cw / 2;
    for (const c of chips) {
      const col = c.hand === 'L' ? C.left : C.right;
      g.fillStyle = hexA(col, 0.14 * lit); roundRect(g, x - 19, cy + 30, 38, 40, 9); g.fill();
      g.font = `500 17px ${SANS}`; g.fillStyle = hexA(col, lit); g.fillText(st.noteName(c.k), x, cy + 52);
      if (!cur.single && cur.root !== undefined) { g.font = `400 10px ${MONO}`; g.fillStyle = hexA(col, 0.7 * lit); g.fillText(degreeName(c.k, cur.root, cur.quality || ''), x, cy + 65); }
      x += cw;
    }
    // what to improvise with over it: the scale, and its notes
    const queue = ui.queue || [];
    const nowScale = queue[0]?.scale;
    let lineY = cy + 96;
    if (nowScale) {
      g.font = `500 ${narrow ? 12 : 15}px ${SANS}`; g.fillStyle = hexA(C.right, 0.95 * (0.6 + 0.4 * lit));
      g.fillText(`improvise: ${nowScale.name}`, cx, lineY);
      g.font = `400 ${narrow ? 10 : 12}px ${MONO}`; g.fillStyle = hexA(C.right, 0.6);
      g.fillText(nowScale.pcs.map((p) => st.noteName(p)).join('  '), cx, lineY + 18);
      lineY += 44;
    }
    // where the playing comes from: the three chords the paths are read from, their functions and their motion
    const cx3 = st.context;
    if (ui.showContext && cx3 && cx3.window.length >= 2) {
      const chain = cx3.window.map((w, i) => (i === cx3.window.length - 1 ? `[${w.name}]` : w.name)).join(' › ');
      const extra = [cx3.motion.join(' · '), cx3.phrase ? `in “${cx3.phrase}”` : ''].filter(Boolean).join(' · ');
      g.font = `500 ${narrow ? 10 : 12}px ${SANS}`; g.fillStyle = hexA('#7fd6a3', 0.9 * (0.6 + 0.4 * lit));
      g.fillText(`coming from  ${chain}`, cx, lineY);
      g.font = `400 ${narrow ? 9.5 : 11}px ${SANS}`; g.fillStyle = hexA(C.ink, 0.5);
      g.fillText(extra, cx, lineY + 17);
      lineY += 36;
    }
    if (!st.live) { g.font = `400 11px ${SANS}`; g.fillStyle = C.dim; g.fillText('last chord · paths stay until you play again', cx, lineY); }

    // the queue, like the next pieces in Tetris: now, next (if you follow the keys below), then — fading as they get further
    if (queue.length > 1) {
      if (!narrow && W >= 980) {
        const qw = 210; const qx = W - qw - 24; let qy = Math.max(cy - 40, H * 0.42);
        g.textAlign = 'left';
        const label = ['NOW', 'NEXT', 'THEN'];
        queue.forEach((q, i) => {
          const a = [1, 0.72, 0.42][i];
          const col = i === 0 ? C.left : i === 1 ? (MOODS[ui.lastSuggestions?.[ui.focus]?.mood]?.color || C.right) : C.ink;
          g.globalAlpha = a;
          g.fillStyle = hexA('#0b1020', 0.75); roundRect(g, qx, qy, qw, 66, 10); g.fill();
          g.strokeStyle = hexA(col, i === 0 ? 0.8 : 0.55); g.lineWidth = i === 0 ? 1.5 : 1; if (i === 2) g.setLineDash([4, 4]);
          roundRect(g, qx, qy, qw, 66, 10); g.stroke(); g.setLineDash([]);
          g.font = `600 9.5px ${SANS}`; g.fillStyle = hexA(col, 0.95); g.fillText(label[i], qx + 12, qy + 17);
          g.font = `400 9.5px ${MONO}`; g.fillStyle = hexA(C.ink, 0.6); g.fillText(q.numeral || '', qx + 52, qy + 17);
          g.font = `500 20px ${SANS}`; g.fillStyle = hexA(C.ink, 1); g.fillText(q.label || q.name, qx + 12, qy + 41);
          if (q.scale) { g.font = `400 11px ${SANS}`; g.fillStyle = hexA(C.right, 0.9); g.fillText(q.scale.name, qx + 12, qy + 58); }
          g.globalAlpha = 1;
          if (i < queue.length - 1) { g.fillStyle = hexA(C.ink, 0.35 * a); g.font = `400 13px ${SANS}`; g.fillText('↓', qx + qw / 2 - 4, qy + 81); }
          qy += 88;
        });
      } else {
        g.textAlign = 'center'; g.font = `400 ${narrow ? 10.5 : 12}px ${SANS}`; g.fillStyle = hexA(C.ink, 0.55);
        g.fillText(queue.slice(1).map((q, i) => `${i ? 'then' : 'next'} ${q.label || q.name}${q.scale ? ` (${q.scale.name})` : ''}`).join('  →  '), cx, lineY + (st.live ? 0 : 18));
      }
    }

    // ---- the way here: the last chords, and the progression they make
    if (ui.showHistory && st.history.length) {
      const last = st.history.slice(-8);
      g.textAlign = 'left'; let hx = 18; const hy = H - 18;
      g.font = `500 9.5px ${SANS}`; g.fillStyle = C.dim; g.fillText('PATH', hx, hy - 22);
      for (const [i, h] of last.entries()) {
        const a = 0.35 + 0.65 * ((i + 1) / last.length);
        g.font = `400 14px ${SANS}`; g.fillStyle = hexA(C.ink, a); g.fillText(h.label || h.name, hx, hy);
        const w = g.measureText(h.label || h.name).width;
        g.font = `400 10px ${MONO}`; g.fillStyle = hexA(C.left, a * 0.85); g.fillText(h.numeral || '', hx, hy - 15 + 26);
        hx += Math.max(w, g.measureText(h.numeral || '').width) + 14;
        if (i < last.length - 1) { g.fillStyle = hexA(C.ink, 0.25); g.fillText('›', hx - 9, hy); }
      }
      if (st.progression) { g.font = `500 11px ${SANS}`; g.fillStyle = '#7fd6a3'; g.fillText(`↳ ${st.progression.name}`, hx + 8, hy); }
    }
  }

  function hitTest(x, y) { for (const h of hits) if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.index; return -1; }
  return { draw, hitTest };
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ------------------------------------------------------------------------------------------------ the keyboard
export function createKeyboard(canvas) {
  const BAND = 54; // room above the keys for the arrows and the names of the notes to move to
  let layout = null;

  function keyLayout(W, H, lo, hi) {
    const whites = []; for (let k = lo; k <= hi; k++) if (!isBlack(k)) whites.push(k);
    const ww = W / whites.length; const kh = H - BAND; const bw = ww * 0.6; const bh = kh * 0.62;
    const rect = (k) => {
      if (!isBlack(k)) { const i = whites.indexOf(k); return { x: i * ww, y: BAND, w: ww, h: kh, black: false }; }
      const i = whites.indexOf(k - 1);
      if (i < 0) return null;
      return { x: (i + 1) * ww - bw / 2, y: BAND, w: bw, h: bh, black: true };
    };
    return { whites, ww, kh, rect, lo, hi };
  }

  function draw(st, ui, now) {
    const { g, W, H } = fit(canvas);
    const t = now / 1000;
    g.fillStyle = C.bg1; g.fillRect(0, 0, W, H);
    const lo = ui.range[0]; const hi = ui.range[1];
    layout = keyLayout(W, H, lo, hi);
    const { rect } = layout;
    const leftSet = new Set(st.live ? st.left : []); const rightSet = new Set(st.live ? st.right : []);
    const focus = ui.focus >= 0 ? st.suggestions[ui.focus] : null;
    const mood = focus ? (MOODS[focus.mood] || MOODS.pop) : null;
    const target = new Set(focus ? focus.voicing.notes : []);
    const stays = new Set(focus ? focus.voicing.stays : []);
    const moving = new Map(focus ? focus.voicing.moves.map((m) => [m.from, m.to]) : []);
    const scale = ui.scaleDots ? new Set(ui.scaleNow || (st.key ? [...scalePcs(st.key)] : [])) : null;
    const nextAdds = ui.scaleDots && ui.scaleNext ? new Set(ui.scaleNext.filter((p) => !scale?.has(p))) : null;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);

    const paintKey = (k) => {
      const r = rect(k); if (!r) return;
      const down = st.down.has(k); const pedalled = st.held.has(k);
      const hand = leftSet.has(k) ? 'L' : rightSet.has(k) ? 'R' : null;
      let fill = r.black ? C.black : C.white;
      if (!r.black && k % 12 === 0) fill = C.whiteHi;
      g.fillStyle = fill;
      if (r.black) { roundRect(g, r.x, r.y - 2, r.w, r.h + 2, 3); g.fill(); g.fillStyle = C.blackHi; g.fillRect(r.x + 2, r.y, r.w - 4, 3); }
      else { g.fillRect(r.x + 0.5, r.y, r.w - 1, r.h); g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(r.x + 0.5, r.y, r.w - 1, 6); }
      // the chord in focus: ghost keys in its colour
      if (target.has(k) && !(down || pedalled)) {
        g.fillStyle = hexA(mood.color, 0.28 + 0.14 * pulse);
        roundRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 3); g.fill();
        g.strokeStyle = hexA(mood.color, 0.85); g.lineWidth = 2; roundRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 3); g.stroke();
      }
      if (down || pedalled) {
        const col = hand === 'L' ? C.left : hand === 'R' ? C.right : C.pedal;
        const a = down ? 1 : 0.55;
        const grad = g.createLinearGradient(0, r.y, 0, r.y + r.h);
        grad.addColorStop(0, hexA(col, 0.55 * a)); grad.addColorStop(1, hexA(col, 0.95 * a));
        g.fillStyle = grad; roundRect(g, r.x + 1.5, r.y + 1, r.w - 3, r.h - 2, 3); g.fill();
        if (stays.has(k)) { g.strokeStyle = hexA(mood.color, 0.95); g.lineWidth = 2.5; roundRect(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 3); g.stroke(); }
        if (moving.has(k)) { g.strokeStyle = hexA('#ffffff', 0.5 + 0.4 * pulse); g.setLineDash([4, 3]); g.lineWidth = 1.5; roundRect(g, r.x + 2.5, r.y + 2.5, r.w - 5, r.h - 5, 3); g.stroke(); g.setLineDash([]); }
      }
      const pc = ((k % 12) + 12) % 12;
      if (scale && scale.has(pc)) {
        g.fillStyle = r.black ? 'rgba(159,208,255,0.8)' : 'rgba(40,110,190,0.6)';
        g.beginPath(); g.arc(r.x + r.w / 2, r.y + r.h - (r.black ? 8 : 10), r.black ? 2.2 : 2.6, 0, TAU); g.fill();
      } else if (nextAdds && nextAdds.has(pc)) {
        g.strokeStyle = r.black ? 'rgba(159,208,255,0.6)' : 'rgba(40,110,190,0.5)'; g.lineWidth = 1.2;
        g.beginPath(); g.arc(r.x + r.w / 2, r.y + r.h - (r.black ? 8 : 10), r.black ? 2.6 : 3, 0, TAU); g.stroke();
      }
      const label = ui.names === 'all' || (ui.names !== 'off' && (down || pedalled || target.has(k))) || (ui.names !== 'off' && k % 12 === 0);
      if (label && layout.ww > 14) {
        g.textAlign = 'center';
        g.font = `${down ? 600 : 400} ${Math.min(12, layout.ww * 0.42)}px ${SANS}`;
        g.fillStyle = r.black ? (down ? '#111' : 'rgba(255,255,255,0.75)') : (down || target.has(k) ? '#1b1206' : 'rgba(40,36,30,0.55)');
        const name = k % 12 === 0 && !(down || target.has(k)) ? `C${Math.floor(k / 12) - 1}` : st.noteName(k);
        g.fillText(name, r.x + r.w / 2, r.y + r.h - (r.black ? 16 : 20));
      }
    };
    for (let k = lo; k <= hi; k++) if (!isBlack(k)) paintKey(k);
    for (let k = lo; k <= hi; k++) if (isBlack(k)) paintKey(k);

    // the band above the keys: arrows from each note that moves to where it goes, and the hands
    g.fillStyle = 'rgba(5,7,14,0.6)'; g.fillRect(0, 0, W, BAND);
    if (focus) {
      for (const m of focus.voicing.moves) {
        const a = rect(m.from); const b = rect(m.to); if (!a || !b) continue;
        const ax = a.x + a.w / 2; const bx = b.x + b.w / 2; const y = BAND - 4;
        const lift = Math.min(34, 12 + Math.abs(bx - ax) * 0.25);
        g.strokeStyle = hexA(mood.color, 0.85); g.lineWidth = 2;
        g.beginPath(); g.moveTo(ax, y); g.quadraticCurveTo((ax + bx) / 2, y - lift, bx, y); g.stroke();
        const dir = Math.sign(bx - ax) || 1;
        g.fillStyle = hexA(mood.color, 0.95); g.beginPath(); g.moveTo(bx, y + 2); g.lineTo(bx - 6 * dir, y - 6); g.lineTo(bx + 2 * dir, y - 8); g.fill();
        g.font = `500 11px ${SANS}`; g.textAlign = 'center'; g.fillStyle = hexA(mood.color, 1);
        g.fillText(st.noteName(m.to), bx, y - lift - 2 < 10 ? 12 : y - lift / 2 - 6);
      }
      // what these keys make, as the centre will name it when you get there, big at the left
      const label = focus.voicing.label || focus.name;
      const moves = focus.voicing.moves.map((m) => `${st.noteName(m.from)}→${st.noteName(m.to)}`).join('  ');
      g.textAlign = 'left';
      g.font = `600 22px ${SANS}`;
      const lw = g.measureText(`→ ${label}`).width;
      g.font = `400 12px ${MONO}`;
      const sub = focus.sub ?? `${focus.numeral}  ·  ${moves ? `move ${focus.voicing.moves.length}: ${moves}` : 'already there'}`;
      const sw = g.measureText(sub).width;
      g.fillStyle = 'rgba(7,9,18,0.82)'; roundRect(g, 6, 5, lw + sw + 34, BAND - 10, 8); g.fill();
      g.strokeStyle = hexA(mood.color, 0.6); g.lineWidth = 1; roundRect(g, 6, 5, lw + sw + 34, BAND - 10, 8); g.stroke();
      g.font = `600 22px ${SANS}`; g.fillStyle = hexA(mood.color, 1); g.fillText(`→ ${label}`, 16, BAND / 2 + 8);
      g.font = `400 12px ${MONO}`; g.fillStyle = hexA(C.ink, 0.75); g.fillText(sub, 16 + lw + 12, BAND / 2 + 7);
    }
    // where the left hand is read (a bracket under the band), or the split point
    if (ui.split === 'note') {
      const r = rect(ui.splitNote) || rect(ui.splitNote + 1);
      if (r) { g.strokeStyle = hexA(C.left, 0.7); g.setLineDash([3, 4]); g.beginPath(); g.moveTo(r.x, 12); g.lineTo(r.x, BAND); g.stroke(); g.setLineDash([]); g.font = `500 10px ${SANS}`; g.textAlign = 'left'; g.fillStyle = hexA(C.left, 0.85); g.fillText('L | R', r.x - 13, 10); }
    }
    if (st.pedal) { g.font = `500 10px ${SANS}`; g.textAlign = 'right'; g.fillStyle = C.pedal; g.fillText('● pedal', W - 10, 16); }
    // notes played outside the visible range: a mark at that edge
    const outLo = [...st.down.keys()].some((k) => k < lo); const outHi = [...st.down.keys()].some((k) => k > hi);
    g.font = `600 13px ${SANS}`; g.fillStyle = C.left;
    if (outLo) { g.textAlign = 'left'; g.fillText('◀ lower', 8, BAND + 20); }
    if (outHi) { g.textAlign = 'right'; g.fillText('higher ▶', W - 8, BAND + 20); }
  }

  /** The key under a point (black keys first). */
  function keyAt(x, y) {
    if (!layout || y < BAND) return null;
    for (let k = layout.lo; k <= layout.hi; k++) if (isBlack(k)) { const r = layout.rect(k); if (r && x >= r.x && x <= r.x + r.w && y <= r.y + r.h) return k; }
    for (let k = layout.lo; k <= layout.hi; k++) if (!isBlack(k)) { const r = layout.rect(k); if (r && x >= r.x && x <= r.x + r.w) return k; }
    return null;
  }
  return { draw, keyAt };
}

function scalePcs(key) {
  const steps = key.scale === 'minor' ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  return new Set(steps.map((s) => (key.tonic + s) % 12));
}
