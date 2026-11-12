// Where stacks live. STACKYARD_STACKS_DIR is the only variable this file reads (server.ts also reads LANGFUSE_* for tracing).
import path from "node:path";

export interface Config {
  stacksDir: string;
  exportDir: string;
  version: string;
}

export function resolveConfig(env: Record<string, string | undefined>, repoRoot: string, version: string): Config {
  const wanted = (env.STACKYARD_STACKS_DIR ?? "").trim() || "stacks";
  const stacksDir = path.isAbsolute(wanted) ? wanted : path.resolve(repoRoot, wanted);
  return { stacksDir, exportDir: path.join(stacksDir, "exports"), version };
}
