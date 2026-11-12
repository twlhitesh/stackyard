// Whether the AI helper can be used right now, in one sentence. Shared by the website and the computer.
// One request serves every component that asks: the status is fetched the first time anyone needs it.

import { useEffect, useSyncExternalStore } from "react";
import { fetchStatus } from "../ai/status";
import type { StatusResponse } from "../ai/protocol";

let status: StatusResponse | null | undefined;
let started = false;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));

function start(): void {
  if (started) return;
  started = true;
  void fetchStatus().then((r) => {
    status = r;
    subs.forEach((f) => f());
  });
}

/** undefined while checking, null when the function could not be reached. */
export function useStatus(): StatusResponse | null | undefined {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, () => status);
}

/** Why the AI can't be used, or "" when it can. */
export function unavailableText(s: StatusResponse | null | undefined): string {
  if (s === null) return "Couldn't reach the AI. Everything else works without it.";
  if (s?.state === "off") return "The AI is switched off right now. Everything else works without it.";
  if (s?.state === "out_of_quota") return "The AI is out of requests for today and resets at midnight Pacific Time. Everything else works without it. If you have an access code, use AI > I have an access code.";
  return "";
}

export function aiLine(s: StatusResponse | null | undefined): string {
  if (s === undefined) return "Checking the AI...";
  if (s?.state === "available" && s.practice) return "Practice AI: every burn makes the same test quiz.";
  if (s?.state === "available") return "The AI is ready.";
  return unavailableText(s);
}