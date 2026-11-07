import { describe, expect, it } from "vitest";
import { capsuleView } from "../src/app/Capsule";
import type { Workspace } from "../src/app/store";
import { newStack } from "../src/model/types";

// What the status capsule shows, by state (Requirement 35). The most urgent state wins.
function ws(over: Partial<Workspace> = {}): Workspace {
  const stack = newStack("Haunted House");
  stack.cards.push({ id: 9, name: "Hall", script: "", background: 1, parts: [], fieldText: {} });
  return { stack, cardId: 9, mode: "browse", busy: false, aiStage: "", notice: null, saved: "saved", ...over } as unknown as Workspace;
}

describe("status capsule", () => {
  it("is small when idle and shows the stack and where you are", () => {
    const v = capsuleView(ws());
    expect(v).toMatchObject({ size: "compact", title: "Haunted House", detail: "2 / 2" });
    expect(v.live).toBe(""); // idle states are not read aloud
  });

  it("marks author mode", () => {
    expect(capsuleView(ws({ mode: "author" })).detail).toBe("2 / 2  Author");
  });

  it("grows tall for an AI request and shows its current step", () => {
    const v = capsuleView(ws({ aiStage: "Pressing every button again (attempt 2 of 3)", busy: true }));
    expect(v).toMatchObject({ size: "tall", tone: "ai", detail: "Pressing every button again (attempt 2 of 3)" });
  });

  it("offers Stop while a script runs", () => {
    expect(capsuleView(ws({ busy: true }))).toMatchObject({ size: "wide", tone: "busy", stop: true });
  });

  it("shows notices, and reads the important ones aloud", () => {
    expect(capsuleView(ws({ notice: { kind: "error", text: "A script stopped", id: 1 } }))).toMatchObject({ tone: "bad", mood: "oops", live: "A script stopped" });
    expect(capsuleView(ws({ notice: { kind: "find", text: "Not found", id: 2 } })).tone).toBe("bad");
    expect(capsuleView(ws({ notice: { kind: "sound", text: "chime", id: 3 } }))).toMatchObject({ title: 'Playing "chime"', live: "" });
    // the card view already announces card changes, so the capsule does not repeat them
    expect(capsuleView(ws({ notice: { kind: "card", text: "Hall, 2 of 2", id: 4 } }))).toMatchObject({ size: "compact", live: "" });
  });

  it("warns, and keeps warning, when the stack is not being saved", () => {
    const v = capsuleView(ws({ saved: "unsaved-memory" }));
    expect(v).toMatchObject({ tone: "bad", title: "Not saved in this browser" });
    expect(v.live).toContain("Export it");
  });

  it("puts a running AI request ahead of everything else", () => {
    expect(capsuleView(ws({ aiStage: "Writing the cards", busy: true, notice: { kind: "error", text: "x", id: 1 }, saved: "unsaved-memory" })).tone).toBe("ai");
  });

  it("shows the name of the app when no stack is open", () => {
    expect(capsuleView(ws({ stack: null }))).toMatchObject({ title: "Stackyard", mood: "sleep" });
  });
});
