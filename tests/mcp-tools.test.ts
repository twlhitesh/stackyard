import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SAMPLES } from "../src/samples";
import { importStackText } from "../src/export/importFile";
import { loadStackText } from "../src/model/schema";
import { startHarness, quizContent, type Harness } from "./mcp-helpers";

let h: Harness;
beforeEach(async () => {
  h = await startHarness();
});
afterEach(async () => {
  await h.close();
});

const make = (name = "Quiz", extra: Record<string, unknown> = { content: quizContent }) => h.call("create_stack", { name, ...extra });
const bytes = (name: string) => readFile(path.join(h.dir, `${name}.json`), "utf8");

describe("tool list", () => {
  it("offers exactly the 14 tools, with short descriptions and read-only hints", async () => {
    const { tools } = await h.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["add_card", "add_part", "apply_changes", "create_stack", "export_stack", "get_language_reference", "list_stacks", "open_stack", "press_button", "read_fields", "run_script", "send_message", "set_script", "validate_stack"]);
    for (const t of tools) expect((t.description ?? "").length).toBeLessThanOrEqual(600);
    const readOnly = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort();
    expect(readOnly).toEqual(["get_language_reference", "list_stacks", "open_stack", "press_button", "read_fields", "run_script", "send_message", "validate_stack"]);
    expect(tools.filter((t) => t.annotations?.destructiveHint).map((t) => t.name).sort()).toEqual(["apply_changes", "set_script"]);
  });
});

describe("list_stacks and open_stack", () => {
  it("lists nothing, then the created stack; reports a broken file without failing", async () => {
    expect((await h.call("list_stacks")).text).toContain("There are no stacks yet");
    await make();
    const { writeFile } = await import("node:fs/promises");
    await writeFile(path.join(h.dir, "broken.json"), "not json");
    const list = (await h.call("list_stacks")).text;
    expect(list).toContain('"stack": "Quiz"');
    expect(list).toContain("problem");
  });
  it("opens an outline without script bodies and the full view with them", async () => {
    await make();
    const outline = (await h.call("open_stack", { stack: "quiz" })).text;
    expect(outline).toContain('Card 1 "Question"');
    expect(outline).not.toContain("put \"Paris\"");
    expect((await h.call("open_stack", { stack: "Quiz", view: "full" })).text).toContain("put");
    expect((await h.call("open_stack", { stack: "Quiz", card: "card 2" })).text).toContain('"End"');
  });
  it("says which stacks exist when the name is wrong", async () => {
    await make();
    const r = await h.call("open_stack", { stack: "Nope" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("The stacks are: Quiz");
  });
});

describe("create_stack", () => {
  it("makes a blank stack and copies every sample", async () => {
    expect((await make("Blank", {})).text).toContain("1 card");
    for (const s of SAMPLES) expect((await make(`From ${s.key}`, { from_sample: s.key })).isError).toBe(false);
  });
  it("refuses a taken name (any letter case), two sources, an empty name and a bad script", async () => {
    await make();
    expect((await make("QUIZ")).text).toContain("already exists");
    expect((await make("X", { from_sample: "welcome", content: quizContent })).text).toContain("not both");
    expect((await make("///", {})).text).toContain("no letters or digits");
    const bad = await make("Bad", { content: { cards: [{ name: "A", script: "on mouseUp\n  go to\nend mouseUp" }] } });
    expect(bad.isError).toBe(true);
    expect(bad.text).toContain("Nothing was saved");
    expect((await readdir(h.dir)).includes("Bad.json")).toBe(false);
  });
  it("rejects a misspelled input name", async () => {
    const r = await h.call("create_stack", { name: "Z", width: 3 });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("width");
  });
});

describe("edit tools", () => {
  beforeEach(async () => {
    await make();
  });
  it("add_card adds after a named card and add_part puts a button on it", async () => {
    const card = await h.call("add_card", { stack: "Quiz", name: "Middle", after: "Question" });
    expect(card.text).toContain("card 2 of 3");
    const part = await h.call("add_part", { stack: "Quiz", card: "Middle", part: { type: "button", name: "Go", script: "on mouseUp\n  -- go on\n  go to card \"End\"\nend mouseUp" } });
    expect(part.isError).toBe(false);
    expect((await h.call("open_stack", { stack: "Quiz", card: "Middle" })).text).toContain('button 1 "Go"');
  });
  it("add_part names the cards that exist when the card is wrong, and rejects a bad style", async () => {
    const missing = await h.call("add_part", { stack: "Quiz", card: "Nowhere", part: { type: "button" } });
    expect(missing.text).toContain('The cards are: "Question", "End"');
    const style = await h.call("add_part", { stack: "Quiz", card: "End", part: { type: "button", style: "fancy" } });
    expect(style.text).toContain("roundRect");
  });
  it("set_script stores the text exactly, and a syntax error changes nothing", async () => {
    const script = "on openCard\n  -- greet\n  put \"Hi\" into field \"Answer\"\nend openCard";
    expect((await h.call("set_script", { stack: "Quiz", object: { kind: "card", card: "Question" }, script })).text).toContain("4 lines");
    const before = await bytes("Quiz");
    expect(before).toContain("put \\\"Hi\\\" into field");
    const bad = await h.call("set_script", { stack: "Quiz", object: { kind: "stack" }, script: "on mouseUp\n  go to\nend mouseUp" });
    expect(bad.isError).toBe(true);
    expect(bad.text).toMatch(/Line \d+/);
    expect(await bytes("Quiz")).toBe(before);
    expect((await h.call("set_script", { stack: "Quiz", object: { kind: "part", card: "Question", part: "Nothing" }, script: "" })).text).toContain("There is no part");
  });
  it("apply_changes is all or nothing and can remove", async () => {
    const before = await bytes("Quiz");
    const failing = await h.call("apply_changes", { stack: "Quiz", ops: [{ op: "addCard", card: { name: "Extra" } }, { op: "removeCard", card: "Missing" }] });
    expect(failing.isError).toBe(true);
    expect(await bytes("Quiz")).toBe(before);
    const good = await h.call("apply_changes", { stack: "Quiz", ops: [{ op: "addCard", card: { name: "Extra" } }, { op: "removeCard", card: "End" }], summary: "Swap the last card." });
    expect(good.text).toContain("Applied 2 operations");
    expect(good.text).toContain("removed");
  });
  it("refuses removing the last card", async () => {
    const r = await h.call("apply_changes", { stack: "Quiz", ops: [{ op: "removeCard", card: "End" }, { op: "removeCard", card: "Question" }] });
    expect(r.text).toContain("at least one card");
  });
});

describe("reference, validate, run, read and export", () => {
  beforeEach(async () => {
    await make();
  });
  it("get_language_reference filters by name, shows details, and suggests names", async () => {
    expect((await h.call("get_language_reference", { name: "PUT", details: true })).text).toContain("Example:");
    expect((await h.call("get_language_reference", { kind: "message" })).text).toContain("MESSAGE");
    expect((await h.call("get_language_reference", { name: "zzzz" })).text).toContain("closest");
  });
  it("validate_stack passes the quiz and names the problem in a broken one", async () => {
    expect((await h.call("validate_stack", { stack: "Quiz" })).text).toContain("passed");
    await h.call("set_script", { stack: "Quiz", object: { kind: "card", card: "End" }, script: "on openCard\n  -- break\n  frobnicate now\nend openCard" });
    const r = await h.call("validate_stack", { stack: "Quiz" });
    expect(r.text).toContain("frobnicate");
  });
  it("press_button reports the sound and the changed field; read_fields agrees", async () => {
    const r = await h.call("press_button", { stack: "Quiz", button: "Check" });
    expect(r.text).toContain("ran without a problem");
    expect(r.text).toContain("chime");
    expect(r.text).toContain("Paris");
    expect((await h.call("read_fields", { stack: "Quiz" })).text).toContain("Waiting");
  });
  it("press_button refuses a field, a hidden button and a missing button; send_message rejects a bad name", async () => {
    expect((await h.call("press_button", { stack: "Quiz", button: "Answer" })).text).toContain("not a button");
    await h.call("add_part", { stack: "Quiz", card: "End", part: { type: "button", name: "Ghost", visible: false } });
    expect((await h.call("press_button", { stack: "Quiz", button: "Ghost", card: "End" })).text).toContain("hidden");
    expect((await h.call("press_button", { stack: "Quiz", button: "Nope" })).isError).toBe(true);
    expect((await h.call("send_message", { stack: "Quiz", message: "bad name" })).text).toContain("must start with a letter");
  });
  it("send_message says when nothing handled it", async () => {
    expect((await h.call("send_message", { stack: "Quiz", message: "mouseUp" })).text).toContain("Nothing handled it");
  });
  it("run_script runs lines, shows a bare expression, and reports a mistake without failing the call", async () => {
    expect((await h.call("run_script", { stack: "Quiz", script: "2 + 2" })).text).toContain('"4"');
    const multi = await h.call("run_script", { stack: "Quiz", script: "put \"a\" into field \"Answer\"\nput \"b\" after field \"Answer\"" });
    expect(multi.text).toContain("ab");
    const wrong = await h.call("run_script", { stack: "Quiz", script: "put 1 into field \"Missing\"" });
    expect(wrong.isError).toBe(false);
    expect(wrong.text).toContain("stopped with a problem");
  });
  it("run_script reports a dialog with the reply the headless host gave", async () => {
    const r = await h.call("run_script", { stack: "Quiz", script: "answer \"Ready?\" with \"Yes\" or \"No\"\nplay \"boing\"" });
    expect(r.text).toContain("Ready?");
    expect(r.text).toContain("\"reply\": \"Yes\"");
    expect(r.text).toContain("boing");
  });
  it("a script that never ends is stopped within 10 seconds", async () => {
    const started = Date.now();
    const r = await h.call("run_script", { stack: "Quiz", script: "put 0 into x\nrepeat forever\n  add 1 to x\nend repeat" });
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(r.text).toContain("ran too long");
  });
  it("export_stack writes one file, refuses a broken stack, and the file imports back equal", async () => {
    const r = await h.call("export_stack", { stack: "Quiz" });
    expect(r.isError).toBe(false);
    const html = await readFile(path.join(h.dir, "exports", "Quiz.html"), "utf8");
    const stored = loadStackText(await bytes("Quiz"));
    const imported = importStackText(html);
    expect(stored.ok && imported.ok && imported.stack).toEqual(stored.ok && stored.stack);
    await h.call("set_script", { stack: "Quiz", object: { kind: "card", card: "End" }, script: "on openCard\n  -- break\n  frobnicate now\nend openCard" });
    const refused = await h.call("export_stack", { stack: "Quiz" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("didn't export");
  });
  it("exports every sample and imports it back equal", async () => {
    for (const s of SAMPLES) {
      await make(s.name, { from_sample: s.key });
      const r = await h.call("export_stack", { stack: s.name });
      expect(r.isError, r.text).toBe(false);
      const html = await readFile(path.join(h.dir, "exports", `${s.name}.html`), "utf8");
      const stored = loadStackText(await bytes(s.name));
      const imported = importStackText(html);
      expect(imported.ok && stored.ok && imported.stack).toEqual(stored.ok && stored.stack);
    }
  });
});

describe("plain-English messages", () => {
  it("contains no JavaScript words in any error the other tests produced", async () => {
    const bad: [string, Record<string, unknown>][] = [
      ["open_stack", {}], ["open_stack", { stack: 5 }], ["open_stack", { stack: "x", view: "huge" }], ["open_stack", { stack: "x", extra: 1 }],
      ["add_card", { stack: "x", parts: new Array(30).fill({ type: "button" }) }], ["set_script", { stack: "x", object: { kind: "banana" }, script: "" }],
      ["create_stack", { name: "" }], ["send_message", { stack: "x", message: "m", args: new Array(11).fill("a") }], ["run_script", { stack: "x", script: "" }],
    ];
    const texts: string[] = [];
    for (const [tool, args] of bad) {
      let text = "";
      try {
        const r = await h.call(tool, args);
        text = r.text;
      } catch (e) {
        text = (e as Error).message;
      }
      texts.push(text);
    }
    const { errorTexts } = await import("./mcp-helpers");
    for (const t of [...texts, ...errorTexts]) expect(t, t).not.toMatch(/\b(undefined|null|NaN|exception|TypeError)\b/i);
    expect(texts.some((t) => t.includes("is required"))).toBe(true);
  });
});
