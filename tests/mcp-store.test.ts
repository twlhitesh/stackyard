import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveConfig } from "../mcp/config";
import { ToolFail } from "../mcp/errors";
import { fileBase } from "../mcp/names";
import { findCard } from "../mcp/resolve";
import { plainIssue } from "../mcp/schemas";
import { StackStore } from "../mcp/store";
import { applyChanges } from "../src/ai/changes";
import { loadStackText } from "../src/model/schema";
import { newStack, type Stack } from "../src/model/types";

let dir: string;
let store: StackStore;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "stackyard-store-"));
  store = new StackStore(dir, path.join(dir, "exports"));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("resolveConfig", () => {
  const root = path.resolve("/repo");
  it("uses stacks for empty or blank values and resolves relative paths from the repo root", () => {
    expect(resolveConfig({}, root, "1").stacksDir).toBe(path.join(root, "stacks"));
    expect(resolveConfig({ STACKYARD_STACKS_DIR: "   " }, root, "1").stacksDir).toBe(path.join(root, "stacks"));
    expect(resolveConfig({ STACKYARD_STACKS_DIR: "my/stacks" }, root, "1").stacksDir).toBe(path.join(root, "my", "stacks"));
  });
  it("keeps absolute paths and puts exports inside the stack folder", () => {
    const abs = path.resolve(tmpdir(), "x");
    const c = resolveConfig({ STACKYARD_STACKS_DIR: abs }, root, "1");
    expect(c.stacksDir).toBe(abs);
    expect(c.exportDir).toBe(path.join(abs, "exports"));
  });
});

describe("fileBase", () => {
  it.each([
    ["Haunted House", "Haunted House"],
    ["a/b\\c:d", "abcd"],
    ["CON", "stack-CON"],
    ["nul.txt", "stack-nul.txt"],
    ["name. . ", "name"],
    ["..", ""],
    ["///", ""],
    ["   ", ""],
    ["Café 2", "Café 2"],
    // Node on Windows aborts the whole process (a libuv assertion) when a file name holds U+10FFFF.
    ["Quiz\u{10FFFF}", "Quiz"],
  ])("%j becomes %j", (title, base) => expect(fileBase(title)).toBe(base));
});

describe("StackStore", () => {
  it("creates, finds by any letter case, and refuses to overwrite", async () => {
    const created = await store.create("Quiz", newStack);
    expect(path.dirname(created.file)).toBe(dir);
    expect((await store.load("QUIZ")).stackName).toBe("Quiz");
    expect((await store.load("quiz.json")).stackName).toBe("Quiz");
    await expect(store.create("quiz", newStack)).rejects.toThrow(/already exists/);
  });
  it("reports a missing stack and a file that is not a stack, and leaves the bad file alone", async () => {
    await writeFile(path.join(dir, "Bad.json"), "{}");
    await expect(store.load("Missing")).rejects.toThrow(/The stacks are: Bad/);
    await expect(store.load("Bad")).rejects.toThrow(/isn't a valid stack/);
    expect(await readFile(path.join(dir, "Bad.json"), "utf8")).toBe("{}");
  });
  it("does not follow a name that looks like a path", async () => {
    for (const name of ["../x", "..\\x", "/etc/passwd", "C:\\Windows\\win.ini"]) await expect(store.load(name)).rejects.toBeInstanceOf(ToolFail);
  });
  it("keeps both changes when two updates to one stack run at once", async () => {
    await store.create("Race", newStack);
    const add = (card: string) => store.update("Race", (draft) => applyChanges(draft, { ops: [{ op: "addCard", card: { name: card } }] }).stack);
    await Promise.all([add("One"), add("Two"), add("Three")]);
    const { stack } = await store.load("Race");
    expect(stack.cards.map((c) => c.name).sort()).toEqual(["", "One", "Three", "Two"]);
  });
  it("leaves the file unchanged and no temporary files behind when the change throws", async () => {
    await store.create("Safe", newStack);
    const before = await readFile(path.join(dir, "Safe.json"), "utf8");
    await expect(store.update("Safe", () => { throw new ToolFail("no"); })).rejects.toThrow("no");
    const tooBig = (d: Stack) => { d.script = "x".repeat(6 * 1024 * 1024); return d; };
    await expect(store.update("Safe", tooBig)).rejects.toBeInstanceOf(ToolFail);
    expect(await readFile(path.join(dir, "Safe.json"), "utf8")).toBe(before);
    expect(await readdir(dir)).toEqual(["Safe.json"]);
    expect(loadStackText(before).ok).toBe(true);
  });
  it("lists newest first and keeps a broken file in the list with its problem", async () => {
    await store.create("Old", newStack);
    await new Promise((r) => setTimeout(r, 20));
    await store.create("New", newStack);
    await writeFile(path.join(dir, "Broken.json"), "nope");
    const list = await store.list();
    expect(list.map((i) => i.stack)[0]).toBe("Broken");
    expect(list.find((i) => i.stack === "Broken")?.problem).toBeTruthy();
    expect(list.filter((i) => !i.problem).map((i) => i.stack)).toEqual(["New", "Old"]);
  });
});

describe("resolve and schemas", () => {
  it("finds the same cards as applyChanges for a name, any letter case, and card N", () => {
    const s = newStack("S");
    const named = applyChanges(s, { ops: [{ op: "addCard", card: { name: "Second" } }] }).stack;
    for (const ref of ["Second", "SECOND", "second", "card 2", "Card 1", "CARD 2"]) {
      const mine = findCard(named, ref).card;
      const viaChanges = applyChanges(named, { ops: [{ op: "updateScript", target: { card: ref }, script: "" }] });
      expect(viaChanges.entries[0]!.cardId).toBe(mine.id);
    }
    expect(() => findCard(named, "card 9")).toThrow(/The cards are/);
  });
  it("words input mistakes in plain English", () => {
    expect(plainIssue({ code: "invalid_type", path: ["stack"], input: undefined, expected: "string" })).toBe("`stack` is required");
    expect(plainIssue({ code: "invalid_type", path: ["dry_run"], input: "x", expected: "boolean" })).toBe("`dry_run` must be true or false");
    expect(plainIssue({ code: "invalid_value", path: ["view"], values: ["outline", "full"] })).toBe("`view` must be one of: outline, full");
    expect(plainIssue({ code: "unrecognized_keys", keys: ["width"] })).toBe("these settings are not known: width");
    expect(plainIssue({ code: "too_big", path: ["name"], origin: "string", maximum: 100 })).toContain("100 characters");
  });
});
