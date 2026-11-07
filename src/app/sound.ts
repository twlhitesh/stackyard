// Original sounds, made on the fly with the Web Audio API. Nothing here is sampled or copied.

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

interface Note {
  f: number; // start frequency (Hz)
  to?: number; // end frequency
  at: number; // start time (s)
  d: number; // duration (s)
  type?: OscillatorType;
  gain?: number;
}

function play(notes: Note[]): Promise<void> {
  const a = audio();
  if (!a) return Promise.resolve();
  const t0 = a.currentTime + 0.01;
  let end = 0;
  for (const n of notes) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = n.type ?? "square";
    o.frequency.setValueAtTime(n.f, t0 + n.at);
    if (n.to) o.frequency.exponentialRampToValueAtTime(n.to, t0 + n.at + n.d);
    const peak = n.gain ?? 0.08;
    g.gain.setValueAtTime(peak, t0 + n.at);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.d);
    o.connect(g).connect(a.destination);
    o.start(t0 + n.at);
    o.stop(t0 + n.at + n.d + 0.02);
    end = Math.max(end, n.at + n.d);
  }
  return new Promise((r) => setTimeout(r, end * 1000));
}

const SOUNDS: Record<string, Note[]> = {
  beep: [{ f: 880, at: 0, d: 0.12 }],
  boing: [{ f: 180, to: 520, at: 0, d: 0.35, type: "sine", gain: 0.15 }],
  click: [{ f: 1400, to: 300, at: 0, d: 0.03, gain: 0.1 }],
  creak: [{ f: 90, to: 140, at: 0, d: 0.5, type: "sawtooth", gain: 0.05 }, { f: 130, to: 80, at: 0.5, d: 0.4, type: "sawtooth", gain: 0.05 }],
  chime: [{ f: 784, at: 0, d: 0.5, type: "triangle" }, { f: 1175, at: 0.12, d: 0.6, type: "triangle" }],
  ghost: [{ f: 300, to: 600, at: 0, d: 0.5, type: "sine", gain: 0.12 }, { f: 600, to: 220, at: 0.5, d: 0.7, type: "sine", gain: 0.12 }],
  knock: [{ f: 120, to: 60, at: 0, d: 0.08, type: "triangle", gain: 0.2 }, { f: 120, to: 60, at: 0.18, d: 0.08, type: "triangle", gain: 0.2 }, { f: 120, to: 60, at: 0.36, d: 0.08, type: "triangle", gain: 0.2 }],
  thud: [{ f: 90, to: 40, at: 0, d: 0.25, type: "triangle", gain: 0.25 }],
  zap: [{ f: 1800, to: 120, at: 0, d: 0.25, type: "sawtooth", gain: 0.06 }],
};

export function playSound(name: string): Promise<void> {
  return play(SOUNDS[name] ?? SOUNDS.beep!);
}
