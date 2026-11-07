// Starts the real server as a child process. Stray text on standard output would break the protocol and fail this test.
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { quizContent } from "./mcp-helpers";

const root = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const playerBuilt = existsSync(path.join(root, "src", "export", "player-bundle.generated.ts"));

let dir: string;
let transport: StdioClientTransport;
let client: Client;
const protocolErrors: Error[] = [];
const text = (r: unknown) => (r as { content: { text: string }[] }).content.map((c) => c.text).join("\n");

beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "stackyard-stdio-"));
  transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "mcp/server.ts"], cwd: root, env: { PATH: process.env.PATH ?? "", STACKYARD_STACKS_DIR: dir }, stderr: "pipe" });
  client = new Client({ name: "stdio-test", version: "1" });
  client.onerror = (e) => protocolErrors.push(e);
  await client.connect(transport);
}, 60_000);

afterAll(async () => {
  await client.close().catch(() => undefined);
  await rm(dir, { recursive: true, force: true });
});

describe("the real server over standard input and output", () => {
  it("runs the demo path: list tools, create, validate, press, read, export", async () => {
    const started = Date.now();
    const { tools } = await client.listTools();
    expect(tools).toHaveLength(14);
    expect(Date.now() - started).toBeLessThan(3000);

    const created = await client.callTool({ name: "create_stack", arguments: { name: "Quiz", content: quizContent } });
    expect(text(created)).toContain("Created the stack");
    expect(text(await client.callTool({ name: "validate_stack", arguments: { stack: "Quiz" } }))).toContain("passed");
    const pressed = text(await client.callTool({ name: "press_button", arguments: { stack: "Quiz", button: "Check" } }));
    expect(pressed).toContain("Paris");
    expect(text(await client.callTool({ name: "read_fields", arguments: { stack: "Quiz", card: "Question" } }))).toContain("Waiting");

    if (playerBuilt) {
      const exported = JSON.parse(text(await client.callTool({ name: "export_stack", arguments: { stack: "Quiz" } })).split("\n\n")[1]!) as { path: string };
      expect(path.dirname(exported.path)).toBe(path.join(dir, "exports"));
      expect(await readFile(exported.path, "utf8")).toContain('id="stackyard-stack"');
    }
    expect(protocolErrors).toEqual([]);
  }, 60_000);

  it("exits by itself after the client closes", async () => {
    const pid = transport.pid;
    expect(pid).toBeTruthy();
    const closing = Date.now();
    await client.close();
    // The SDK waits 2 seconds for a child to leave before it kills it, so a faster close means it left by itself.
    expect(Date.now() - closing).toBeLessThan(1900);
    const alive = () => {
      try {
        process.kill(pid!, 0);
        return true;
      } catch {
        return false;
      }
    };
    for (let i = 0; i < 40 && alive(); i++) await new Promise((r) => setTimeout(r, 100));
    expect(alive()).toBe(false);
  }, 30_000);
});

describe("startup problems", () => {
  it("exits with code 1 and one plain line when the stack folder cannot be used", async () => {
    const blocker = path.join(dir, "not-a-folder");
    await writeFile(blocker, "x");
    const r = spawnSync(process.execPath, ["--import", "tsx", "mcp/server.ts"], { cwd: root, env: { ...process.env, STACKYARD_STACKS_DIR: path.join(blocker, "inside") }, encoding: "utf8", timeout: 30_000 });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("I can't use the folder");
    expect(r.stdout).toBe("");
  }, 40_000);
});
