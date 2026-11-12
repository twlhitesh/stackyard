// Asks the AI function whether it can be used right now. Kept apart from the rest of the AI client so the
// website can show the answer without loading the code that checks generated stacks.

import type { StatusResponse } from "./protocol";

export async function fetchStatus(): Promise<StatusResponse | null> {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()) as StatusResponse;
  } catch {
    return null;
  }
}