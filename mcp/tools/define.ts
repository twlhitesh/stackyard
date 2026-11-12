// One place that registers a tool: schema, annotations, and the guard around the handler.
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { z } from "zod";
import type { Stack } from "../../src/model/types";
import type { Tracer } from "../../api/_lib/trace";
import { guard, type LogFn, type ToolResult } from "../errors";
import type { StackStore } from "../store";

export type Exporter = (stack: Stack) => Promise<string>;

export interface ToolContext {
  server: McpServer;
  store: StackStore;
  exporter: Exporter;
  log: LogFn;
  /** Starts a Langfuse trace for one tool call; absent (or a no-op) when tracing is off. */
  trace?: (name: string) => Tracer;
}

export interface ToolSpec<S extends z.ZodObject> {
  title: string;
  /** At most 600 characters. */
  description: string;
  input: S;
  /** true: never changes any file. false: may write. */
  readOnly: boolean;
  /** true: can overwrite or remove existing content. */
  destructive?: boolean;
}

export function defineTool<S extends z.ZodObject>(ctx: ToolContext, name: string, spec: ToolSpec<S>, run: (args: z.infer<S>) => Promise<ToolResult>): void {
  const annotations = { title: spec.title, readOnlyHint: spec.readOnly, destructiveHint: spec.readOnly ? false : (spec.destructive ?? false), openWorldHint: false };
  const handler = async (args: z.infer<S>) => {
    const stack = (args as { stack?: unknown }).stack;
    const stackName = typeof stack === "string" ? stack : "";
    const tr = ctx.trace?.(name.replace(/_/g, "-"));
    const t0 = Date.now();
    const result = await guard(name, stackName, ctx.log, () => run(args));
    if (tr) {
      tr.step({
        name: "run-tool",
        type: "tool",
        start: t0,
        end: Date.now(),
        level: result.isError ? "WARNING" : undefined,
        message: result.isError ? result.content[0]?.text.slice(0, 300) : undefined,
        meta: { tool: name, readOnly: spec.readOnly, ok: !result.isError, stackNamed: stackName !== "" },
        input: args,
        output: result.content[0]?.text.slice(0, 4000),
      });
      tr.result({ input: args, output: { ok: !result.isError, reply: result.content[0]?.text.slice(0, 300) }, meta: { tool: name } });
      tr.score("tool_ok", result.isError ? 0 : 1);
      void tr.flush(); // the server keeps running, so the agent never waits for Langfuse
    }
    return result;
  };
  // The SDK's generic types are very deep for zod objects, so the call is cast once here.
  // The SDK still validates every input against `spec.input` at run time.
  const register = ctx.server.registerTool.bind(ctx.server) as (n: string, config: unknown, cb: unknown) => void;
  register(name, { title: spec.title, description: spec.description, inputSchema: spec.input, annotations }, handler);
}
