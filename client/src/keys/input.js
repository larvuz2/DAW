// Where notes come from: a USB MIDI keyboard (Web MIDI: Chrome, Edge, Brave, Opera, Firefox; not Safari), the
// computer keyboard, or a pointer on the drawn keys.
export function createInput({ onNote, onPedal, onStatus, onRaw }) {
  let access = null;
  const state = { supported: typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess, status: 'not connected', devices: [], device: 'all', channel: 0, blocked: false };

  function message(e, input) {
    const [st, d1 = 0, d2 = 0] = e.data;
    const type = st & 0xf0; const ch = (st & 0x0f) + 1;
    if (onRaw) onRaw(e.data, input?.name);
    if (state.channel && ch !== state.channel) return;
    if (type === 0x90 && d2 > 0) onNote(d1, true, d2 / 127);
    else if (type === 0x80 || (type === 0x90 && d2 === 0)) onNote(d1, false, 0);
    else if (type === 0xb0 && d1 === 64) onPedal(d2 >= 64);
    else if (type === 0xb0 && (d1 === 120 || d1 === 123)) onPedal(false);
  }
  function bind() {
    state.devices = [];
    for (const input of access.inputs.values()) {
      state.devices.push({ id: input.id, name: input.name || 'MIDI input', manufacturer: input.manufacturer || '' });
      const use = state.device === 'all' || state.device === input.id;
      input.onmidimessage = use ? (e) => message(e, input) : null;
    }
    const used = state.devices.filter((d) => state.device === 'all' || d.id === state.device);
    state.status = used.length ? `connected: ${used.map((d) => d.name).join(', ')}` : 'allowed — no keyboard found (plug it in)';
    onStatus(state);
  }
  async function connect() {
    if (!state.supported) {
      state.status = 'this browser has no Web MIDI (Safari) — use Chrome, Edge or Brave, or the computer keyboard';
      onStatus(state); return false;
    }
    try {
      state.status = 'asking for permission…'; onStatus(state);
      access = await navigator.requestMIDIAccess({ sysex: false });
      access.onstatechange = bind;
      bind();
      return true;
    } catch (err) {
      state.blocked = true;
      const framed = window.top !== window.self;
      state.status = framed ? 'MIDI is blocked inside this frame — open the page on its own (link in Settings)' : `MIDI was refused (${err?.name || 'denied'}): allow MIDI devices for this site in the address bar`;
      onStatus(state); return false;
    }
  }
  function chooseDevice(id) { state.device = id; if (access) bind(); }
  function chooseChannel(ch) { state.channel = ch; onStatus(state); }

  // the computer keyboard: two rows like a piano (A W S E D F T G Y H U J K O L P ;), Z / X move the octave
  const MAP = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17 };
  const typing = { octave: 4, down: new Map(), enabled: true };
  function keyDown(e) {
    if (!typing.enabled || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (/input|select|textarea/i.test(e.target?.tagName || '')) return;
    if (e.code === 'KeyZ') { typing.octave = Math.max(1, typing.octave - 1); onStatus(state); return; }
    if (e.code === 'KeyX') { typing.octave = Math.min(7, typing.octave + 1); onStatus(state); return; }
    if (e.code === 'Space') { e.preventDefault(); onPedal(true); return; }
    if (!(e.code in MAP) || typing.down.has(e.code)) return;
    e.preventDefault();
    const note = 12 * (typing.octave + 1) + MAP[e.code];
    typing.down.set(e.code, note);
    onNote(note, true, 0.75);
  }
  function keyUp(e) {
    if (e.code === 'Space') { onPedal(false); return; }
    const note = typing.down.get(e.code);
    if (note === undefined) return;
    typing.down.delete(e.code);
    onNote(note, false, 0);
  }
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => { for (const [code, note] of typing.down) { typing.down.delete(code); onNote(note, false, 0); } });

  return { state, typing, connect, chooseDevice, chooseChannel };
}
