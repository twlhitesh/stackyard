// export_stack: validate, then write one offline HTML file with the shared export code.
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import type { Stack } from "../../src/model/types";
import { validateStack } from "../../src/validator/validate";
import { ToolFail } from "../errors";
import { fileBase } from "../names";
import { ok, plural } from "../reply";
import { stackArg } from "../schemas";
import { writeAtomic } from "../store";
import { defineTool, type Exporter, type ToolContext } from "./define";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const playerBundle = path.join(repoRoot, "src", "export", "player-bundle.generated.ts");

/** The real exporter loads the player bundle on demand, so a missing bundle doesn't stop the server from starting. */
export const defaultExporter: Exporter = async (stack: Stack) => {
  try {
    return await (await import("../../src/export/index")).stackFileText(stack);
  } catch (e) {
    if (!existsSync(playerBundle)) throw new ToolFail("The player that goes inside exported files hasn't been built yet. Run `npm run player` in the Stackyard folder, then try again.");
    throw e;
  }
};

export function registerExportTool(ctx: ToolContext): void {
  defineTool(ctx, "export_stack", {
    title: "Export as one HTML file",
    description: "Validate a stack (dry run on) and, if it passes, write it as one HTML file that runs offline with no AI. Returns the file path and size, not the content. Refuses a stack with problems and lists them.",
    input: z.object({ stack: stackArg }).strict(),
    readOnly: false,
  }, async ({ stack: name }) => {
    const { stack, stackName } = await ctx.store.load(name);
    const result = await validateStack(stack, { aiLimits: false });
    if (!result.ok) throw new ToolFail(`"${stackName}" has ${plural(result.issues.length, "problem")}, so I didn't export it:\n${result.issues.map((i) => `- ${i.where}${i.line ? `, line ${i.line}` : ""}: ${i.message}`).join("\n")}`);
    const text = await ctx.exporter(stack);
    await mkdir(ctx.store.exportDir, { recursive: true });
    const file = path.join(ctx.store.exportDir, `${fileBase(stack.name) || "stack"}.html`);
    await writeAtomic(file, text, "the exported file");
    const bytes = Buffer.byteLength(text, "utf8");
    return ok(`Exported "${stackName}" as one HTML file (${bytes} bytes).`, { path: file, bytes });
  });
}
