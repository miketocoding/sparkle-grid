// Soft synthesized chimes (Web Audio, no files). The context is created on
// the first tap, as iOS Safari and Android Chrome require.

const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];
const BASE = 523.25; // C5

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
/** Master volume: softer at night. */
let level = 0.5;
let lastAt = 0;

type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };

export function unlockAudio() {
  try {
    if (!ctx) {
      const Ctor = window.AudioContext ?? (window as WindowWithWebkit).webkitAudioContext;
      if (!Ctor) return;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : level;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : level, ctx.currentTime, 0.02);
}

/** Quieter chimes for night play. */
export function setQuiet(q: boolean) {
  level = q ? 0.28 : 0.5;
  setMuted(muted);
}

export function isMuted() {
  return muted;
}

function note(freq: number, when: number, dur: number, vol: number) {
  if (!ctx || !master) return;
  const o = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o2.type = 'triangle';
  o.frequency.value = freq;
  o2.frequency.value = freq * 2;
  const g2 = ctx.createGain();
  g2.gain.value = 0.18;
  o.connect(g);
  o2.connect(g2).connect(g);
  g.connect(master);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(vol, when + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  o.start(when);
  o2.start(when);
  o.stop(when + dur + 0.05);
  o2.stop(when + dur + 0.05);
}

/** One landing. Pitch climbs with the gem's step in its cluster. */
export function chime(step: number) {
  if (!ctx || muted || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  if (now - lastAt < 0.022) return; // big clusters: don't stack dozens of voices
  lastAt = now;
  const semi = SCALE[Math.min(step, SCALE.length - 1)];
  note(BASE * 2 ** (semi / 12), now, 0.35, 0.12);
}

export function colorDoneChime() {
  if (!ctx || muted || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  [0, 4, 7, 12].forEach((s, i) => note(BASE * 2 ** (s / 12), now + i * 0.07, 0.5, 0.1));
}

export function completeChime() {
  if (!ctx || muted || ctx.state !== 'running') return;
  const now = ctx.currentTime;
  [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => note(BASE * 2 ** (s / 12) / 2, now + i * 0.09, 0.9, 0.1));
}
