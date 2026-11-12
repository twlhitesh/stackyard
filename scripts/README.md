# scripts

Every script states its purpose and how to run it in its first lines. Grouped by when you need them.

## Checks (run by CI: `npm run check`)

| Script | What it proves |
| --- | --- |
| `check-language.ts` | Every built-in function is in the Language_Reference, every reference example parses, and classic HyperTalk phrases from *HyperTalk 2.2: The Book* parse |
| `check-samples.ts` | Every sample stack passes the same checker the AI's output must pass, with every button pressed |
| `check-starters.ts` | Every starter script in the script editor parses and runs without an error |
| `check-mcp.mjs` | The MCP server works end to end over stdio, driven by the official MCP client the way Kiro drives it |
| `check-mcp-edges.mjs` | The MCP server answers a careless or hostile agent in plain English and stays up: names that try to leave the folder, endless loops, runaway text, broken change sets, concurrent writes, a corrupt file |

## Measuring the AI (costs a few cents; needs keys in `.env.local`)

| Script | What it does |
| --- | --- |
| `eval-ai.ts` | `npm run eval:ai`. Sends 12 fixed requests through the real AI function and records pass rate, first-try rate, attempts, button coverage and time in `docs/eval/` |

## Build and deploy

| Script | What it does |
| --- | --- |
| `build-player.mjs` | Builds the read-only player that is inlined into exported HTML files (runs before `dev`, `build` and `typecheck`) |
| `serve-dist.mjs` | Serves `dist/` with the same rewrites and headers as `vercel.json`, to check a build before it ships |
| `judge-code.mjs` | Makes the hash for `JUDGE_CODE_HASHES` from an access code |

## Asset pipeline (run once, outputs are committed)

| Script | Input | Output |
| --- | --- | --- |
| `sample-art.ts` | prompts in the file, Azure FLUX.2 + vision model | `src/samples/art/*.json` |
| `art-sheet.ts` | `src/samples/art/` | a contact sheet in the system temp folder, for review |
| `desk-photos.ts` | prompts in the file, Azure FLUX.2 | `docs/research/desk-art/raw/` (git-ignored originals) |
| `desk-cut.mjs`, `burner-cut.mjs`, `hang-cut.mjs` | the raw desk photographs | `public/desk/*.webp` and `src/app/disc/*Art.ts` |
| `sound-onsets.ts`, `cut-sounds.ts` | CC0 recordings in `docs/research/sounds/src/` (git-ignored) | `public/sounds/*.wav` (credits: `public/sounds/CREDITS.md`) |
| `music-catalog.ts` | Openverse search | `src/ai/musicCatalog.json` |
| `make-icons.mjs` | the mark in `src/app/Brand.tsx` | favicons and app icons in `public/` |

The large originals behind the asset pipeline are kept out of git. The committed outputs are all the app needs.
