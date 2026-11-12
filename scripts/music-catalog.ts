// Builds the music that ships with Stackyard as a fallback (src/ai/musicCatalog.json): for each mood, up to 12
// instrumental tracks under CC0 or CC BY, found through Openverse with the same rules the live search uses
// (api/_lib/music.ts). The live search adds variety; this list means music still works if Openverse is busy.
// Run: npx tsx scripts/music-catalog.ts   (about 25 searches, spaced out to stay inside Openverse's limits)
import { writeFileSync } from "node:fs";
import { tracksFrom } from "../api/_lib/music";
import { MOODS, type Mood, type Track } from "../src/ai/mood";

const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function search(q: string, page = 1): Promise<Track[]> {
  for (let tries = 0; tries < 3; tries++) {
    const r = await fetch(`https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}&license=cc0,by&category=music&source=jamendo&page_size=20&page=${page}`);
    if (r.ok) return tracksFrom(((await r.json()) as { results: never[] }).results ?? []);
    console.log(`  ${q}: ${r.status}, waiting`);
    await wait(30_000);
  }
  return [];
}

const out: Partial<Record<Mood, Track[]>> = {};
for (const [mood, m] of Object.entries(MOODS) as [Mood, (typeof MOODS)[Mood]][]) {
  let list = await search(m.query);
  await wait(4000);
  if (list.length < 12) {
    list = [...list, ...(await search(m.query, 2))];
    await wait(4000);
  }
  if (list.length < 8) {
    list = [...list, ...(await search(m.backup))];
    await wait(4000);
  }
  const seen = new Set<string>();
  out[mood] = list.filter((t) => !seen.has(t.id) && seen.add(t.id)).slice(0, 12);
  console.log(mood, out[mood]!.length);
}
writeFileSync("src/ai/musicCatalog.json", JSON.stringify(out, null, 1) + "\n");
