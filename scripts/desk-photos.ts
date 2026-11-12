// Makes the photographs for the desk scene with FLUX.2 on Azure: a disc drive with its tray open and a few blank
// discs, all seen from straight above on black. Every picture is generated for Stackyard, so nothing is copied.
// The prompts are the whole brief, kept here as evidence. Raw PNGs go to docs/research/desk-art/raw/.
// Run: npx tsx scripts/desk-photos.ts [name...]   (about $0.03 per megapixel)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const env: Record<string, string> = Object.fromEntries(readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));

const PHOTO = "Top-down studio product photograph, the camera pointing straight down, perfectly flat orthographic view. Pure black background. Soft even studio light from the top left, crisp focus, photorealistic, high detail. Absolutely no text, no letters, no numbers, no logos, no labels, no brand marks anywhere.";

const BRIEFS: Record<string, { prompt: string; w: number; h: number }> = {
  drive: {
    w: 1024,
    h: 1536,
    prompt: `${PHOTO} A vintage beige 1990s computer CD drive lying flat, centered and perfectly symmetrical left to right, its disc tray slid fully open toward the bottom of the picture. Top part of the picture: the drive's plain steel top cover with two small screws, cut off by the top edge. Below it, a narrow beige plastic front bezel with a small rectangular eject button on the right and a tiny dark LED on the left. Below the bezel: the long open empty disc tray in matte black plastic, with one large shallow round recess for a disc, a smaller round step inside it, a small spindle hub in the exact center, and a straight rectangular slot from the hub down toward the front. At the very bottom: the tray's beige plastic front lip. The tray is about half as wide as the picture.`,
  },
  printable: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} One blank white inkjet-printable recordable CD lying flat, centered, filling most of the picture. Its whole top is a smooth matte white printable surface. Around the center hole: a narrow clear plastic ring and a thin silver stacking ring. A faint soft sheen.`,
  },
  silver: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} One blank silver recordable CD, label side up, lying flat, centered, filling most of the picture. Satin silver surface with very faint concentric rings and a soft rainbow sheen near the outer edge. Around the center hole: a clear plastic ring and a thin stacking ring. Nothing printed or written on it.`,
  },
  blue: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} One blank recordable CD with a deep blue dye top, label side up, lying flat, centered, filling most of the picture. Glossy cobalt blue surface with a soft sheen and very faint concentric rings. Around the center hole: a clear transparent plastic ring and a thin silver stacking ring. Nothing printed or written on it.`,
  },
  white: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} One blank white inkjet-printable recordable CD lying flat, centered, filling most of the picture. Its top is a smooth matte white printable surface from the outer edge in to a ring around the center. The center is clear transparent plastic around the hole, so the black background shows through it, with a thin silver stacking ring. Plain and clean, nothing printed.`,
  },
  // the burner: a second machine on the desk, where the AI writes new discs (DeskScene "burner")
  burner: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} A vintage late-1990s portable top-loading CD writer lying flat, centered, seen exactly from above. A rounded square body in warm beige plastic, the same beige as an old computer, slightly larger than a CD. Its lid is open and removed, so the round empty disc well is fully visible: a shallow circular recess of matte black plastic that fills most of the body, with a small silver spindle hub in the exact center. Along the bottom edge of the body: a narrow strip with a small blank dark green-grey LCD window on the left, two small round rubber buttons in the middle, and one tiny dark LED on the right. Simple, clean, symmetric, no cables.`,
  },
  // the composer: a chalk slate hanging from a branch in the middle of the desk, where you describe a new disc.
  // These two are seen from the front (they hang), unlike the desk things seen from above.
  branch: {
    w: 2048,
    h: 512,
    prompt: "Studio product photograph, front view, pure black background, soft warm light from the top left, crisp focus, photorealistic, high detail. One single weathered tree branch running horizontally across the whole width of the picture, from edge to edge, slightly arched, with dark grey-brown cracked bark, one small fork near the middle, a couple of short twigs, and five or six dry autumn leaves in burnt orange, amber and brown hanging from it. The branch fills the middle third of the picture's height. Absolutely no text, no letters, no logos.",
  },
  slate: {
    w: 1536,
    h: 1152,
    prompt: "Studio product photograph, perfectly straight front view, pure black background, soft even studio light from the top left, crisp focus, photorealistic, high detail. One old school chalkboard slate, landscape, centered and square to the camera, filling most of the picture: a warm honey-coloured wooden frame with softly rounded corners, a little worn, around a large flat matte charcoal-black slate surface that is completely clean and empty, with only the faintest grey chalk dust haze. Two small brass screw eyes are fixed in the top edge of the frame, one near each end. Nothing written, absolutely no text, no letters, no numbers, no logos.",
  },
  gold: {
    w: 1024,
    h: 1024,
    prompt: `${PHOTO} One blank gold recordable CD, label side up, lying flat, centered, filling most of the picture. Warm pale gold satin surface with very faint concentric rings and a soft sheen. Around the center hole: a clear plastic ring and a thin stacking ring. Nothing printed or written on it.`,
  },
};

mkdirSync("docs/research/desk-art/raw", { recursive: true });
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(BRIEFS);
await Promise.all(names.map(async (arg) => {
  // name:take:size, for example white:hd:2048 for a 2048 x 2048 take (4 megapixels, about $0.12)
  const [name, n = "1", size] = arg.split(":");
  const b = { ...BRIEFS[name!]! };
  if (size) b.w = b.h = Number(size.replace(/\D/g, ""));
  const r = await fetch(`${env.AZURE_AI_ENDPOINT}/providers/blackforestlabs/v1/flux-2-pro?api-version=preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.AZURE_AI_KEY}` },
    body: JSON.stringify({ model: env.AZURE_ART_DEPLOYMENT || "art", prompt: b.prompt, width: b.w, height: b.h, output_format: "png", num_images: 1 }),
    signal: AbortSignal.timeout(120_000),
  });
  const j: any = await r.json().catch(() => null);
  const b64 = j?.data?.[0]?.b64_json;
  if (!b64) return console.log(name, "failed", r.status, JSON.stringify(j).slice(0, 300));
  const file = `docs/research/desk-art/raw/${name}-${n}.png`;
  writeFileSync(file, Buffer.from(b64, "base64"));
  console.log(name, "saved", file);
}));
