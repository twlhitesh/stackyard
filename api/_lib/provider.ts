// The AI vendors sit behind this interface, so providers can be added or swapped by configuration.
// Azure AI Foundry is the primary; Groq is the backup. Both speak the OpenAI chat completions format.

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

export type ProviderResult = { kind: "text"; text: string; usage?: { input: number; output: number; reasoning?: number } } | { kind: "blocked" } | { kind: "quota" } | { kind: "unavailable" };

export interface AIProvider {
  generate(req: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult>;
}

export interface OpenAiCompatOptions {
  /** Full URL of the chat completions endpoint. */
  url: string;
  /** "api-key" for Azure, "bearer" for Groq. */
  auth: "api-key" | "bearer";
  key: string;
  /** Extra body fields this vendor accepts (for example Groq's include_reasoning). */
  extra?: Record<string, unknown>;
}

/** Any OpenAI-compatible chat endpoint. Asks for one JSON object, with low reasoning effort for speed. */
export class OpenAiCompatProvider implements AIProvider {
  constructor(private o: OpenAiCompatOptions, private f: typeof fetch = fetch) {}

  async generate({ system, messages, model, signal }: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult> {
    const body = JSON.stringify({
      model,
      // static text first, so the vendor's prompt cache can reuse it across requests
      messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role === "model" ? "assistant" : "user", content: m.text }))],
      response_format: { type: "json_object" },
      // Stackyard's own checker catches mistakes and asks again, so a quick answer beats a long think.
      reasoning_effort: "low",
      // The vendor counts this reserve against the per-minute quota the moment a request arrives, so it stays near
      // what a 20-card stack needs instead of the model's maximum.
      max_completion_tokens: 12000,
      ...this.o.extra,
    });
    const headers = { "Content-Type": "application/json", ...(this.o.auth === "api-key" ? { "api-key": this.o.key } : { Authorization: `Bearer ${this.o.key}` }) };
    let res: Response | undefined;
    // A busy minute answers 429 with retry-after. If it is a few seconds, wait and ask once more before giving up.
    for (let tries = 0; tries < 2; tries++) {
      try {
        res = await this.f(this.o.url, { method: "POST", signal, headers, body });
      } catch {
        return { kind: "unavailable" };
      }
      const wait = Number(res.headers.get("retry-after"));
      if (res.status !== 429 || tries === 1 || !(wait > 0 && wait <= 8)) break;
      await new Promise((ok) => setTimeout(ok, wait * 1000 + 250));
    }
    if (!res) return { kind: "unavailable" };
    if (res.status === 429) return { kind: "quota" };
    let data: {
      error?: { code?: string; failed_generation?: string };
      choices?: { finish_reason?: string; message?: { content?: string | null } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } };
    };
    try {
      data = await res.json();
    } catch {
      return { kind: "unavailable" };
    }
    if (!res.ok) {
      // Groq rejects JSON it thinks is malformed but returns the text. Stackyard's own lenient reader and
      // checker decide; if it really is broken, the person never sees it and the model is asked again.
      if (data.error?.code === "json_validate_failed" && data.error.failed_generation) return { kind: "text", text: data.error.failed_generation };
      if (data.error?.code === "content_filter" || data.error?.code === "content_policy_violation") return { kind: "blocked" };
      // spend limit reached on Groq, or credit gone on Azure: treat like a full quota so the backup is tried
      if (data.error?.code === "blocked_api_access" || res.status === 402 || res.status === 403) return { kind: "quota" };
      return { kind: "unavailable" };
    }
    const choice = data.choices?.[0];
    if (!choice) return { kind: "unavailable" };
    if (choice.finish_reason === "content_filter") return { kind: "blocked" };
    const text = choice.message?.content ?? "";
    const usage = data.usage ? { input: data.usage.prompt_tokens ?? 0, output: data.usage.completion_tokens ?? 0, reasoning: data.usage.completion_tokens_details?.reasoning_tokens } : undefined;
    return text ? { kind: "text", text, usage } : { kind: "unavailable" };
  }
}

/**
 * Picks a provider by the prefix of the model name: "azure:text" goes to the provider registered as "azure"
 * with model "text". This keeps the handler's primary-then-fallback logic unchanged.
 */
export class RouterProvider implements AIProvider {
  constructor(private routes: Record<string, AIProvider>) {}

  generate(req: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult> {
    const i = req.model.indexOf(":");
    const name = i > 0 ? req.model.slice(0, i) : "";
    const p = this.routes[name];
    if (!p) return Promise.resolve({ kind: "unavailable" });
    return p.generate({ ...req, model: req.model.slice(i + 1) });
  }
}

