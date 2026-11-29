// Plays a bar of rhythm on the audio clock: each note is a wooden attack plus a soft tone held for the note's length
// (so a redonda and a negra followed by silence sound different), silence for rests, the metronome's click on
// each counted beat (accented on 1), an optional count-in bar, and looping. Nothing depends on timers for timing:
// sounds are scheduled ahead on the AudioContext, and the page reads the position from the same clock.
import { METERS, barTicks, onsets } from './model.js';

export function createRhythmPlayer(getContext) {
  let ctx = null; let out = null;
  let timer = 0; let job = null; let metroJob = null;
  const state = { volume: 0.8 };

  function ensure() {
    ctx = getContext(); if (!ctx) return null;
    if (!out) { out = ctx.createGain(); out.gain.value = state.volume; out.connect(ctx.destination); }
    return ctx;
  }
  /** A short wooden "tok" (the rhythm) — two damped sines, brighter for accents. */
  function block(t, accent = false, dur = 0) {
    const o = ctx.createOscillator(); const o2 = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = accent ? 1250 : 1050; o2.frequency.value = (accent ? 1250 : 1050) * 2.71;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.38, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    const g2 = ctx.createGain(); g2.gain.value = 0.25;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + 0.13); o2.stop(t + 0.13);
    if (!(dur > 0)) return;
    // the held part: a quiet hum that lasts the note and stops just before the next one, so the length is heard
    const h = ctx.createOscillator(); const hg = ctx.createGain(); const end = t + Math.max(0.06, dur * 0.92);
    h.type = 'triangle'; h.frequency.value = 330;
    hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
    hg.gain.setValueAtTime(0.09, end - 0.03); hg.gain.exponentialRampToValueAtTime(0.0001, end);
    h.connect(hg); hg.connect(out); h.start(t); h.stop(end + 0.01);
  }
  /** The metronome: a high tick on 1, a lower one on the other beats, a soft one on eighths inside a 5/8 or 7/8 group. */
  function click(t, level) {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'square'; o.frequency.value = level === 2 ? 2000 : level === 1 ? 1400 : 1100;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level === 2 ? 0.12 : level === 1 ? 0.07 : 0.035, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.05);
  }
  /** Seconds per tick at a tempo (bpm counts the meter's beat: a quarter in x/4, a half in 2/2, a dotted quarter in 6/8). */
  const secPerTick = (meterId, bpm) => { const m = METERS[meterId]; const beat = m.den === 2 ? 48 : m.compound && m.groups.every((g) => g === 36) ? 36 : m.compound ? 12 : 24; return 60 / bpm / beat; };
  /** Where the metronome clicks in a bar: [tick, strength 2 (bar) | 1 (beat) | 0 (an eighth inside 5/8, 7/8)]. */
  const beatTicks = (meterId) => {
    const m = METERS[meterId]; const out = [];
    const uneven = m.compound && m.groups.some((g) => g !== 36);
    let a = 0;
    for (const g of m.groups) {
      out.push([a, a === 0 ? 2 : 1]);
      if (uneven) for (let t = a + 12; t < a + g; t += 12) out.push([t, 0]);
      a += g;
    }
    return out;
  };

  /**
   * Play a bar. opts: { bpm, metronome, countIn, loop, onStart({ t0, tick, countIn }) } → stops any earlier play.
   * The page computes where the playhead is from ctx.currentTime, t0 (the bar's start) and tick (seconds per tick).
   */
  function play(els, meterId, opts = {}) {
    stop();
    if (!ensure()) return null;
    if (ctx.state === 'suspended') ctx.resume();
    const tick = secPerTick(meterId, opts.bpm || 80);
    const bar = barTicks(METERS[meterId]) * tick;
    const t0 = ctx.currentTime + 0.12 + (opts.countIn ? bar : 0);
    const starts = onsets(els);
    const beats = beatTicks(meterId);
    if (opts.countIn) for (const [bt, acc] of beats) click(t0 - bar + bt * tick, acc);
    const scheduleBar = (k) => {
      const base = t0 + k * bar;
      els.forEach((e, i) => { if (!e.rest) block(base + starts[i] * tick, starts[i] === 0, e.ticks * tick); });
      if (opts.metronome) for (const [bt, acc] of beats) click(base + bt * tick, acc);
    };
    scheduleBar(0);
    job = { t0, tick, bar, loop: !!opts.loop, countIn: !!opts.countIn, scheduled: 1 };
    if (opts.loop) {
      timer = setInterval(() => { // keep two bars scheduled ahead
        while (job && ctx.currentTime > job.t0 + (job.scheduled - 1.5) * bar) { scheduleBar(job.scheduled); job.scheduled++; }
      }, 100);
    }
    opts.onStart?.(job);
    return job;
  }
  function stop() { clearInterval(timer); timer = 0; job = null; if (out) { const old = out; old.gain.setTargetAtTime(0, ctx.currentTime, 0.01); setTimeout(() => old.disconnect(), 120); out = null; } }

  /** A metronome alone, until stopped (the toggle in the rhythm bar). */
  function metronome(on, meterId, bpm) {
    clearInterval(metroJob?.timer); metroJob = null;
    if (!on || !ensure()) return;
    const tick = secPerTick(meterId, bpm); const bar = barTicks(METERS[meterId]) * tick; const beats = beatTicks(meterId);
    const t0 = ctx.currentTime + 0.08; let k = 0;
    const ahead = () => { while (t0 + k * bar < ctx.currentTime + 0.4) { for (const [bt, acc] of beats) click(t0 + k * bar + bt * tick, acc); k++; } };
    ahead();
    metroJob = { t0, tick, bar, timer: setInterval(ahead, 100) };
  }
  return {
    play, stop, metronome, ensure,
    get job() { return job; }, get metro() { return metroJob; },
    now: () => (ctx ? ctx.currentTime : 0),
    setVolume(v) { state.volume = v; if (out) out.gain.value = v; },
    secPerTick
  };
}
