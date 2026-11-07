// The Stack_Folder: stacks as JSON files. Every write goes through commit(), which keeps the
// file loadable and replaces it atomically. Paths are only ever built from readdir results or fileBase().
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadStack, loadStackText, saveStackText } from "../src/model/schema";
import type { Stack } from "../src/model/types";
import { ToolFail } from "./errors";
import { fileBase, withoutJson } from "./names";

export interface StackInfo {
  stack: string;
  title: string;
  cards: number;
  modified: string;
  problem?: string;
}

const MAX_LISTED = 200;
let tempCounter = 0;

/** Runs jobs with the same key one after the other. */
class KeyedLock {
  private tails = new Map<string, Promise<void>>();
  async run<T>(key: string, job: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const next = previous.then(job);
    const tail = next.then(() => undefined, () => undefined);
    this.tails.set(key, tail);
    try {
      return await next;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Write text to a temporary file next to the target, then rename it into place. */
export async function writeAtomic(file: string, text: string, label: string): Promise<void> {
  const temp = `${file}.tmp-${process.pid}-${++tempCounter}`;
  try {
    await writeFile(temp, text, "utf8");
    for (let attempt = 1; ; attempt++) {
      try {
        await rename(temp, file);
        return;
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (attempt >= 3 || (code !== "EPERM" && code !== "EBUSY")) throw e;
        await sleep(50);
      }
    }
  } catch {
    await unlink(temp).catch(() => undefined);
    throw new ToolFail(`I couldn't save ${label}. Another program may be using the file. Nothing was changed.`);
  }
}

export class StackStore {
  private locks = new KeyedLock();
  constructor(readonly dir: string, readonly exportDir: string) {}

  fileBase = fileBase;

  private async jsonFiles(): Promise<string[]> {
    try {
      return (await readdir(this.dir)).filter((f) => f.toLowerCase().endsWith(".json"));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  }

  async names(): Promise<string[]> {
    return (await this.jsonFiles()).map((f) => f.slice(0, -5)).sort((a, b) => a.localeCompare(b));
  }

  private async notFound(name: string): Promise<ToolFail> {
    const all = await this.names();
    const shown = all.slice(0, 30).join(", ") + (all.length > 30 ? ` and ${all.length - 30} more` : "");
    return new ToolFail(all.length ? `There is no stack called "${name}". The stacks are: ${shown}.` : `There is no stack called "${name}". There are no stacks yet. Use create_stack to make one.`);
  }

  /** Find the stack file whose name matches, ignoring letter case. The input is never joined into a path. */
  private async find(name: string): Promise<{ base: string; file: string }> {
    const wanted = fileBase(withoutJson(name)).toLowerCase();
    const files = wanted ? (await this.jsonFiles()).filter((f) => f.slice(0, -5).toLowerCase() === wanted) : [];
    if (files.length === 0) throw await this.notFound(name);
    const exact = files.find((f) => f.slice(0, -5) === withoutJson(name));
    if (files.length > 1 && !exact) throw new ToolFail(`Two stacks match "${name}": ${files.map((f) => f.slice(0, -5)).join(", ")}. Use the exact name.`);
    const chosen = exact ?? files[0]!;
    const file = path.join(this.dir, chosen);
    const rel = path.relative(this.dir, file);
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new ToolFail("That name doesn't point to a stack.");
    return { base: chosen.slice(0, -5), file };
  }

  private async read(base: string, file: string): Promise<Stack> {
    const result = loadStackText(await readFile(file, "utf8"));
    if (!result.ok) throw new ToolFail(`The file for "${base}" isn't a valid stack: ${result.error} Fix the file or remove it: ${file}`);
    return result.stack;
  }

  async load(name: string): Promise<{ stack: Stack; stackName: string }> {
    const { base, file } = await this.find(name);
    return { stack: await this.read(base, file), stackName: base };
  }

  async list(): Promise<StackInfo[]> {
    const entries = await Promise.all(
      (await this.jsonFiles()).map(async (f) => ({ f, modified: (await stat(path.join(this.dir, f))).mtime })),
    );
    entries.sort((a, b) => b.modified.getTime() - a.modified.getTime());
    return Promise.all(
      entries.slice(0, MAX_LISTED).map(async ({ f, modified }) => {
        const base = f.slice(0, -5);
        const info = { stack: base, modified: modified.toISOString() };
        const result = loadStackText(await readFile(path.join(this.dir, f), "utf8").catch(() => ""));
        return result.ok
          ? { ...info, title: result.stack.name, cards: result.stack.cards.length }
          : { ...info, title: "", cards: 0, problem: result.error };
      }),
    );
  }

  /** Check the stack loads again, then replace the file. */
  private async commit(file: string, base: string, stack: Stack): Promise<Stack> {
    const rebuilt = loadStack(JSON.parse(saveStackText(stack)));
    if (!rebuilt.ok) throw new ToolFail(rebuilt.error);
    await writeAtomic(file, saveStackText(rebuilt.stack), `"${base}"`);
    return rebuilt.stack;
  }

  async create(title: string, build: (title: string) => Stack, check?: (stack: Stack) => Promise<void>): Promise<{ stack: Stack; stackName: string; file: string }> {
    const base = fileBase(title);
    if (!base) throw new ToolFail("That name has no letters or digits I can use for a file name.");
    return this.locks.run(base.toLowerCase(), async () => {
      await mkdir(this.dir, { recursive: true });
      const taken = (await this.names()).find((n) => n.toLowerCase() === base.toLowerCase());
      if (taken) throw new ToolFail(`A stack called "${taken}" already exists, so I didn't overwrite it. Pick another name, or change that stack with the edit tools.`);
      const file = path.join(this.dir, `${base}.json`);
      const stack = build(title);
      await check?.(stack);
      return { stack: await this.commit(file, base, stack), stackName: base, file };
    });
  }

  /** Load, change a copy, check it, and save it. If anything fails, the file is untouched. */
  async update(name: string, change: (draft: Stack) => Stack | Promise<Stack>): Promise<{ stack: Stack; stackName: string }> {
    const { base, file } = await this.find(name);
    return this.locks.run(base.toLowerCase(), async () => {
      const draft = structuredClone(await this.read(base, file));
      return { stack: await this.commit(file, base, await change(draft)), stackName: base };
    });
  }
}
