// Tiny WebAudio synth: no audio files, every sound is generated.
// Muted until the first user gesture creates the context.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.1, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move: () => { tone(220, 0.09, 'triangle', 0.05, 180); noise(0.06, 0.03); },
  swing: () => noise(0.12, 0.08),
  hit: () => { tone(140, 0.16, 'square', 0.1, 70); noise(0.14, 0.12); },
  crit: () => { tone(880, 0.2, 'square', 0.08, 220); noise(0.2, 0.14); },
  miss: () => tone(520, 0.14, 'sine', 0.05, 300),
  bow: () => tone(900, 0.18, 'sine', 0.06, 240),
  fire: () => { noise(0.4, 0.16); tone(90, 0.4, 'sawtooth', 0.08, 45); },
  heal: () => { tone(523, 0.25, 'sine', 0.07); tone(784, 0.35, 'sine', 0.07, null, 0.12); },
  stun: () => tone(180, 0.3, 'square', 0.09, 90),
  death: () => tone(320, 0.5, 'triangle', 0.1, 60),
  turn: () => tone(440, 0.12, 'triangle', 0.06),
  victory: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.2)),
};
