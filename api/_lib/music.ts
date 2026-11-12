// Music for a mood, from Openverse (https://openverse.org, run by WordPress.org): its catalogue of openly licensed
// audio, here only music under CC0 or CC BY, so anyone may play it, including in a video, as long as it is credited.
// The page sends only a mood name from a fixed list (src/ai/mood.ts), never what the person wrote. Answers are cached
// for 12 hours, because Openverse allows anonymous apps 200 searches a day; OPENVERSE_TOKEN raises that.
// Everything Openverse returns is treated as untrusted: only tracks whose audio is on a known music host over HTTPS
// come back, text is trimmed, and links must be plain https.

import { isMood, MOODS, type Mood, type Track } from "../../src/ai/mood.js";
import type { CounterStore } from "./store.js";
import CATALOG from "../../src/ai/musicCatalog.json" with { type: "json" };

const CACHE_SECONDS = 12 * 3600;
// where the audio files may come from (also listed in the site's Content Security Policy, vercel.json media-src)
const AUDIO_HOST = /^https:\/\/[a-z0-9-]+\.storage\.jamendo\.com\//;
const LICENSES: Record<string, string> = { cc0: "CC0", by: "CC BY" };

const json = (body: unknown, status = 200, cache = "no-store") => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": cache } });
const clip = (s: unknown, n: number) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, n) : "");
const httpsOr = (s: unknown, fallback: string) => (typeof s === "string" && /^https:\/\/[^\s"<>]+$/.test(s) ? s.slice(0, 400) : fallback);

interface OpenverseAudio {
  id?: string;
  title?: string;
  creator?: string;
  creator_url?: string;
  license?: string;
  license_version?: string;
  license_url?: string;
  foreign_landing_url?: string;
  url?: string;
  duration?: number;
  source?: string;
  tags?: { name?: string }[];
}

/** Styles too harsh to sit under a lesson or a quiz, by the words in a track's name or its artist's. */
const HARSH = /\b(gabber|hardcore|hardstyle|metal|grind|noise|screamo?|thrash|dubstep|brutal|death|gore|kill\w*|blood|fuck\w*|shit)\b/i;
export const gentle = (t: Pick<Track, "title" | "creator">) => !HARSH.test(`${t.title} ${t.creator}`);

export function tracksFrom(results: OpenverseAudio[]): Track[] {
  const out: (Track & { instrumental: boolean })[] = [];
  for (const r of results) {
    const lic = LICENSES[r.license ?? ""];
    const seconds = Math.round((r.duration ?? 0) / 1000);
    if (!lic || typeof r.url !== "string" || !AUDIO_HOST.test(r.url) || seconds < 60 || seconds > 480) continue;
    const title = clip(r.title, 90);
    if (!title) continue;
    out.push({
      id: clip(r.id, 60),
      title,
      creator: clip(r.creator, 60) || "an unnamed artist",
      creatorUrl: httpsOr(r.creator_url, ""),
      license: `${lic} ${clip(r.license_version, 8)}`.trim(),
      licenseUrl: httpsOr(r.license_url, lic === "CC0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : "https://creativecommons.org/licenses/by/4.0/"),
      page: httpsOr(r.foreign_landing_url, ""),
      url: r.url,
      seconds,
      site: "Jamendo",
      instrumental: (r.tags ?? []).some((t) => t.name === "instrumental"),
    });
  }
  // Only songs without words, when there are enough: they sit under reading and clicking better, and no lyrics means
  // nothing unsuitable can be sung over a child's quiz. With too few, the backup search fills in.
  const words = out.filter((t) => t.instrumental && gentle(t));
  return words.slice(0, 16).map(({ instrumental: _i, ...t }) => (void _i, t));
}

async function search(q: string, token: string | undefined, f: typeof fetch): Promise<Track[] | null> {
  const url = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0,by&category=music&source=jamendo&page_size=20`; // 20 is the most an anonymous app may ask for
  try {
    const r = await f(url, { headers: { "User-Agent": "Stackyard (Kiroween 2026 entry)", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = (await r.json()) as { results?: OpenverseAudio[] };
    return tracksFrom(Array.isArray(j.results) ? j.results : []);
  } catch {
    return null;
  }
}

/** GET /api/music?mood=mysterious → { ok: true, mood, tracks: Track[] } */
export async function handleMusic(req: Request, store: CounterStore, env: Record<string, string | undefined>, f: typeof fetch = fetch): Promise<Response> {
  if (req.method !== "GET") return json({ ok: false, message: "That request was not understood." }, 405);
  const mood = new URL(req.url).searchParams.get("mood");
  if (!isMood(mood)) return json({ ok: false, message: "That request was not understood." }, 400);
  const key = `music:${mood}`;
  const cached = await store.getText?.(key).catch(() => null);
  if (cached) return json({ ok: true, mood, tracks: JSON.parse(cached) as Track[] }, 200, "public, max-age=600");
  const m = MOODS[mood as Mood];
  const shipped = ((CATALOG as Partial<Record<Mood, Track[]>>)[mood as Mood] ?? []).filter(gentle);
  let tracks = await search(m.query, env.OPENVERSE_TOKEN, f);
  if (tracks && tracks.length < 4) tracks = [...tracks, ...((await search(m.backup, env.OPENVERSE_TOKEN, f)) ?? [])];
  // Openverse busy or out of searches for today: the list that ships with Stackyard (scripts/music-catalog.ts)
  if (!tracks || !tracks.length) {
    if (!shipped.length) return json({ ok: false, message: "Music isn't available right now. Everything else works." }, 200);
    return json({ ok: true, mood, tracks: shipped }, 200, "public, max-age=600");
  }
  const seen = new Set(tracks.map((t) => t.id));
  const all = [...tracks, ...shipped.filter((t) => !seen.has(t.id))].slice(0, 24);
  await store.setText?.(key, JSON.stringify(all), CACHE_SECONDS).catch(() => undefined);
  return json({ ok: true, mood, tracks: all }, 200, "public, max-age=600");
}
