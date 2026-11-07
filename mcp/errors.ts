// Plain-English failures. A ToolFail is always safe to show; anything else becomes the generic message.
export class ToolFail extends Error {}

export const UNEXPECTED = "Something went wrong inside Stackyard while doing that. Nothing was saved.";

export interface ToolResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

export type LogFn = (line: string) => void;

export const failure = (text: string): ToolResult => ({ content: [{ type: "text", text }], isError: true });

/** Run a tool. Expected failures become messages, unexpected ones are logged and hidden. */
export async function guard(name: string, stack: string, log: LogFn, fn: () => Promise<ToolResult>): Promise<ToolResult> {
  const started = Date.now();
  const done = (outcome: string) => log(`tool=${name} stack=${JSON.stringify(stack)} ms=${Date.now() - started} ${outcome}`);
  try {
    const result = await fn();
    done(result.isError ? "failed" : "ok");
    return result;
  } catch (e) {
    if (e instanceof ToolFail) {
      done("failed");
      return failure(e.message);
    }
    done(`error ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    return failure(UNEXPECTED);
  }
}
