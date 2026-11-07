// Counters for limits and statistics. Only numbers are stored, never prompts or stacks.

export interface CounterStore {
  /** Add 1 and return the new value. The key disappears after ttlSeconds. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  get(key: string): Promise<number>;
}

export class MemoryStore implements CounterStore {
  private m = new Map<string, { n: number; exp: number }>();
  constructor(private now: () => number = Date.now) {}
  async incr(key: string, ttl: number): Promise<number> {
    const cur = this.m.get(key);
    const n = cur && cur.exp > this.now() ? cur.n + 1 : 1;
    this.m.set(key, { n, exp: cur && cur.exp > this.now() ? cur.exp : this.now() + ttl * 1000 });
    return n;
  }
  async get(key: string): Promise<number> {
    const cur = this.m.get(key);
    return cur && cur.exp > this.now() ? cur.n : 0;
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
  async incr(key: string, ttl: number): Promise<number> {
    const n = Number(await this.cmd("INCR", key));
    if (n === 1) await this.cmd("EXPIRE", key, ttl);
    return n;
  }
  async get(key: string): Promise<number> {
    return Number((await this.cmd("GET", key)) ?? 0);
  }
}

export function storeFromEnv(env: Record<string, string | undefined>): CounterStore {
  const url = env.UPSTASH_REDIS_REST_URL ?? env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN ?? env.KV_REST_API_TOKEN;
  return url && token ? new UpstashStore(url, token) : new MemoryStore();
}
