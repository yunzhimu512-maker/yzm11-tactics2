// Fog Harbor Wardens — WebAudio sound effects, all synthesized so the game needs no audio files.
// Select, move, hit, victory and defeat are each a short envelope of oscillators and filtered noise.
// A mute flag persists in localStorage; the renderer toggles it with the M key and the mute button.

let ctx = null;
let muted = false;

try {
  muted = window.localStorage.getItem('fhw-muted') === '1';
} catch {
  muted = false;
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    window.localStorage.setItem('fhw-muted', value ? '1' : '0');
  } catch {
    // Storage may be off; the flag then lasts this visit only.
  }
}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type, gain, when = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain, when = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1600, t0);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(440, 0.09, 'sine', 0.14); tone(660, 0.07, 'sine', 0.10, 0.05); },
  move() { tone(180, 0.12, 'triangle', 0.16); tone(120, 0.10, 'sine', 0.12, 0.03); },
  hit() { noise(0.16, 0.32); tone(110, 0.18, 'sawtooth', 0.16); },
  heal() { tone(520, 0.12, 'sine', 0.12); tone(780, 0.14, 'sine', 0.10, 0.06); },
  victory() { tone(523, 0.14, 'triangle', 0.16); tone(659, 0.14, 'triangle', 0.16, 0.12); tone(784, 0.22, 'triangle', 0.16, 0.24); tone(1046, 0.32, 'triangle', 0.16, 0.36); },
  defeat() { tone(220, 0.3, 'sawtooth', 0.14); tone(165, 0.36, 'sawtooth', 0.13, 0.18); tone(110, 0.5, 'sawtooth', 0.13, 0.4); },
};
