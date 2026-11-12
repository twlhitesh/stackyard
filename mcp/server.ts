// Entry point: Stackyard MCP server over standard input and output.
// Standard output belongs to the protocol. Everything else goes to standard error.
import { readFileSync } from "node:fs";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createTracer, readTraceConfig } from "../api/_lib/trace";
import { resolveConfig } from "./config";
import { createStackyardServer } from "./create-server";

const say = (line: string) => process.stderr.write(`[stackyard] ${line}\n`);

async function checkFolder(dir: string): Promise<void> {
  try {
    await mkdir(dir, { recursive: true });
    const probe = path.join(dir, `.write-test-${process.pid}`);
    await writeFile(probe, "ok");
    await unlink(probe);
  } catch (e) {
    say(`I can't use the folder ${dir} for stacks: ${(e as NodeJS.ErrnoException).code ?? "unknown reason"}.`);
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const version = (JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8")) as { version: string }).version;
  // Langfuse keys may live in .env.local, which an editor-launched server does not otherwise see.
  try {
    process.loadEnvFile(path.join(repoRoot, ".env.local"));
  } catch {
    /* no .env.local: tracing simply stays off */
  }
  const config = resolveConfig(process.env, repoRoot, version);
  await checkFolder(config.stacksDir);
  const traceConfig = readTraceConfig(process.env);
  // one Langfuse session per server run, so an agent's whole conversation with Stackyard reads as one story
  const sessionId = `mcp-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}-${process.pid}`;
  const pending = new Set<Promise<void>>();
  const trace = traceConfig.enabled
    ? (name: string) => {
        const t = createTracer(traceConfig, name);
        t.context({ sessionId, tags: ["mcp"], judge: true });
        const flush = t.flush.bind(t);
        t.flush = (ms) => {
          const p: Promise<void> = flush(ms).finally(() => pending.delete(p));
          pending.add(p);
          return p;
        };
        return t;
      }
    : undefined;
  const server = createStackyardServer({ ...config, log: say, trace });
  if (trace) say("Langfuse tracing is on for tool calls");
  // give traces still on their way a moment to arrive before the process ends
  const leave = () => void Promise.race([Promise.allSettled([...pending]), new Promise((ok) => setTimeout(ok, 2000))]).then(() => process.exit(0));
  server.server.onclose = leave;
  process.stdin.on("end", leave);
  await server.connect(new StdioServerTransport());
  say(`ready, stacks in ${config.stacksDir}`);
}

process.on("uncaughtException", (e) => {
  say(`unexpected failure: ${e.stack ?? e.message}`);
  process.exit(1);
});
process.on("unhandledRejection", (e) => say(`unhandled problem: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`));

void main();
