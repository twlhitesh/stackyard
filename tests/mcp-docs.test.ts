import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startHarness, type Harness } from "./mcp-helpers";

const root = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const read = (p: string) => readFileSync(path.join(root, p), "utf8");

function filesIn(dir: string): string[] {
  return readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
const mcpFiles = filesIn("mcp").filter((f) => f.endsWith(".ts"));

let h: Harness;
beforeAll(async () => {
  h = await startHarness();
});
afterAll(() => h.close());

describe("agent guidance and Kiro settings", () => {
  it("the skill mentions every tool", async () => {
    const skill = read(".kiro/skills/stackyard-author/SKILL.md");
    expect(skill).toMatch(/^---\nname: stackyard-author\ndescription: .+\n---/);
    const { tools } = await h.client.listTools();
    for (const t of tools) expect(skill, t.name).toContain(t.name);
  });

  it("the example settings name only real read-only tools, and hold no secrets", async () => {
    const example = JSON.parse(read("mcp/mcp.example.json")) as { mcpServers: { stackyard: { command: string; env: Record<string, string>; autoApprove: string[] } } };
    const entry = example.mcpServers.stackyard;
    expect(entry.command).toBe("node");
    expect(Object.keys(entry.env)).toEqual(["STACKYARD_STACKS_DIR"]);
    const { tools } = await h.client.listTools();
    const readOnly = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort();
    expect([...entry.autoApprove].sort()).toEqual(readOnly);
  });

  it.skipIf(!existsSync(path.join(root, ".kiro/settings/mcp.json")))("the workspace settings match the example", () => {
    expect(JSON.parse(read(".kiro/settings/mcp.json")).mcpServers.stackyard).toEqual(JSON.parse(read("mcp/mcp.example.json")).mcpServers.stackyard);
  });

  it("the npm script starts the same command", () => {
    expect(JSON.parse(read("package.json")).scripts.mcp).toBe("node --import tsx mcp/server.ts");
  });

  it("every tool input has a description", async () => {
    const { tools } = await h.client.listTools();
    for (const t of tools) for (const [key, prop] of Object.entries((t.inputSchema.properties ?? {}) as Record<string, { description?: string }>)) expect(prop.description, `${t.name}.${key}`).toBeTruthy();
  });
});

describe("shared code only", () => {
  it("has no eval, no new Function, and no imports of the app, the player or the API", () => {
    for (const f of mcpFiles) {
      const text = read(f);
      expect(text, f).not.toMatch(/\beval\(|new Function\b/);
      expect(text, f).not.toMatch(/from ["'][^"']*(src\/app|src\/player|\/api\/|\.\.\/api)/);
    }
  });

  it("only reaches src modules that avoid the DOM (src/export/index.ts is loaded on demand for stackFileText only)", () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const text = read(file);
      if (file.startsWith("src")) expect(text, file).not.toMatch(/\b(document\.(getElementById|createElement|body|querySelector)|window\.(location|addEventListener|open)|localStorage|sessionStorage)\b/);
      for (const m of text.matchAll(/(?:from|import\()\s*["'](\.[^"']+)["']/g)) {
        const target = path.join(path.dirname(file), m[1]!).replace(/\\/g, "/");
        const resolved = [`${target}.ts`, `${target}/index.ts`].find((c) => existsSync(path.join(root, c)));
        if (resolved && resolved !== "src/export/index.ts" && resolved !== "src/export/player-bundle.generated.ts") visit(resolved);
      }
    };
    for (const f of mcpFiles) visit(f.replace(/\\/g, "/"));
    expect([...seen].some((f) => f === "src/interpreter/runner.ts")).toBe(true);
  });

  it("keeps mcp/ small", () => {
    const lines = mcpFiles.reduce((n, f) => n + read(f).split("\n").length, 0);
    expect(lines).toBeLessThan(1500);
  });
});
