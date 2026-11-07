// The AI vendor sits behind this interface, so another provider can be added later.

export interface ChatMessage {
  role: "user" | "model";
  text: string;
}

export type ProviderResult = { kind: "text"; text: string } | { kind: "blocked" } | { kind: "quota" } | { kind: "unavailable" };

export interface AIProvider {
  generate(req: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult>;
}

export class GeminiProvider implements AIProvider {
  constructor(private apiKey: string, private f: typeof fetch = fetch) {}

  async generate({ system, messages, model, signal }: { system: string; messages: ChatMessage[]; model: string; signal: AbortSignal }): Promise<ProviderResult> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    let res: Response;
    try {
      res = await this.f(url, {
        method: "POST",
        signal,
        headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
          generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 16384 },
        }),
      });
    } catch {
      return { kind: "unavailable" };
    }
    if (res.status === 429) return { kind: "quota" };
    if (res.status === 400 || res.status === 403) {
      // bad key or request: do not leak provider details, treat as unavailable
      return { kind: "unavailable" };
    }
    if (!res.ok) return { kind: "unavailable" };
    let data: {
      promptFeedback?: { blockReason?: string };
      candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
    };
    try {
      data = await res.json();
    } catch {
      return { kind: "unavailable" };
    }
    if (data.promptFeedback?.blockReason) return { kind: "blocked" };
    const cand = data.candidates?.[0];
    if (!cand) return { kind: "unavailable" };
    if (cand.finishReason && ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY"].includes(cand.finishReason)) return { kind: "blocked" };
    const text = (cand.content?.parts ?? []).map((p) => p.text ?? "").join("");
    return text ? { kind: "text", text } : { kind: "unavailable" };
  }
}
