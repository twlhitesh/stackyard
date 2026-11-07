// Sample stack: How Stackyard Was Built (Requirement 34).
// Each card says what one Kiro feature did and names real files. A line that starts with "File: " is checked
// by tests/howBuilt.test.ts, which fails if the file is not in the repository. Keep the cards honest.

import type { Stack } from "../model/types";
import { Bitmap } from "./bitmap";
import { build } from "./builder";

const next = (effect = "wipe left") => `on mouseUp\n  -- go to the next card\n  visual effect ${effect}\n  go to next card\nend mouseUp`;
const prev = (effect = "wipe right") => `on mouseUp\n  -- go to the card before this one\n  visual effect ${effect}\n  go to prev card\nend mouseUp`;

/** A button that shows a short note in the Note field, and hides it on the next click. Notes must not contain double quotes. */
const reveal = (note: string) =>
  `on mouseUp\n  -- show the note, or hide it if it is showing\n  if field "Note" is empty then\n    put "${note}" into field "Note"\n  else\n    put "" into field "Note"\n  end if\nend mouseUp`;

interface Page {
  name: string;
  title: string;
  body: string;
  files: string[];
  note: string;
}

const PAGES: Page[] = [
  {
    name: "Start",
    title: "How Stackyard Was Built",
    body: "This stack has one card for each Kiro feature the project used. Each card names real files in the repository, and a test checks that they exist. Some cards say what did not work or is not proven. Press Next.",
    files: ["docs/build-log.md", "README.md"],
    note: "The build log was written while the work happened. It records failures too.",
  },
  {
    name: "Steering",
    title: "Steering",
    body: "Steering files are notes that Kiro reads when it works on the project. Three of them hold the product idea, the hackathon rules and the tech rules, so every new chat starts from the same facts.",
    files: [".kiro/steering/product.md", ".kiro/steering/kiroween-2026.md", ".kiro/steering/tech.md"],
    note: "One rule from tech.md: scripts are never turned into JavaScript. One from product.md: stacks made for players contain no AI.",
  },
  {
    name: "Specs",
    title: "Specs, not just chat",
    body: "A spec is requirements, then a design, then a task list, all written before the code. Stackyard has two: stackyard-core for the app and stackyard-mcp for the agent server. Writing requirements first showed the Gemini age and region rules before any code existed.",
    files: [".kiro/specs/stackyard-core/requirements.md", ".kiro/specs/stackyard-core/design.md", ".kiro/specs/stackyard-core/tasks.md", ".kiro/specs/stackyard-mcp/requirements.md"],
    note: "The build log has no side-by-side test of spec work against free chat, so this card gives no numbers for that.",
  },
  {
    name: "Hooks",
    title: "Hooks",
    body: "A hook runs by itself when something happens. Four are set up: one blocks secrets from being written, one re-runs the language reference tests when the interpreter changes, one checks types and tests when the agent stops, and one asks for a build log entry after each spec task.",
    files: [".kiro/hooks/guard-secrets.json", ".kiro/hooks/reference-drift.json", ".kiro/hooks/verify-on-stop.json", ".kiro/hooks/build-log.json"],
    note: "Two of the hooks call small scripts. They live in .kiro/hooks/scripts.",
  },
  {
    name: "Hooks, honestly",
    title: "Hooks: what really happened",
    body: "Only verify-on-stop has a recorded run. It once reported every test file failing with a crash inside the test runner. Nobody could repeat that by hand, so a script now saves the environment of each run. For the other three hooks the build log records no run.",
    files: ["docs/build-log.md", ".kiro/hooks/verify-on-stop.json", ".kiro/hooks/scripts/verify.mjs"],
    note: "The cause was never found. Two test runs overlapping is one guess, and it is not proven.",
  },
  {
    name: "MCP server",
    title: "MCP server",
    body: "MCP lets an AI agent use tools. Stackyard has its own MCP server. An agent can make a stack, set a script, check it, press a button, read a field and export one file. A skill file tells an agent how to use it.",
    files: ["mcp/server.ts", "mcp/create-server.ts", "mcp/mcp.example.json", ".kiro/skills/stackyard-author/SKILL.md", "tests/mcp-stdio.test.ts"],
    note: "mcp.example.json is a setup to copy into Kiro's MCP settings. No settings file is committed, and no run of Kiro calling the server is recorded. The stdio test uses a plain test client.",
  },
  {
    name: "Property tests",
    title: "Property-based testing",
    body: "A property test checks a rule against hundreds of random inputs instead of one example. Stackyard tests rules such as: formatting a script twice changes nothing, saving then loading a stack gives the same stack, and a failed edit leaves the files as they were.",
    files: ["tests/chunks.test.ts", "tests/parser.test.ts", "tests/validator.test.ts", "tests/changeset-properties.test.ts", "tests/mcp-properties.test.ts"],
    note: "The build log lists bugs that plain unit tests caught. It records none that a property test caught.",
  },
  {
    name: "Not used",
    title: "What was not used",
    body: "Kiro has more features than this project used. The repository holds no Kiro power and no Kiro Crew app. The build log does not record any use of the Kiro command line.",
    files: ["docs/build-log.md", ".kiro/steering/kiroween-2026.md"],
    note: "A power is a packaged add-on for Kiro. A Crew app is a separate app. Neither is part of this repository.",
  },
  {
    name: "Not proven",
    title: "What is not proven",
    body: "As of the last build log entry: the AI co-author has not been run against the real Gemini service, only against a fake one in tests. Three hooks have no recorded run. Kiro calling the MCP server is not recorded.",
    files: ["docs/build-log.md", "README.md"],
    note: "This list can go out of date. The build log is the place to look for newer entries.",
  },
];

export function howStackyardWasBuilt(): Stack {
  const s = build("How Stackyard Was Built");
  const cover = new Bitmap();
  for (let i = 0; i < 5; i++) cover.rect(24 + i * 14, 268 - i * 3, 64, 26, 4, 0).frame(24 + i * 14, 268 - i * 3, 64, 26, 2);
  cover.line(116, 280, 122, 287, 3).line(122, 287, 136, 268, 3);
  PAGES.forEach((p, i) => {
    const first = i === 0;
    const last = i === PAGES.length - 1;
    const files = p.files.map((f) => `File: ${f}`);
    const card = s.card(p.name);
    if (first) card.picture(cover.toPicture("A pile of cards with a check mark"));
    card.field("Title", 20, 10, 472, 32, p.title, { style: "transparent", size: first ? 24 : 20 })
      .graphic("rect", 20, 44, 472, 2, 4)
      .field("Body", 20, 52, 472, 72, p.body, { style: "transparent" })
      .field("Files", 20, 128, 472, 12 + 17 * files.length, files.join("\n"), { style: "rectangle", size: 12 })
      .field("Note", 20, 128 + 12 + 17 * files.length + 6, 472, 46, "", { style: "transparent", size: 12 })
      .button("Show note", 196, 296, 120, 28, reveal(p.note));
    if (!first) card.button("Back", 20, 296, 80, 28, prev());
    if (!last) card.button("Next", 412, 296, 80, 28, next());
    else
      card.button("Start over", 392, 296, 100, 28, "on mouseUp\n  -- return to the first card\n  visual effect iris close\n  go to first card\nend mouseUp");
  });
  return s.done();
}
