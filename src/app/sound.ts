// Original sounds, made on the fly with the Web Audio API. Nothing here is sampled or copied.
// Everything goes through one quiet master chain (a gentle low-pass and a limiter), every note has a short attack so
// nothing clicks, and the voices are sine and triangle waves and filtered noise rather than raw square waves.

let ctx: AudioContext | null = null;
let out: AudioNode | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    if (!out) {
      const master = ctx.createGain();
      master.gain.value = 0.7;
      const soften = ctx.createBiquadFilter();
      soften.type = "lowpass";
      soften.frequency.value = 7000;
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -14;
      limit.ratio.value = 6;
      master.connect(soften).connect(limit).connect(ctx.destination);
      out = master;
    }
    return ctx;
  } catch {
    return null;
  }
}

interface Tone {
  f: number;
  to?: number;
  at: number;
  d: number;
  type?: OscillatorType;
  gain?: number;
  /** attack in seconds */
  atk?: number;
  /** vibrato: [rate Hz, depth Hz] */
  vib?: [number, number];
}

function tone(a: AudioContext, t0: number, n: Tone): void {
  const o = a.createOscillator();
  const g = a.createGain();
  const at = t0 + n.at;
  o.type = n.type ?? "sine";
  o.frequency.setValueAtTime(n.f, at);
  if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, at + n.d);
  if (n.vib) {
    const lfo = a.createOscillator();
    const depth = a.createGain();
    lfo.frequency.value = n.vib[0];
    depth.gain.value = n.vib[1];
    lfo.connect(depth).connect(o.frequency);
    lfo.start(at);
    lfo.stop(at + n.d + 0.05);
  }
  const atk = n.atk ?? 0.006;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(n.gain ?? 0.1, at + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.d);
  o.connect(g).connect(out!);
  o.start(at);
  o.stop(at + n.d + 0.05);
}

let noise: AudioBuffer | null = null;
function noiseBuffer(a: AudioContext): AudioBuffer {
  if (noise && noise.sampleRate === a.sampleRate) return noise;
  noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

interface Hiss {
  at: number;
  d: number;
  f: number;
  to?: number;
  q?: number;
  gain: number;
  kind?: BiquadFilterType;
}

/** A burst of filtered noise. */
function hiss(a: AudioContext, t0: number, n: Hiss): void {
  const at = t0 + n.at;
  const src = a.createBufferSource();
  src.buffer = noiseBuffer(a);
  const f = a.createBiquadFilter();
  f.type = n.kind ?? "bandpass";
  f.frequency.setValueAtTime(n.f, at);
  if (n.to) f.frequency.exponentialRampToValueAtTime(n.to, at + n.d);
  f.Q.value = n.q ?? 1;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(n.gain, at + Math.min(0.004, n.d / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.d);
  src.connect(f).connect(g).connect(out!);
  src.start(at, Math.random());
  src.stop(at + n.d + 0.05);
}

/** A bell: a few sine partials that fade at different speeds. */
const bell = (f: number, at: number, gain: number): Tone[] => [
  { f, at, d: 1.1, gain, atk: 0.004 },
  { f: f * 2.0, at, d: 0.6, gain: gain * 0.35, atk: 0.004 },
  { f: f * 2.76, at, d: 0.35, gain: gain * 0.18, atk: 0.003 },
];

type Voice = { tones?: Tone[]; hiss?: Hiss[] };

const SOUNDS: Record<string, () => Voice> = {
  beep: () => ({ tones: [{ f: 880, at: 0, d: 0.14, type: "triangle", gain: 0.12 }, { f: 1760, at: 0, d: 0.08, gain: 0.03 }] }),
  click: () => ({ hiss: [{ at: 0, d: 0.018, f: 3200, q: 1.5, gain: 0.22 }], tones: [{ f: 1900, to: 700, at: 0, d: 0.025, gain: 0.05, atk: 0.001 }] }),
  boing: () => ({ tones: [{ f: 150, to: 460, at: 0, d: 0.38, gain: 0.2, vib: [14, 22] }, { f: 300, to: 920, at: 0, d: 0.22, type: "triangle", gain: 0.035 }] }),
  // a door hinge: many tiny stick-slip grains, rising then falling
  creak: () => ({
    tones: Array.from({ length: 22 }, (_, i) => {
      const k = i / 21;
      return { f: 70 + 60 * Math.sin(k * Math.PI), at: i * 0.036, d: 0.05, type: "sawtooth" as const, gain: 0.03 + 0.02 * Math.sin(k * Math.PI), atk: 0.002 };
    }),
    hiss: [{ at: 0, d: 0.8, f: 1100, q: 8, gain: 0.015 }],
  }),
  chime: () => ({ tones: [...bell(784, 0, 0.11), ...bell(1175, 0.13, 0.09)] }),
  ghost: () => ({
    tones: [{ f: 290, to: 560, at: 0, d: 0.6, gain: 0.1, atk: 0.12, vib: [5, 12] }, { f: 560, to: 210, at: 0.55, d: 0.8, gain: 0.1, atk: 0.05, vib: [4.5, 14] }],
    hiss: [{ at: 0, d: 1.3, f: 700, to: 400, q: 2, gain: 0.025 }],
  }),
  // knuckles on wood: a low thump with a little crack on top, three times
  knock: () => ({
    tones: [0, 0.17, 0.34].map((at) => ({ f: 170, to: 80, at, d: 0.09, gain: 0.3, atk: 0.001 })),
    hiss: [0, 0.17, 0.34].map((at) => ({ at, d: 0.03, f: 1400, q: 2, gain: 0.12 })),
  }),
  thud: () => ({ tones: [{ f: 120, to: 42, at: 0, d: 0.3, gain: 0.35, atk: 0.002 }], hiss: [{ at: 0, d: 0.12, f: 260, kind: "lowpass", gain: 0.25 }] }),
  zap: () => ({ tones: [{ f: 1600, to: 140, at: 0, d: 0.22, type: "sawtooth", gain: 0.035, atk: 0.002 }, { f: 2400, to: 300, at: 0, d: 0.18, gain: 0.04 }] }),
};

/** Plays one of the stack sounds; resolves when it has finished. */
export function playSound(name: string): Promise<void> {
  const a = audio();
  if (!a) return Promise.resolve();
  const v = (SOUNDS[name] ?? SOUNDS.beep!)();
  const t0 = a.currentTime + 0.01;
  let end = 0;
  for (const n of v.tones ?? []) (tone(a, t0, n), (end = Math.max(end, n.at + n.d)));
  for (const n of v.hiss ?? []) (hiss(a, t0, n), (end = Math.max(end, n.at + n.d)));
  return new Promise((r) => setTimeout(r, end * 1000));
}

export type DriveSound = "pick" | "land" | "seat" | "close" | "eject";

// ---- the desk: real recordings (CC0, public/sounds/CREDITS.md), cut and levelled by scripts/cut-sounds.ts ----
// They play straight to the speakers at their own level, not through the soft chain above, so they stay crisp.
const RECORDINGS: Record<DriveSound, { file: string; gain: number }> = {
  pick: { file: "/sounds/disc-pickup.wav", gain: 0.45 },
  land: { file: "/sounds/disc-contact.wav", gain: 0.55 },
  seat: { file: "/sounds/disc-contact.wav", gain: 0.8 },
  close: { file: "/sounds/tray-close.wav", gain: 0.6 },
  eject: { file: "/sounds/tray-open.wav", gain: 0.6 },
};
const decoded = new Map<string, Promise<AudioBuffer | null>>();
function recording(a: AudioContext, file: string): Promise<AudioBuffer | null> {
  let p = decoded.get(file);
  if (!p) {
    p = fetch(file)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("missing"))))
      .then((b) => a.decodeAudioData(b))
      .catch(() => (decoded.delete(file), null));
    decoded.set(file, p);
  }
  return p;
}

/** Fetch and decode the desk's recordings ahead of time (on the first touch of the desk), so the first one is on time. */
export function primeDriveSounds(): void {
  const a = audio();
  if (a) for (const r of Object.values(RECORDINGS)) void recording(a, r.file);
}

/**
 * A desk sound. The recording plays if it is ready within a fifth of a second; a sound that would arrive late is
 * dropped rather than played out of step with what you see. If a recording cannot be loaded, a short synthesized
 * stand-in plays instead.
 */
export function driveSound(name: DriveSound): void {
  const a = audio();
  if (!a) return;
  const asked = performance.now();
  const r = RECORDINGS[name];
  void recording(a, r.file).then((buf) => {
    if (performance.now() - asked > 200) return;
    if (!buf) return synthDrive(a, name);
    const src = a.createBufferSource();
    src.buffer = buf;
    // a touch of variety, as no two drops sound the same
    if (name === "land" || name === "pick") src.playbackRate.value = 0.96 + Math.random() * 0.08;
    const g = a.createGain();
    g.gain.value = r.gain;
    src.connect(g).connect(a.destination);
    src.onended = () => (src.disconnect(), g.disconnect());
    src.start();
  });
}

function synthDrive(a: AudioContext, name: DriveSound): void {
  const t = a.currentTime + 0.01;
  if (name === "pick") hiss(a, t, { at: 0, d: 0.02, f: 3600, q: 3, gain: 0.04 });
  else if (name === "land" || name === "seat") {
    hiss(a, t, { at: 0, d: 0.025, f: 2600, q: 4, gain: 0.09 });
    hiss(a, t, { at: 0.045, d: 0.02, f: 1700, q: 5, gain: 0.04 });
  } else {
    // the tray reaching the end of its travel (0.92 s): a muffled clunk, with a faint slide before it
    hiss(a, t, { at: 0.1, d: 0.75, f: 500, q: 0.7, gain: 0.008 });
    hiss(a, t, { at: 0.88, d: 0.05, f: 900, q: 2.5, gain: 0.08 });
    tone(a, t, { f: 130, to: 70, at: 0.88, d: 0.09, type: "triangle", gain: 0.06, atk: 0.002 });
  }
}

// ---- the interface: a small family of soft sine notes, so every control answers without getting in the way ----
// One note is a sine with a quiet octave on top, a 12 ms rise and a smooth fall. Pairs that rise mean "forward" or
// "open"; pairs that fall mean "back" or "close". All of them share a short cooldown, so fast clicking never turns
// into a buzz, and they play through the soft master chain above.
export type UiSound = "tap" | "open" | "close" | "next" | "previous" | "switchOn" | "switchOff" | "tab" | "delete" | "done" | "error" | "type";

const NOTE: Record<UiSound, [number, number][]> = {
  // [frequency Hz, start s]
  tap: [[880, 0]],
  open: [[659.25, 0], [987.77, 0.045]],
  close: [[987.77, 0], [659.25, 0.045]],
  next: [[659.25, 0], [783.99, 0.045]],
  previous: [[783.99, 0], [659.25, 0.045]],
  switchOn: [[587.33, 0], [880, 0.04]],
  switchOff: [[880, 0], [587.33, 0.04]],
  tab: [[698.46, 0]],
  delete: [[440, 0], [329.63, 0.06], [246.94, 0.13]],
  done: [[523.25, 0], [659.25, 0.155], [783.99, 0.31]],
  error: [[349.23, 0], [293.66, 0.09]],
  type: [[1174.66, 0]],
};
const LOUD: Partial<Record<UiSound, number>> = { done: 0.07, delete: 0.05, error: 0.05, type: 0.012, tap: 0.03 };
const LONG: Partial<Record<UiSound, number>> = { done: 0.5, delete: 0.28, type: 0.06 };
let lastUi = -Infinity;

function bell2(a: AudioContext, f: number, at: number, d: number, gain: number) {
  for (const [mul, amt] of [[1, 1], [2, 0.09]] as const) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = "sine";
    o.frequency.value = f * mul;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain * amt, at + 0.012);
    g.gain.exponentialRampToValueAtTime(1e-5, at + d);
    o.connect(g).connect(out!);
    o.start(at);
    o.stop(at + d + 0.03);
  }
}

/** One interface sound. Quiet, short, and never more than one every 70 ms (the finished-build chime always plays). */
export function uiSound(name: UiSound): void {
  const now = performance.now();
  if (name !== "done" && now - lastUi < 70) return;
  lastUi = now;
  const a = audio();
  if (!a || a.state !== "running") {
    if (a && a.state === "suspended") void a.resume();
    if (!a || a.state !== "running") return;
  }
  const t = a.currentTime + 0.01;
  for (const [f, at] of NOTE[name]) bell2(a, f, t + at, LONG[name] ?? 0.16, LOUD[name] ?? 0.022);
}
