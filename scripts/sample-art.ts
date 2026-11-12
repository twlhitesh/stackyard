// Draws the art for the sample stacks with Stackyard's own art pipeline (FLUX.2 on Azure, then Atkinson
// dithering, then the vision model for hotspot boxes) and saves each picture as JSON in src/samples/art/.
// The prompts below are the whole art brief, kept here as evidence of how the samples were made.
// Run once: npx tsx scripts/sample-art.ts [name...]   (about $0.031 per picture)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { drawCard } from "../api/_lib/art";
import { readConfig } from "../api/_lib/config";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const art = readConfig(env).art;

export const BRIEFS: Record<string, { prompt: string; spots?: string[] }> = {
  "kitchen-door": { prompt: "The front of a small crooked cottage at midnight under a huge full moon. A round window glows on the left; a black cat sits on the doorstep in the middle; an old lantern hangs by the door; tall grass and a picket fence in front." },
  kitchen: {
    prompt: "Inside a cluttered cottage kitchen at midnight, seen from the front. Left: an old iron stove with a big kettle on top. Middle: a wooden table with an empty bowl, and a sleepy cat sitting on a stool behind it. Right: a tall cupboard with a glass jar of pickles on the shelf. Back wall, top middle: a small window with a crescent moon. A rug on the floor.",
    spots: ["the kettle on the stove", "the cat", "the jar of pickles", "the cupboard", "the window with the moon"],
  },
  "kitchen-feast": { prompt: "Close-up of a wooden kitchen table at midnight: a happy cat eating from a bowl in the middle, a plate with a sandwich and two pickles on the left, a plain steaming teacup on the right, a candle. Plain unlabeled dishes." },
  graveyard: { prompt: "A wide moonlit graveyard on a hill. Bottom: crooked tombstones and an iron fence across the whole width. Right: a twisted bare tree. Far left: a small old church with a bell tower. The top half is open night sky with a few small stars and wispy clouds, mostly empty." },
  poem: { prompt: "An old typewriter on a wooden writing desk, seen from the front, with a sheet of paper in it. Left: a stack of old books and an inkpot with a feather quill. Right: a candle and a small vase of flowers. Behind: a window with ivy. The top third of the picture is a plain light wall." },
  // the guided tour: the top half of each picture stays empty paper, for the card's title and text
  "tour-garden": { prompt: "A small moonlit cottage garden seen from the front. The whole top half of the picture is plain empty white paper with nothing drawn. Bottom half only: a low picket fence on the left, an old lantern on a post on the right, flowers and tufts of grass along the ground, a stepping-stone path in the middle." },
  "tour-meadow": { prompt: "A wide open meadow. The whole top two thirds of the picture is plain empty white paper. Bottom third only: a flat grassy field across the whole width with a few daisies, distant rounded hills on the horizon, a small windmill far away on the right." },
  "tour-stage": { prompt: "An old theatre stage seen from the audience. Heavy curtains hang on the far left and far right edges and a scalloped curtain edge along the very top. The middle of the stage is empty white. A wooden stage floor along the bottom with footlights." },
  "tour-desk": { prompt: "A writer's desk seen from the front. The whole top half is plain empty white paper. Bottom half only: a wooden desk with an oil lamp on the left, an open notebook and a pencil in the middle, a stack of books and a small potted plant on the right." },
  "tour-workshop": { prompt: "A tidy woodworking bench seen from the front. The whole top half is plain empty white paper. Bottom half only: a workbench with a hammer, a saw, a jar of brushes, a ball of string and a small wooden toy boat." },
  shop: { prompt: "A tiny old corner shop seen from behind the counter. On the counter: an old cash register on the left, brass weighing scales on the right, a row of big glass sweet jars in the middle. Behind: shelves of tins, bottles and paper bags. A shop bell above the door at the far right." },
};

mkdirSync("src/samples/art", { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BRIEFS);
await Promise.all(names.map(async (name) => {
  const b = BRIEFS[name]!;
  const spots = (b.spots ?? []).map((what, i) => ({ part: i + 1, what }));
  const r = await drawCard(art, b.prompt, spots, AbortSignal.timeout(90_000));
  if (r.kind !== "ok") return console.log(name, "failed:", r.kind);
  const boxes = Object.fromEntries(r.drawn.boxes.map((x) => [spots[x.part - 1]!.what, x.rect]));
  writeFileSync(`src/samples/art/${name}.json`, JSON.stringify({ picture: r.drawn.picture, boxes }));
  console.log(name, "saved;", Object.keys(boxes).length, "boxes", JSON.stringify(boxes));
}));
