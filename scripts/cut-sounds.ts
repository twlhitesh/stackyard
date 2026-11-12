// Cuts the desk's sounds out of CC0 recordings from Freesound (sources and licences: public/sounds/CREDITS.md).
// Each cut: a window of the source, a low cut for room rumble, short fades so nothing clicks, then peak-normalized
// to -1 dBFS so every sound is clear and loud; the page sets the final level per sound (sound.ts).
// Also writes docs/research/sounds/envelopes.txt: each cut's level in 10 ms steps, to check the attack and the tail.
// Run: npx tsx scripts/cut-sounds.ts   (needs ffmpeg; set FF to its path if it is not on PATH)
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const FF = process.env.FF || "ffmpeg";
const SRC = "docs/research/sounds/src";
const OUT = "public/sounds";
mkdirSync(OUT, { recursive: true });
mkdirSync("docs/research/sounds/takes", { recursive: true });

interface Cut {
  out: string;
  src: string;
  /** seconds */
  at: number;
  len: number;
  fadeIn?: number;
  fadeOut?: number;
  /** low cut in Hz */
  hp?: number;
}

const HANDLING = `${SRC}/cd-handling-drops_ottoojala_876485.mp3`;
const ROM = `${SRC}/take-cd-from-rom_supersnd_402471.mp3`;
const TRAY = `${SRC}/tray-open-close_Ryding_109308.mp3`;


const CUTS: Cut[] = [
  // a disc dropped onto plastic: three takes, the first is the default "contact"
  { out: "disc-contact", src: HANDLING, at: 9.29, len: 0.34, fadeOut: 0.12, hp: 140 },
  { out: "cand-contact-b", src: HANDLING, at: 9.935, len: 0.34, fadeOut: 0.12, hp: 140 },
  { out: "cand-contact-c", src: HANDLING, at: 10.6, len: 0.34, fadeOut: 0.12, hp: 140 },
  // lifting a disc: the click of a disc coming off a hub, and two lighter handling clicks
  { out: "disc-pickup", src: ROM, at: 0.045, len: 0.17, fadeOut: 0.07, hp: 220 },
  { out: "cand-pickup-b", src: HANDLING, at: 5.995, len: 0.14, fadeOut: 0.06, hp: 220 },
  { out: "cand-pickup-c", src: HANDLING, at: 13.96, len: 0.12, fadeOut: 0.05, hp: 220 },
  // the tray: opening (eject) and closing, each ending in its clunk
  { out: "tray-open", src: TRAY, at: 0.11, len: 1.2, fadeIn: 0.01, fadeOut: 0.12, hp: 60 },
  { out: "tray-close", src: TRAY, at: 2.56, len: 1.3, fadeIn: 0.01, fadeOut: 0.15, hp: 60 },
  // (no spin-up: the only CC0 take is so quiet it needs +46 dB, which is mostly hiss; the drive reads in silence)
];

function filters(c: Cut): string {
  const f = [`atrim=start=${c.at}:duration=${c.len}`, "asetpts=PTS-STARTPTS", `highpass=f=${c.hp ?? 80}`];
  if (c.fadeIn) f.push(`afade=t=in:st=0:d=${c.fadeIn}`);
  else f.push("afade=t=in:st=0:d=0.002");
  f.push(`afade=t=out:st=${(c.len - (c.fadeOut ?? 0.05)).toFixed(3)}:d=${c.fadeOut ?? 0.05}`);
  return f.join(",");
}

const env: string[] = [];
for (const c of CUTS) {
  // pass 1: find the peak after filtering (ffmpeg prints it on stderr)
  const log = spawnSync(FF, ["-hide_banner", "-i", c.src, "-af", `${filters(c)},volumedetect`, "-ac", "1", "-f", "null", "-"], { encoding: "utf8" }).stderr;
  const peak = Number(/max_volume:\s*(-?[\d.]+) dB/.exec(log)?.[1] ?? "0");
  const gain = -1 - peak;
  // pass 2: write it, normalized, as 16-bit mono WAV (no second lossy step, and exact timing)
  // alternate takes stay out of the shipped folder; they are here to audition (docs/research/sounds/takes/)
  const file = c.out.startsWith("cand-") ? `docs/research/sounds/takes/${c.out}.wav` : `${OUT}/${c.out}.wav`;
  execFileSync(FF, ["-hide_banner", "-v", "error", "-y", "-i", c.src, "-af", `${filters(c)},volume=${gain.toFixed(2)}dB`, "-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", file]);
  // envelope in 10 ms steps, in dB
  const raw = execFileSync(FF, ["-v", "quiet", "-i", file, "-f", "f32le", "-"], { maxBuffer: 1 << 26 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const steps: string[] = [];
  for (let i = 0; i < x.length; i += 441) {
    let m = 0;
    for (let k = i; k < Math.min(x.length, i + 441); k++) m = Math.max(m, Math.abs(x[k]!));
    steps.push(String(Math.round(20 * Math.log10(Math.max(m, 1e-5)))));
  }
  env.push(`${c.out} (${c.len}s, gain ${gain.toFixed(1)} dB): ${steps.join(" ")}`);
  console.log(c.out, `${(readFileSync(file).length / 1024).toFixed(0)} KB`, `gain ${gain.toFixed(1)} dB`);
}
writeFileSync("docs/research/sounds/envelopes.txt", env.join("\n") + "\n");
