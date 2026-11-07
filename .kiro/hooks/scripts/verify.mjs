// Stop hook: typecheck, then run the unit tests, using this project's own node_modules.
// It also writes test-results/hook-verify.log (git-ignored) with the environment it ran in,
// because this hook once failed in a way that could not be reproduced by hand.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Vitest fails every test file when it is started from a path with a lowercase drive letter (c:\...), so use C:\...
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..").replace(/^[a-z]:/, (d) => d.toUpperCase());
const env = { ...process.env };
// Keep a parent test runner's settings from leaking into this run.
for (const k of Object.keys(env)) if (/^(VITEST|VITE_TEST|NODE_OPTIONS)/i.test(k)) delete env[k];

const log = [`time: ${new Date().toISOString()}`, `cwd: ${process.cwd()}`, `root: ${root}`, `node: ${process.version}`, `NODE_OPTIONS: ${process.env.NODE_OPTIONS ?? "(unset)"}`, `VITEST vars: ${Object.keys(process.env).filter((k) => /vitest/i.test(k)).join(",") || "(none)"}`, `CI: ${process.env.CI ?? "(unset)"}`, `stdin is TTY: ${process.stdin.isTTY ?? false}`];

function run(name, script, args) {
  const r = spawnSync(process.execPath, [path.join(root, script), ...args], { cwd: root, env, encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
  log.push(`\n== ${name}: exit ${r.status}`, (r.stdout ?? "").slice(-3000), (r.stderr ?? "").slice(-3000));
  return r;
}

const tsc = run("typecheck", "node_modules/typescript/bin/tsc", ["--noEmit"]);
const vt = tsc.status === 0 ? run("unit tests", "node_modules/vitest/vitest.mjs", ["--run", "--reporter=dot"]) : null;

fs.mkdirSync(path.join(root, "test-results"), { recursive: true });
fs.writeFileSync(path.join(root, "test-results", "hook-verify.log"), log.join("\n"));

if (tsc.status !== 0) {
  console.error("Typecheck failed:\n" + (tsc.stdout ?? "").slice(-2500));
  process.exit(1);
}
if (vt && vt.status !== 0) {
  console.error("Unit tests failed (full environment and output are in test-results/hook-verify.log):\n" + ((vt.stdout ?? "") + (vt.stderr ?? "")).slice(-2500));
  process.exit(1);
}
console.log("typecheck clean, unit tests pass");
