// audio.js — tiny synthesized sound effects and a quiet lute-ish loop.
// Everything is generated with WebAudio; the game ships no audio files.
let ctx = null, muted = false, musicTimer = null;

export function unlockAudio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
export function toggleMute() { muted = !muted; return muted; }
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.06),
  move:   () => tone(220, 0.12, 'triangle', 0.05, 330),
  hit:    () => { tone(160, 0.16, 'square', 0.10, 70); tone(90, 0.2, 'sine', 0.14, 50); },
  crit:   () => { tone(880, 0.1, 'square', 0.08, 1400); tone(140, 0.25, 'square', 0.12, 60, 0.05); },
  miss:   () => tone(900, 0.14, 'sine', 0.05, 1400),
  heal:   () => { tone(523, 0.18, 'sine', 0.07); tone(784, 0.24, 'sine', 0.07, null, 0.1); },
  death:  () => tone(320, 0.5, 'sawtooth', 0.06, 60),
  level:  () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.08, null, i * 0.09)),
  phase:  () => { tone(392, 0.16, 'triangle', 0.08); tone(523, 0.2, 'triangle', 0.08, null, 0.12); },
  win:    () => [392, 523, 659, 784].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, null, i * 0.16)),
  lose:   () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.2)),
};

// A slow plucked arpeggio in D minor, quiet enough to think over.
const NOTES = [146.8, 174.6, 220, 293.7, 220, 174.6, 130.8, 174.6];
export function startMusic() {
  if (musicTimer) return;
  let i = 0;
  musicTimer = setInterval(() => { tone(NOTES[i++ % NOTES.length], 0.9, 'triangle', 0.028); }, 620);
}
