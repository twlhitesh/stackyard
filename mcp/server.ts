// Entry point: Stackyard MCP server over standard input and output.
// Standard output belongs to the protocol. Everything else goes to standard error.
import { readFileSync } from "node:fs";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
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
  const config = resolveConfig(process.env, repoRoot, version);
  await checkFolder(config.stacksDir);
  const server = createStackyardServer({ ...config, log: say });
  server.server.onclose = () => process.exit(0);
  process.stdin.on("end", () => process.exit(0));
  await server.connect(new StdioServerTransport());
  say(`ready, stacks in ${config.stacksDir}`);
}

process.on("uncaughtException", (e) => {
  say(`unexpected failure: ${e.stack ?? e.message}`);
  process.exit(1);
});
process.on("unhandledRejection", (e) => say(`unhandled problem: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`));

void main();
