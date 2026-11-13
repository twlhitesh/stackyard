# Stackyard

**Describe a small app in plain words. An AI builds it as a stack of black-and-white cards, with scripts you can read,
change a word in, and keep.**

Stackyard brings back the idea behind HyperCard (1987 to 2004): teachers, parents and shop owners built their own
software from cards, buttons and a scripting language that reads like English. Today's AI app builders hand people
code they can't read. Stackyard's AI has to write plain HyperTalk instead, and Stackyard's own interpreter parses every
script and presses every button on a copy of the stack *before* the person sees it. Anything that fails goes back to
the model as a plain-English problem.

Built for [Kiroween 2026](https://kiroween.devpost.com/), category **Resurrection**. Inspired by HyperCard and its
creator Bill Atkinson (1951 to 2025). Not made by or connected to Apple.

| | |
| --- | --- |
| Live app | Not deployed yet (`docs/DEPLOY.md`) |
| The whole project on one page | `/about` in the app (`src/app/About.tsx`): the idea, the AI pipeline, HyperTalk, the architecture, MCP, Kiro, proof and status |
| Demo video | Not recorded yet |
| License | MIT |

![One sentence in, a working app out: "8 cards, 8 of 8 pictures. All 21 buttons were pressed on their own, then in order, twice, 1 of 1 checks passed."](docs/screenshots/08-ai-built-disc.webp)

*A times-table quiz, built from one sentence in about 75 seconds. The line on the slate says exactly what was checked.*
More in [docs/screenshots](docs/screenshots/README.md).

## Status, with the evidence (2026-11-11)

| Claim | Evidence |
| --- | --- |
| The AI builds working stacks for 11 of 12 test requests, with every button pressed by the checker | `npm run eval:ai`, `docs/eval/ai-eval-2026-11-11.md`. Only 4 of 12 pass on the **first** attempt; mean 59 s per build |
| Every sample stack passes the same checker the AI must pass | `npm run check:samples` (8 samples, every button pressed) |
| The interpreter reads classic HyperTalk, including the canonical `put the first word of the third line of field "hello" into field "goodbye"` | `npm run check:language` (91 reference entries, 35 classic phrases) |
| The MCP server works end to end over stdio | `npm run check:mcp` (14 tools, official MCP client) |
| The MCP server holds up to careless or hostile agents: path-escaping names, endless loops and recursion, runaway text, nonsense change sets, 12 writes at once, a corrupt file, wrong input types | `npm run check:mcp-edges` (42 cases) |
| Kiro has used the MCP server | On 2026-11-11 Kiro created, validated (with a check) and exported a stack through it |
| Langfuse tracing of the AI function and MCP tool calls | Verified against a local OTLP receiver. **Not yet connected to a real Langfuse project** (`docs/observability.md`) |
| Not verified | Deployment, real phones, screen readers, the real AI from a deployed copy |

`npm run check` runs the typecheck and all headless checks; CI runs it on every push. There is no unit-test framework. The headless checks include the AI function's limits and retry tokens (`check:api`) and\nproperties over random stacks and change sets (`check:properties`). The owner tests the interface by hand.

## Try it

```powershell
npm install
npm run dev       # http://localhost:5173 is the website, /stackyard is the computer
```

- The first visit to `/stackyard` gets a short walk around the desk from Pip, ending at the guided tour
  ("Show me around" on the desk brings it back).
- Open a sample (Night Kitchen has hidden objects; Lantern Hunt is an arcade game you steer with the arrow keys) and
  click around. Switch on **Reveal scripts** and click any part to read its script. Edit a word inside the quotes and
  click again: the change applies at once.
- **Author** mode opens the card list and the script panel, outlines every object (invisible hotspots too, labelled
  by name), and shows the selected part's script on the right. The bar above the card adds parts and pictures,
  adds, copies and deletes cards, and opens the card, background or stack script. Parts stay on the card when dragged.
- **Tools > Message** runs one line of HyperTalk (`put 2 + 2`).
- **Export** saves the stack as one HTML file that runs offline, with no account and no AI.
- **AI** writes a stack from a description. It needs the AI keys (`.env.example`).
  Everything else works without it.

## How it works

```
describe ──► api/generate ──► writer model (Azure gpt-5-mini, Groq backup)
                 │                     │ JSON stack
                 │                     ▼
                 │        repair (comments, globals, layout) ──► validator: parse, look up every
                 │                                                command and name, open every card,
                 │◄── plain-English problems (up to 3 tries) ◄──  press every button, run the AI's own checks
                 ▼
           stack in the app ──► api/draw: FLUX.2 picture ──► Atkinson dithering (1-bit) ──► vision model
                                                                 places the hotspot buttons on the objects
```

- **`src/interpreter/`** HyperTalk lexer, parser and tree-walking evaluator. Pure TypeScript, no DOM, no `eval`.
  Limits on time, depth and size; a Stop command. `reference.ts` is the Language_Reference: the help window, the
  checker and the AI prompt all read it, so the AI is only allowed what the interpreter really does.
- **`src/validator/`** the headless checker, shared by the app, the AI function and the MCP server.
- **`src/model/`** stack types and schema. **`src/export/`** single-file export and play links.
  **`src/player/`** the read-only runtime inlined into exported files, with a Content-Security-Policy that blocks the network.
- **`src/ai/`** the AI format, change sets, prompts and protocol, shared by the app and the function.
- **`api/`** the serverless functions. `_lib/handler.ts` holds the logic: origin check, hourly allowance,
  per-visitor and daily limits, dollar fences for pictures, signed retry tokens, model fallback. `_lib/trace.ts` is the
  Langfuse tracer.
- **`mcp/`** the MCP server: 14 tools to list, create, edit, validate, run and export stacks, using the same
  interpreter and checker.
- **`src/app/`** the React interface: `Site.tsx` is the website at `/`, `App.tsx` the computer at `/stackyard`.
- **`src/samples/`** eight sample stacks. **`scripts/`** checks, the AI evaluation and the asset pipeline (`scripts/README.md`).

## Using Stackyard from Kiro (MCP)

`.kiro/settings/mcp.json` registers the server for this workspace (`mcp/mcp.example.json` is a copy for other
setups). `.kiro/skills/stackyard-author/SKILL.md` tells an agent how to build a stack with it. Stacks are saved as
JSON in `stacks/` (git-ignored). After changing the interpreter or `mcp/`, reconnect the server in Kiro's MCP panel:
the running process keeps the old code.

With `LANGFUSE_*` keys in `.env.local`, every tool call is traced, and one server run is one Langfuse session.

## How Kiro was used

| Kiro feature | Where |
| --- | --- |
| Specs (requirements, design, tasks) | `.kiro/specs/stackyard-core/`, `.kiro/specs/stackyard-mcp/` |
| Steering | `.kiro/steering/` (product, tech conventions, hackathon rules) |
| Hooks | `.kiro/hooks/`: block secrets from being written (PreToolUse), typecheck when the agent stops, a build-log entry after each spec task |
| Skill | `.kiro/skills/stackyard-author/` |
| MCP | the Stackyard server in `mcp/`, used by Kiro; also Playwright, Context7 and the Azure MCP server during the build |
| Notes for the write-up | `docs/kiro-writeup-notes.md`, day by day in `docs/build-log.md` |

## Judging criteria and evidence

| Criterion | Evidence |
| --- | --- |
| Potential impact | Audience and problem: `.kiro/steering/product.md`. Exported stacks run offline for players of any age, with no AI |
| Technological implementation | Own interpreter and checker; AI output must pass it; measured with `npm run eval:ai`; MCP server checked end to end; Langfuse tracing; specs, steering, hooks and a skill |
| Design | 1-bit 512x342 cards in a warm frame; original pixel art and AI art dithered to 1-bit by our own code; Author mode outlines every object |
| Innovation | The AI must write a language a 10-year-old can read, and its work is run before anyone sees it. Comparison with HyperTalk itself: `docs/hypertalk-benchmark.md`. Strategy and last year's winners: `docs/hackathon-strategy.md` |
| Presentation | Video not recorded yet |

## Disclosures

- **New work only.** Everything here was written during the submission period (from Oct 30, 2026); `git log` shows the history.
- **Libraries** (versions and licences read from `node_modules` on 2026-11-11): React and React DOM 19.3.1, Vite 8.3.6,
  @vitejs/plugin-react 6.2.1, Motion 14.10.1, Lenis 1.3.27, @modelcontextprotocol/sdk 1.32.2, zod 4.6.7, tsx 4.23.15
  (all MIT); TypeScript 7.0.2 and sharp 0.34.5 (Apache-2.0, sharp is used only by build scripts).
- **Fonts** through `@fontsource`: Pixelify Sans, VT323, Atkinson Hyperlegible, JetBrains Mono and Patrick Hand (SIL OFL 1.1), Permanent Marker (Apache-2.0).
- **Art:** older sample pictures are drawn in code (`src/samples/bitmap.ts`); newer ones were drawn by FLUX.2 on Azure
  and dithered by Stackyard's own code (`scripts/sample-art.ts`, prompts in the file). The desk photographs were
  generated the same way (`scripts/desk-photos.ts`).
- **Sound:** interface sounds are synthesized in the browser; desk sounds are cut from CC0 Freesound recordings
  (`public/sounds/CREDITS.md`). Disc music streams from Jamendo via Openverse, CC0 or CC BY only, credited while it plays.
- **Design influences:** motion studied from peabodyhouse.com, contentarchitecture.dev and previouslyinstalled.com;
  the classic look from hcsimulator.com. Only observed behaviour was rebuilt, in new code; no code, fonts or art from
  those sites is included (`docs/research/`).
- **AI vendors:** Azure AI Foundry and Groq, both used within their terms. Both require users to be 18 or older; this build is used only by its author and the judges, and nothing built for players contains AI. Neither trains on prompts.
- No Apple names, fonts, icons or sounds are used. HyperCard is described only as history.

## Submission

Everything for the Devpost form is in [`docs/submission/`](docs/submission/README.md): the project story, the Kiro
write-up, the private testing instructions, a field-by-field map, a dated plan to Dec 4, and the consistency checks. The
demo plan is [`docs/demo-script.md`](docs/demo-script.md). Strategy and last year's winners:
[`docs/hackathon-strategy.md`](docs/hackathon-strategy.md).

## Remaining work

1. Push to a public GitHub repository and deploy ([`docs/DEPLOY.md`](docs/DEPLOY.md)); connect Langfuse keys ([`docs/observability.md`](docs/observability.md)).
2. Record the video from [`docs/demo-script.md`](docs/demo-script.md).
3. Raise the AI's first-try rate (4 of 12); every attempt saved is about 25 s off a build.
4. The remaining language gaps in [`docs/hypertalk-benchmark.md`](docs/hypertalk-benchmark.md) (`click at` and `drag` in the checker, `mark`).
5. Write "Why I built this", the blog post and the social post in your own voice ([`docs/blog-outline.md`](docs/blog-outline.md), [`docs/social-blitz-outline.md`](docs/social-blitz-outline.md)), and the "Inspiration" section of the story.
6. Kiro credits: request by Dec 1, 12:00 PM PT. Submit on Devpost before Dec 4, 2:00 PM PT.
