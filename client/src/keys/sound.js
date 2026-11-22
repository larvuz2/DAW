// A small electric-piano voice so the page sounds by itself (for a controller keyboard with no speakers, or to hear a
// suggestion before playing it): two sine operators, the modulator's brightness falling away like a struck tine.
export function createSound() {
  let ctx = null; let out = null; let comp = null;
  const voices = new Map(); // key → { stop }
  const settings = { on: true, volume: 0.7, sustain: false };
  const sustained = new Set();

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC({ latencyHint: 'interactive' });
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    out = ctx.createGain(); out.gain.value = settings.volume;
    comp.connect(out); out.connect(ctx.destination);
    return ctx;
  }

  function start(key, velocity = 0.8, { gain = 1, length = 0 } = {}) {
    if (!settings.on) return;
    const c = ensure(); if (!c) return;
    stop(key, true);
    const t = c.currentTime + 0.003;
    const hz = 440 * Math.pow(2, (key - 69) / 12);
    const v = Math.max(0.05, Math.min(1, velocity));
    const level = 0.22 * v * v * gain * Math.pow(0.985, Math.max(0, key - 60)); // high notes a little softer
    const car = c.createOscillator(); car.frequency.value = hz;
    const mod = c.createOscillator(); mod.frequency.value = hz * 1.0;
    const tine = c.createOscillator(); tine.frequency.value = hz * 14.02;
    const modGain = c.createGain(); const tineGain = c.createGain(); const amp = c.createGain(); const tone = c.createBiquadFilter();
    tone.type = 'lowpass'; tone.frequency.value = Math.min(12000, 900 + hz * 6 * (0.5 + v)); tone.Q.value = 0.3;
    const decay = Math.max(1.2, 4.5 - (key - 40) * 0.05);
    modGain.gain.setValueAtTime(hz * (0.9 + 2.2 * v), t); modGain.gain.exponentialRampToValueAtTime(hz * 0.15 + 1, t + 0.9);
    tineGain.gain.setValueAtTime(level * 0.25 * v, t); tineGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(level, t + 0.004); amp.gain.setTargetAtTime(level * 0.0001, t + 0.01, decay / 4);
    mod.connect(modGain); modGain.connect(car.frequency);
    car.connect(tone); tone.connect(amp); tine.connect(tineGain); tineGain.connect(amp); amp.connect(comp);
    for (const o of [car, mod, tine]) o.start(t);
    const end = (when, fast) => {
      const r = fast ? 0.02 : 0.28;
      amp.gain.cancelScheduledValues(when); amp.gain.setTargetAtTime(0, when, r / 3);
      for (const o of [car, mod, tine]) { try { o.stop(when + r * 2 + 0.05); } catch { /* stopped */ } }
    };
    if (length) end(t + length, false);
    else voices.set(key, { end });
    if (voices.size > 28) { const [k] = voices.keys(); stop(k, true); }
  }
  function stop(key, fast = false) {
    const v = voices.get(key); if (!v) return;
    if (settings.sustain && !fast) { sustained.add(key); return; }
    voices.delete(key); sustained.delete(key);
    v.end(ctx.currentTime, fast);
  }
  return {
    settings, ensure,
    noteOn: (k, v) => start(k, v),
    noteOff: (k) => stop(k),
    pedal(on) { settings.sustain = on; if (!on) for (const k of [...sustained]) { sustained.delete(k); const v = voices.get(k); if (v) { voices.delete(k); v.end(ctx.currentTime, false); } } },
    /** Play a chord briefly, quietly — to hear a suggestion before playing it. */
    audition(notes, gain = 0.6) { notes.forEach((k, i) => setTimeout(() => start(k + 0 * i, 0.55, { gain, length: 1.1 }), i * 22)); },
    click(accent) {
      const c = ensure(); if (!c) return;
      const t = c.currentTime + 0.002; const o = c.createOscillator(); const g = c.createGain();
      o.frequency.value = accent ? 1760 : 1175; g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.06);
    },
    setVolume(v) { settings.volume = v; if (out) out.gain.value = v; },
    allOff() { for (const k of [...voices.keys()]) stop(k, true); sustained.clear(); }
  };
}
