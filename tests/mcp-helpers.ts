// Shared setup for the MCP tests: a real server and a real client joined by an in-memory pipe.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildStackFile } from "../src/export/exportFile";
import { createStackyardServer } from "../mcp/create-server";

export interface Harness {
  client: Client;
  dir: string;
  call: (name: string, args?: Record<string, unknown>) => Promise<{ text: string; isError: boolean }>;
  close: () => Promise<void>;
}

/** Collects every error message the tests produce, so one test can check them all for JavaScript words. */
export const errorTexts: string[] = [];

const fakeExporter = (stack: Parameters<typeof buildStackFile>[0]) => buildStackFile(stack, "/*player*/", "", "notices");

export async function startHarness(opts: { realExporter?: boolean } = {}): Promise<Harness> {
  const dir = await mkdtemp(path.join(tmpdir(), "stackyard-mcp-"));
  const server = createStackyardServer({ stacksDir: dir, exportDir: path.join(dir, "exports"), version: "test", ...(opts.realExporter ? {} : { exporter: fakeExporter }) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([server.connect(a), client.connect(b)]);
  const call: Harness["call"] = async (name, args = {}) => {
    try {
      const r = (await client.callTool({ name, arguments: args })) as { content: { type: string; text: string }[]; isError?: boolean };
      const text = r.content.map((c) => c.text).join("\n");
      if (r.isError) errorTexts.push(text);
      return { text, isError: r.isError === true };
    } catch (e) {
      // The SDK reports a few protocol-level mistakes (such as an unknown tool) as thrown errors.
      errorTexts.push((e as Error).message);
      return { text: (e as Error).message, isError: true };
    }
  };
  return { client, dir, call, close: async () => { await client.close(); await server.close(); await rm(dir, { recursive: true, force: true }); } };
}

/** A small quiz stack in the AI format; scripts follow the validator's AI limits. */
export const quizContent = {
  cards: [
    {
      name: "Question",
      parts: [
        { type: "field", name: "Answer", x: 20, y: 20, w: 300, h: 40, text: "Waiting" },
        { type: "button", name: "Check", x: 20, y: 80, w: 100, h: 30, script: "on mouseUp\n  -- show the answer\n  put \"Paris\" into field \"Answer\"\n  play \"chime\"\nend mouseUp" },
      ],
    },
    { name: "End", parts: [] },
  ],
};
