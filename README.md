# Stackyard

**Describe a small app in plain words. The AI builds it as a stack of black-and-white cards, with scripts you can read, change a word in, and keep.**

Stackyard brings back the idea behind HyperCard (1987 to 2004), where teachers, kids and shop owners built their own software out of cards, buttons and a scripting language that reads like English. Today's AI app builders hand you React code you can't read. Stackyard's AI has to write plain HyperTalk, and Stackyard's own interpreter runs every script and presses every button *before you see the result*.

Built for [Kiroween 2026](https://kiroween.devpost.com/), category **Resurrection**. Inspired by HyperCard and its creator Bill Atkinson (1951 to 2025). Not made by or connected to Apple.

## Try it

- Open a sample (Haunted House is the fun one), click around, then **Ctrl+Alt+click** any button to read its script. Change a word, Save, click again.
- **Tools > Message** lets you type one line of HyperTalk (`put 2 + 2`).
- **Tools > Author** lets you add and arrange buttons, fields and shapes by hand.
- **File > Export as one file** saves the stack as a single HTML file that runs offline with no account.
- **AI > Make a stack with AI** writes a stack from a description (adults, needs the AI function set up, see below). Everything else works without the AI.

## Run it locally (Windows, macOS or Linux, Node.js 20+)

```
npm install
npm run dev          # http://localhost:5173
npm test             # 180 unit and property-based tests
npm run test:e2e     # Playwright end-to-end and accessibility (needs: npx playwright install chromium)
```

For the AI helper, copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` (a free key from Google AI Studio is enough to try it). Without a key the AI menu says it is switched off and everything else works.

## Deploy (Vercel)

1. Import the repo into Vercel (framework: Vite, build command `npm run build`, output `dist`).
2. Set the environment variables from `.env.example`. Generate `AI_SALT` and `AI_TOKEN_SECRET` yourself.
3. Add a free Upstash Redis (Vercel Marketplace) so daily limits survive between function calls.
4. Make a judge access code: `node scripts/judge-code.mjs <code> <your AI_SALT>` and put the printed hash in `JUDGE_CODE_HASHES`. Share the code itself only in the private Devpost form.
5. To move from the free Gemini tier to a paid project with a spending cap, change `GEMINI_API_KEY` and set `GEMINI_TIER=paid`. No code change.

## How the judging criteria map to this repo

| Criterion | Where to look |
| --- | --- |
| **Potential Impact**: a real audience, useful, accessible | Teachers, parents, hobbyists and shop owners get software they can read and keep. Exported stacks run offline with no account, for any age. Keyboard-only and screen reader support, reduced motion, and a touch-friendly player: `e2e/a11y.spec.ts` (axe-core, no serious issues). Four sample stacks. |
| **Technological Implementation**: deep, skilled use of Kiro | `.kiro/specs/stackyard-core/` (34 requirements, design, tasks), `.kiro/steering/` (product, hackathon rules, tech), `.kiro/hooks/` (typecheck+tests on stop, reference-drift check on save, a secret-write guard, a build-log hook), property-based tests in `tests/`, and the honest write-up notes in `docs/build-log.md`. |
| **Design**: complete, coherent, polished | 1-bit System 6-era look with only black and white (`src/app/styles.css`), crisp whole-number scaling, original pixel art drawn in code (`src/samples/bitmap.ts`), original sounds made with Web Audio (`src/app/sound.ts`), visual effects, an Atkinson-dithered picture importer. |
| **Innovation / Idea** | The AI is held to a readable language and to a tested interpreter. Its output is parsed, checked against a generated language reference, and every button is pressed on a hidden copy before a person sees it. Failures go back to the model with plain-English errors. |
| **Presentation** | Demo path first: `e2e/demo-path.spec.ts` runs the whole story (play, read a script, change a word, export, open offline) and passes. |

## What is here

- `src/interpreter/` HyperTalk lexer, parser, formatter and evaluator. Pure TypeScript, no `eval`: scripts are parsed to a tree and walked, with limits on time, depth and size, and a Stop that works in 250 ms.
- `src/validator/` the headless checker that the app, the AI function and the tests all share.
- `api/` the one serverless AI function (Gemini behind an interface, model fallback, per-visitor limits, a judge reserve, a region rule for the free tier, daily counters only: no prompts or stacks are stored).
- `src/player/` the read-only runtime that is inlined into exported files (with a Content-Security-Policy that blocks the network).

## Disclosures

- **New work only.** Everything here was written during the submission period (from Oct 30, 2026). No earlier code is included.
- **Libraries:** React, Vite, Vitest, fast-check, Playwright and axe-core (all MIT or MPL), TypeScript (Apache-2.0).
- **Fonts:** Pixelify Sans and VT323 via `@fontsource` (SIL Open Font License 1.1). The licenses are included in every exported file.
- **Art and sound:** all pictures are drawn by code in this repo and all sounds are synthesized, so nothing is sampled or copied. No Apple names, fonts, icons or sounds are used.
- **AI:** Gemini API behind the function in `api/`. On the free tier Google may use prompts to improve its products, so the app tells people not to type private information. Google's terms require users of the API to be adults and require paid services in the EEA, Switzerland and the UK, so the free-tier function refuses those regions and the app asks for an 18+ confirmation.

## Status

Working and tested: interpreter, editors, samples, export/import, AI function logic (tested with a fake provider), accessibility checks. Not yet done: a live deployment, a run against the real Gemini API, the MCP server (planned as the second spec), play links, "Explain this script", and the "How Stackyard was built" stack. See `.kiro/specs/stackyard-core/tasks.md` for the checklist.

License: MIT.
