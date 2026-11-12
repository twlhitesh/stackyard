// The mood of a description, for the music that plays while its disc burns and whenever that disc is in the drive.
// Plain word matching: instant, free, the same every time, and it works with the AI turned off. Only the mood's name
// is sent to the music search (api/_lib/music.ts); what the person wrote never leaves for the music service.

export const MOODS = {
  mysterious: { label: "Mysterious", query: "mysterious", backup: "cinematic" },
  playful: { label: "Playful", query: "quirky", backup: "happy" },
  cozy: { label: "Cozy", query: "jazz", backup: "relaxing" },
  calm: { label: "Calm", query: "relaxing", backup: "piano" },
  adventure: { label: "Adventurous", query: "epic", backup: "cinematic" },
  space: { label: "Spacey", query: "cinematic", backup: "ambient" },
  retro: { label: "Retro", query: "chiptune", backup: "happy" },
  fantasy: { label: "Magical", query: "fantasy", backup: "cinematic" },
  festive: { label: "Festive", query: "christmas", backup: "happy" },
  sad: { label: "Wistful", query: "sad", backup: "piano" },
} as const;
export type Mood = keyof typeof MOODS;
export const isMood = (x: unknown): x is Mood => typeof x === "string" && Object.hasOwn(MOODS, x);

// words that point to a mood; the mood with the most hits wins (ties go to the earlier one in this list)
const WORDS: [Mood, RegExp][] = [
  ["mysterious", /\b(haunt\w*|ghost\w*|spook\w*|myster\w*|detective|clue\w*|midnight|night|dark\w*|shadow\w*|secret\w*|crypt|graveyard|witch\w*|vampire|monster\w*|halloween|lighthouse|mansion|attic|curse\w*)\b/g],
  ["playful", /\b(quiz\w*|spelling|math\w*|times[- ]table|game\w*|puzzle\w*|kids?|child\w*|silly|funny|joke\w*|cat\w*|dog\w*|pet\w*|counter|score\w*|bee|trivia|riddle\w*|class\w*|school|lesson\w*)\b/g],
  ["cozy", /\b(bak\w*|kitchen|recipe\w*|cook\w*|caf[eé]\w*|coffee|tea|shop\w*|menu\w*|store|price\w*|till|market|soup|cake\w*|bread|cookie\w*|pantry|inventory)\b/g],
  ["calm", /\b(flash ?cards?|study\w*|learn\w*|plant\w*|garden\w*|diary|journal\w*|meditat\w*|breath\w*|rain|ocean|sea|beach|sleep\w*|calm|quiet|relax\w*|yoga|chore\w*|habit\w*)\b/g],
  ["adventure", /\b(adventure\w*|quest\w*|explor\w*|treasure|pirate\w*|journey|jungle|island|map\w*|escape|robot\w*|choose[- ]your[- ]own|hero\w*|knight\w*|battle\w*)\b/g],
  ["space", /\b(space|planet\w*|star\w*|rocket\w*|galax\w*|moon\w*|astronaut\w*|alien\w*|orbit\w*|mars|solar)\b/g],
  ["retro", /\b(arcade|retro|pixel\w*|8[- ]?bit|computer\w*|video ?game\w*|snake|pong|maze)\b/g],
  ["fantasy", /\b(dragon\w*|wizard\w*|magic\w*|fair(y|ies)|unicorn\w*|spell\w*|potion\w*|castle\w*|elf|elves|enchant\w*|kingdom)\b/g],
  ["festive", /\b(christmas|xmas|holiday\w*|snow\w*|winter|santa|gift\w*|new year)\b/g],
  ["sad", /\b(sad\w*|lonely|lost|goodbye|memor\w*|rememb\w*|grief|miss(ing)?)\b/g],
];

/** The mood for a description. Anything without a clear mood gets calm music. */
export function moodOf(text: string): Mood {
  const t = text.toLowerCase();
  let best: Mood = "calm";
  let hits = 0;
  for (const [m, re] of WORDS) {
    const n = t.match(re)?.length ?? 0;
    if (n > hits) (best = m), (hits = n);
  }
  return best;
}

/** One track from the music search, as the player needs it. Everything here is credited on screen. */
export interface Track {
  id: string;
  title: string;
  creator: string;
  creatorUrl: string;
  /** "CC0 1.0", "CC BY 3.0" */
  license: string;
  licenseUrl: string;
  /** the track's own page on the music site */
  page: string;
  /** the audio file */
  url: string;
  seconds: number;
  /** "Jamendo" */
  site: string;
}
