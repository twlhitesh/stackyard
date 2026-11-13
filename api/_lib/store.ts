// Counters for limits and statistics, plus a small cache of finished pictures.
// Only numbers and generated pictures are stored, never prompts in readable form, stacks or people.

export interface CounterStore {
  /** Add `by` (default 1) and return the new value. The key disappears after ttlSeconds. */
  incr(key: string, ttlSeconds: number, by?: number): Promise<number>;
  get(key: string): Promise<number>;
  /** Text values, used for the picture cache. Optional: a store without them simply never caches. */
  getText?(key: string): Promise<string | null>;
  setText?(key: string, value: string, ttlSeconds: number): Promise<void>;
}

export class MemoryStore implements CounterStore {
  private m = new Map<string, { n: number; exp: number }>();
  private t = new Map<string, { v: string; exp: number }>();
  constructor(private now: () => number = Date.now) {}
  async incr(key: string, ttl: number, by = 1): Promise<number> {
    const cur = this.m.get(key);
    const live = cur && cur.exp > this.now();
    const n = (live ? cur.n : 0) + by;
    this.m.set(key, { n, exp: live ? cur.exp : this.now() + ttl * 1000 });
    return n;
  }
  async get(key: string): Promise<number> {
    const cur = this.m.get(key);
    return cur && cur.exp > this.now() ? cur.n : 0;
  }
  async getText(key: string): Promise<string | null> {
    const cur = this.t.get(key);
    return cur && cur.exp > this.now() ? cur.v : null;
  }
  async setText(key: string, value: string, ttl: number): Promise<void> {
    if (this.t.size > 200) this.t.delete(this.t.keys().next().value!);
    this.t.set(key, { v: value, exp: this.now() + ttl * 1000 });
  }
}

/** Upstash Redis over its REST API (free tier). */
export class UpstashStore implements CounterStore {
  constructor(private url: string, private token: string, private f: typeof fetch = fetch) {}
  private async cmd(...args: (string | number)[]): Promise<unknown> {
    const r = await this.f(this.url, { method: "POST", headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
    if (!r.ok) throw new Error(`store ${r.status}`);
    return ((await r.json()) as { result: unknown }).result;
  }
  /** One round trip: add, then set the lifetime only if the key has none (NX), so a key can never be left without an expiry. */
  async incr(key: string, ttl: number, by = 1): Promise<number> {
    const r = await this.f(`${this.url}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" }, body: JSON.stringify([["INCRBY", key, by], ["EXPIRE", key, ttl, "NX"]]) });
    if (!r.ok) throw new Error(`store ${r.status}`);
    const first = ((await r.json()) as { result?: unknown; error?: string }[])[0];
    if (!first || first.error) throw new Error("store error");
    return Number(first.result);
  }
  async get(key: string): Promise<number> {
    return Number((await this.cmd("GET", key)) ?? 0);
  }
  async getText(key: string): Promise<string | null> {
    const v = await this.cmd("GET", key);
    return typeof v === "string" ? v : null;
  }
  async setText(key: string, value: string, ttl: number): Promise<void> {
    await this.cmd("SET", key, value, "EX", ttl);
  }
}

export function storeFromEnv(env: Record<string, string | undefined>): CounterStore {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? new UpstashStore(url, token) : new MemoryStore();
}
