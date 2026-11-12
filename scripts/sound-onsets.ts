// Finds the hits in each source recording: decodes with ffmpeg to mono 48 kHz floats, then lists every onset
// (a jump of the 5 ms envelope over the last 40 ms) with its peak level and a brightness figure (zero crossings).
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
const FF = process.env.FF!;
for (const f of readdirSync("docs/research/sounds/src").filter((x) => x.endsWith(".mp3"))) {
  const raw = execFileSync(FF, ["-v", "quiet", "-i", `docs/research/sounds/src/${f}`, "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const W = 240; // 5 ms
  const env: number[] = [];
  for (let i = 0; i + W <= x.length; i += W) { let m = 0; for (let k = 0; k < W; k++) m = Math.max(m, Math.abs(x[i + k]!)); env.push(m); }
  let peak = 0; for (const v of env) peak = Math.max(peak, v);
  const db = (v: number) => (20 * Math.log10(Math.max(v, 1e-6))).toFixed(1);
  console.log(`\n${f}: ${(x.length / 48000).toFixed(2)} s, peak ${db(peak)} dBFS`);
  let last = -100;
  for (let i = 8; i < env.length; i++) {
    let base = 0; for (let k = i - 8; k < i; k++) base = Math.max(base, env[k]!);
    if (env[i]! > base * 2.2 && env[i]! > peak * 0.08 && i - last > 16) {
      let p = 0, end = i; for (let k = i; k < Math.min(env.length, i + 60); k++) { p = Math.max(p, env[k]!); if (env[k]! > p * 0.06) end = k; }
      let zc = 0; const a = i * W, b = Math.min(x.length, a + 4800); for (let k = a + 1; k < b; k++) if ((x[k]! >= 0) !== (x[k - 1]! >= 0)) zc++;
      console.log(`  ${(i * 0.005).toFixed(3)} s  peak ${db(p)}  lasts ${((end - i) * 5)} ms  brightness ${Math.round(zc / 0.1 / 2)} Hz`);
      last = i;
    }
  }
}