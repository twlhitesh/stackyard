import { describe, expect, it } from "vitest";
import { HeadlessHost } from "../src/interpreter/host";
import { Runner } from "../src/interpreter/runner";
import { HyperTalkError } from "../src/interpreter/values";
import { makeButton, makeField, newStack, allocId, type Stack } from "../src/model/types";

/** A stack with 3 cards. Card 1 has a field "out" and a button "go". */
function setup(cardScript = "", buttonScript = "", stackScript = "") {
  const stack: Stack = newStack("Test");
  stack.script = stackScript;
  stack.cards[0]!.script = cardScript;
  for (let i = 0; i < 2; i++) stack.cards.push({ id: allocId(stack), name: i === 0 ? "second" : "third", script: "", background: 1, parts: [], fieldText: {} });
  const field = makeField(allocId(stack), "out", { x: 10, y: 10, w: 100, h: 20 });
  const button = makeButton(allocId(stack), "go", { x: 10, y: 40, w: 60, h: 20 }, buttonScript);
  stack.cards[0]!.parts.push(field, button);
  const host = new HeadlessHost();
  const runner = new Runner(stack, host);
  return { stack, host, runner, field, button, btn: { type: "part" as const, id: button.id, layer: "card" as const, owner: stack.cards[0]!.id } };
}

async function runButton(script: string) {
  const s = setup("", script);
  await s.runner.run("mouseUp", s.btn);
  return s;
}

describe("evaluator basics", () => {
  it("puts values into fields and does arithmetic", async () => {
    const s = await runButton('on mouseUp\n put 2 + 3 * 4 into field "out"\nend mouseUp');
    expect(s.field.text).toBe("14");
  });

  it("handles repeat with, if/else and concatenation", async () => {
    const s = await runButton(`on mouseUp
  put "" into r
  repeat with i = 1 to 5
    if i mod 2 = 0 then
      put i & "," after r
    else if i = 5 then
      put "five" after r
    end if
  end repeat
  put r into field "out"
end mouseUp`);
    expect(s.field.text).toBe("2,4,five");
  });

  it("counts down and supports exit repeat / next repeat", async () => {
    const s = await runButton(`on mouseUp
  put 0 into n
  repeat with i = 10 down to 1
    if i = 8 then next repeat
    if i = 5 then exit repeat
    add i to n
  end repeat
  put n into field "out"
end mouseUp`);
    expect(s.field.text).toBe("32"); // 10 + 9 + 7 + 6
  });

  it("uses chunks of text", async () => {
    const s = await runButton(`on mouseUp
  put "red,green,blue" into c
  put item 2 of c into a
  put word 2 of "one two three" into b
  put last char of "hello" into d
  put the number of items of c into n
  put "X" into item 3 of c
  put a & "|" & b & "|" & d & "|" & n & "|" & c into field "out"
end mouseUp`);
    expect(s.field.text).toBe("green|two|o|3|red,green,X");
  });

  it("passes messages up the path and respects pass", async () => {
    const s = setup('on mouseUp\n put "card" after field "out"\nend mouseUp', 'on mouseUp\n put "btn," into field "out"\n pass mouseUp\nend mouseUp');
    await s.runner.run("mouseUp", s.btn);
    expect(s.field.text).toBe("btn,card");
  });

  it("calls user functions and commands", async () => {
    const s = setup("", 'on mouseUp\n  shout "hi"\n  put double(21) into field "out"\nend mouseUp', 'function double n\n  return n * 2\nend double\non shout w\n  beep 2\nend shout');
    await s.runner.run("mouseUp", s.btn);
    expect(s.field.text).toBe("42");
    expect(s.host.beeps).toBe(2);
  });

  it("go changes cards and sends openCard", async () => {
    const s = setup("", "on mouseUp\n go to next card\nend mouseUp");
    s.stack.cards[1]!.script = 'on openCard\n put "opened" into global marker\nend openCard';
    s.stack.cards[1]!.script = "on openCard\n global marker\n put 1 into marker\nend openCard";
    await s.runner.run("mouseUp", s.btn);
    expect(s.runner.currentCardId).toBe(s.stack.cards[1]!.id);
    expect(s.runner.globals.get("marker")).toBe("1");
  });

  it("go next wraps from last to first", async () => {
    const s = setup();
    s.runner.currentCardId = s.stack.cards[2]!.id;
    await s.runner.runMessageBox("go next card");
    expect(s.runner.currentCardId).toBe(s.stack.cards[0]!.id);
  });

  it("go to a missing card sets the result and continues", async () => {
    const s = setup();
    await s.runner.runMessageBox('go to card "nowhere"');
    expect(s.runner.result).toBe("No such card.");
  });

  it("find goes to the card with the text", async () => {
    const s = setup();
    s.stack.cards[2]!.parts.push(makeField(allocId(s.stack), "x", { x: 0, y: 0, w: 50, h: 10 }, "Hello Ghost"));
    await s.runner.runMessageBox('find "ghost"');
    expect(s.runner.currentCardId).toBe(s.stack.cards[2]!.id);
    await s.runner.runMessageBox('find "nothing here"');
    expect(s.runner.result).toBe("not found");
  });

  it("message box evaluates expressions", async () => {
    const s = setup();
    await s.runner.runMessageBox("2 + 2");
    expect(s.host.messages.at(-1)).toBe("4");
  });

  it("answer and ask fill `it`", async () => {
    const s = await runButton('on mouseUp\n answer "Sure?" with "Yes" or "No"\n put it into field "out"\nend mouseUp');
    expect(s.field.text).toBe("Yes");
  });
});

describe("errors and limits", () => {
  const fails = async (script: string): Promise<HyperTalkError> => {
    const s = setup("", script);
    try {
      await s.runner.run("mouseUp", s.btn);
    } catch (e) {
      return e as HyperTalkError;
    }
    throw new Error("expected an error");
  };

  it("explains non-numbers", async () => {
    const e = await fails('on mouseUp\n put "apple" + 1 into x\nend mouseUp');
    expect(e.message).toContain("`apple` because it isn't a number");
    expect(e.line).toBe(2);
    expect(e.objectName).toBe('button "go"');
  });

  it("explains division by zero", async () => {
    expect((await fails("on mouseUp\n put 1 / 0 into x\nend mouseUp")).message).toBe("I can't divide by zero.");
  });

  it("explains unknown commands", async () => {
    expect((await fails("on mouseUp\n frobnicate 3\nend mouseUp")).message).toContain("I don't know how to `frobnicate`");
  });

  it("stops runaway loops", async () => {
    const e = await fails("on mouseUp\n repeat forever\n  add 1 to n\n end repeat\nend mouseUp");
    expect(e.message).toBeTruthy();
  });

  it("stops too much recursion", async () => {
    const e = await fails("on mouseUp\n boom\nend mouseUp\non boom\n boom\nend boom");
    expect(e.message).toBe("Too much recursion.");
  });

  it("honors a stop request", async () => {
    const s = setup("", "on mouseUp\n repeat forever\n  put 1 into x\n end repeat\nend mouseUp");
    s.host.tick = () => new Promise((r) => setTimeout(r, 0)); // like the browser, let timers run
    const run = s.runner.run("mouseUp", s.btn);
    setTimeout(() => s.runner.requestStop(), 20);
    await expect(run).rejects.toThrow("Stopped.");
  });
});
