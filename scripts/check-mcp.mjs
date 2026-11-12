// End-to-end check of the MCP server, driven the way Kiro drives it: start `mcp/server.ts` over standard input and
// output with the official SDK client, then build, try, break and export a stack through the tools.
// Uses a throwaway stacks folder. Run: npm run check:mcp   (exit 1 on any failure)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stackyard-mcp-check-"));
const env = { ...process.env, STACKYARD_STACKS_DIR: dir };
for (const k of Object.keys(env)) if (k.startsWith("LANGFUSE_")) delete env[k]; // never send check traffic anywhere
const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", "tsx", "mcp/server.ts"], env, stderr: "pipe" });
const client = new Client({ name: "stackyard-check", version: "1" });

let bad = 0;
const expect = (what, cond, detail = "") => {
  console.log(`${cond ? "ok  " : "FAIL"} ${what}${!cond && detail ? `\n     ${detail}` : ""}`);
  if (!cond) bad++;
};
const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  return { error: !!r.isError, text: r.content.map((c) => c.text).join("\n") };
};
const data = (r) => JSON.parse(r.text.slice(r.text.indexOf("{")));

try {
  await client.connect(transport);
  const tools = (await client.listTools()).tools.map((t) => t.name);
  expect("14 tools are listed", tools.length === 14, tools.join(", "));

  const ref = await call("get_language_reference", {});
  expect("the language reference is served", !ref.error && /COMMAND put/.test(ref.text));

  // a two-card quiz whose buttons share one handler in the stack script (HyperTalk's message path)
  const content = {
    name: "Check Quiz",
    script: 'on openStack\n  -- start with no points\n  global score\n  put 0 into score\nend openStack\n\non checkAnswer rightAnswer\n  -- compare the typed answer with the right one\n  global score\n  if trim(field "Answer") = rightAnswer then\n    add 1 to score\n    put "Right! Score:" && score into field "Message"\n  else\n    put "Not quite" into field "Message"\n  end if\nend checkAnswer',
    cards: [
      {
        name: "Q1",
        parts: [
          { type: "field", name: "Answer", x: 20, y: 20, w: 120, h: 30, text: "12", locked: false },
          { type: "field", name: "Message", x: 20, y: 60, w: 240, h: 30, text: "" },
          { type: "button", name: "Check", x: 20, y: 100, w: 100, h: 30, script: 'on mouseUp\n  -- check this answer\n  checkAnswer "12"\nend mouseUp' },
          { type: "button", name: "Next", x: 140, y: 100, w: 100, h: 30, script: "on mouseUp\n  -- go to the next question\n  go to next card\nend mouseUp" },
        ],
      },
      { name: "Done", parts: [{ type: "field", name: "Message", x: 20, y: 20, w: 240, h: 30, text: "The end" }] },
    ],
  };
  const created = await call("create_stack", { name: "Check Quiz", content });
  expect("create_stack builds a stack from content", !created.error, created.text);

  const press = await call("press_button", { stack: "Check Quiz", button: "Check" });
  expect("press_button runs a handler found on the stack script", !press.error && data(press).fields.some((f) => f.field === "Message" && f.text === "Right! Score: 1"), press.text.slice(0, 300));

  const next = await call("press_button", { stack: "Check Quiz", button: "Next" });
  expect("press_button reports the card it ended on", !next.error && data(next).endCard === "Done");

  const val = await call("validate_stack", { stack: "Check Quiz", thorough: true, checks: [{ do: ['press button "Check"'], expect: { field: "Message", equals: "Right! Score: 1" } }] });
  const v = data(val);
  expect("validate_stack passes and presses every button", v.ok && v.coverage.complete && v.coverage.checksPassed === 1, val.text.slice(0, 300));

  const chunk = await call("run_script", { stack: "Check Quiz", script: 'put "a b c" & return & "d e f" & return & "g h i" into x\nput the first word of the third line of x\nput the number of lines in x' });
  expect("chunk expressions read like the classic HyperTalk examples", !chunk.error && JSON.stringify(data(chunk).messageBox) === '["g","3"]', chunk.text.slice(0, 300));

  const moved = await call("run_script", { stack: "Check Quiz", script: 'set the loc of button "Next" to 200, 150\nput the loc of button "Next"\nset the rect of button "Next" to 10, 10, 90, 40\nput the rect of button "Next"' });
  expect("set the loc / rect moves a part (point and rectangle lists)", !moved.error && JSON.stringify(data(moved).messageBox) === '["200,150","10,10,90,40"]', moved.text.slice(0, 300));

  const lists = await call("run_script", {
    stack: "Check Quiz",
    script: [
      'put "milk" & return & "eggs" & return & "tea" into list',
      "delete line 2 of list",
      "put list",
      'put "pear,Apple,fig" into fruit',
      "sort items of fruit",
      "put fruit",
      'put "3,10,2,x" into scores',
      "sort items of scores descending numeric",
      "put scores",
      'put there is a card "Done"',
      'put there is no card "Nowhere"',
      'put there is a button "Nope"',
    ].join("\n"),
  });
  expect("delete, sort and there is work on real text and real cards", !lists.error && JSON.stringify(data(lists).messageBox) === JSON.stringify(["milk\ntea", "Apple,fig,pear", "10,3,2,x", "true", "true", "false"]), lists.text.slice(0, 400));

  // a headless run has no real pointer: it rests in the middle of the card, at 256,171
  const where = await call("run_script", { stack: "Check Quiz", script: 'put the mouseLoc\nput the clickH\nput the mouse\nput the clickLoc is within the rect of button "Check"\nput the clickLoc is within "0,0,512,342"\nput "600,10" is not within "0,0,512,342"' });
  expect("mouseLoc, clickH, the mouse and is within give card positions", !where.error && JSON.stringify(data(where).messageBox) === JSON.stringify(["256,171", "256", "up", "false", "true", "true"]), where.text.slice(0, 300));

  const pushPop = await call("run_script", { stack: "Check Quiz", script: 'push card\ngo to card "Done"\npop card\nput the name of this card' });
  expect("push card and pop card come back to the remembered card", !pushPop.error && data(pushPop).endCard === "Q1", pushPop.text.slice(0, 300));

  await call("add_card", { stack: "Check Quiz", name: "Game", script: 'on arrowKey theKey\n  -- steer the ship\n  if theKey is "right" then set the left of button "Ship" to the left of button "Ship" + 10\nend arrowKey', parts: [{ type: "button", name: "Ship", x: 100, y: 100, w: 40, h: 30, script: "on mouseUp\n  -- say hello\n  beep\nend mouseUp" }] });
  const steer = await call("send_message", { stack: "Check Quiz", message: "arrowKey", args: ["right"], to: { kind: "card", card: "Game" }, start_card: "Game" });
  expect("send_message delivers arrowKey to a card handler", !steer.error && data(steer).handled === true, steer.text.slice(0, 300));
  const steered = await call("run_script", { stack: "Check Quiz", start_card: "Game", script: 'arrowKey "right"\narrowKey "right"\nput the left of button "Ship"' });
  expect("an arrowKey handler steers a part (two presses move it 20 pixels)", !steered.error && JSON.stringify(data(steered).messageBox) === '["120"]', steered.text.slice(0, 300));

  await call("create_stack", { name: "Idle Bug", content: { cards: [{ name: "Field", script: "on idle\n  -- move the ball\n  add speed to x\nend idle" }] } });
  const idleBug = await call("validate_stack", { stack: "Idle Bug" });
  expect("validate_stack runs idle handlers and catches their mistakes", /idle handler/.test(idleBug.text) && /no value yet/.test(idleBug.text), idleBug.text.slice(0, 300));

  const broken = await call("set_script", { stack: "Check Quiz", object: { kind: "part", card: "Q1", part: "Check" }, script: "on mouseUp\n  put into\nend mouseUp" });
  expect("set_script refuses a script that does not parse, in plain English", broken.error && /Line 2/.test(broken.text) && /Nothing was saved/.test(broken.text), broken.text);

  const missing = await call("open_stack", { stack: "No Such Stack" });
  expect("a missing stack is a plain-English error", missing.error && /no stack called/i.test(missing.text));

  const exported = await call("export_stack", { stack: "Check Quiz" });
  const file = !exported.error ? data(exported).path : "";
  const html = file && fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  expect("export_stack writes one HTML file with the stack inside", html.includes("<html") && html.includes("Check Quiz"), exported.text);
} catch (e) {
  expect("the server ran", false, e instanceof Error ? e.message : String(e));
} finally {
  await client.close().catch(() => undefined);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(bad ? `\n${bad} problem${bad === 1 ? "" : "s"}.` : "\nok: MCP server checked end to end");
process.exit(bad ? 1 : 0);
