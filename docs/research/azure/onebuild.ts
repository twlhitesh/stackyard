// One build through the real handler, with every provider call logged (kind, model, milliseconds).
import { readFileSync } from "node:fs";
import { buildDeps } from "../../../api/_lib/deps";
import { handleGenerate } from "../../../api/_lib/handler";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const deps = buildDeps({ ...env, NODE_ENV: "test" });
const inner = deps.provider;
deps.provider = {
  async generate(r) {
    const t0 = Date.now();
    const out = await inner.generate(r);
    console.log(`  provider ${r.model}: ${out.kind} in ${Date.now() - t0} ms`);
    return out;
  },
};
console.log("config:", JSON.stringify({ primary: deps.config.primaryModel, fallback: deps.config.fallbackModel, dailyBudget: deps.config.dailyBudget, visitorDailyLimit: deps.config.visitorDailyLimit, primaryTimeoutMs: deps.config.primaryTimeoutMs }));
const origin = "http://localhost:5173";
const res = await handleGenerate(new Request(origin + "/api/generate", { method: "POST", headers: { origin, host: "localhost:5173", "x-forwarded-for": "10.9.9.9", "content-type": "application/json" }, body: JSON.stringify({ mode: "create", text: "A tiny lemonade stand: click the lemons, the sugar and the jug, then sell a cup.", adult: true, attempt: 1 }) }), deps);
const j = await res.json() as Record<string, unknown>;
console.log("result:", JSON.stringify(j).slice(0, 300));
