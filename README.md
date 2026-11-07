# Stackyard

**Describe a small app in plain words. The AI builds it as a stack of black-and-white cards, with scripts you can read, change a word in, and keep.**

Stackyard brings back the idea behind HyperCard (1987 to 2004), where teachers, kids and shop owners built their own software from cards, buttons and a scripting language that reads like English. Most AI app builders hand you code you can't read. In Stackyard the AI has to write plain HyperTalk, and Stackyard's own interpreter parses every script and clicks every visible button on a copy of the stack *before you see the result*.

Built for [Kiroween 2026](https://kiroween.devpost.com/), category **Resurrection**. Inspired by HyperCard and its creator Bill Atkinson (1951 to 2025). Not made by or connected to Apple.

**Honest status in one line:** the app, the interpreter, export, the tests and the MCP server work and pass on the author's machine. The real Gemini API has never been called, the app is not deployed, and Kiro has not yet been connected to the MCP server. See [Status](#status).

| Link | Where |
| --- | --- |
| Live app | Not deployed yet (`docs/DEPLOY.md` has the steps) |
| Demo video | Not recorded yet (`docs/demo-script.md` has the plan) |
| Source | This repository, MIT licensed |

## Try it

- Open a sample (Haunted House is the fun one), click around, then **Ctrl+Alt+click** any button to read its script. Change a word, press **Save**, click again.
- **Tools > Message** runs one line of HyperTalk (`put 2 + 2`).
- **Tools > Author** lets you add and arrange buttons, fields and shapes by hand.
- **File > Export as one file** saves the stack as a single HTML file that runs offline with no account and no AI.
- **File > Share a play link** puts a small stack in a link (the stack travels after the `#`, so it is not sent to a server).
- **AI > Make a stack with AI** writes a stack from a description. It is for adults, and it needs the AI function set up (see below). Everything else works without it.

## Run it locally

Needs Node.js 20 or newer. Commands are for Windows PowerShell and work the same on macOS and Linux.

```powershell
npm install
npm run dev          # http://localhost:5173 (builds the player bundle first)
npm run typecheck
npm test             # unit and property tests (Vitest and fast-check)
npm run build        # typecheck, then a production build in dist/
npx playwright install chromium   # once, for the next line
npm run test:e2e     # end-to-end and accessibility tests; starts its own server on port 5174
npm run mcp          # the MCP server on standard input and output (see below)
```

What was run to check these lines, on 2026-11-07, Windows, Node v24.15.0:

| Command | Result |
| --- | --- |
| `npx tsc --noEmit` | exit 0 |
| `npx vitest --run` | 24 files passed; 354 tests passed, 1 skipped |
| `npm run build` | exit 0 (tsc, then Vite) |
| `npx playwright test` on `demo-path`, `demo-ai-path`, `first-run`, `a11y`, `ai-flow`, `one-bit`, `mobile` | 15 passed (desktop, an iPhone 13 profile and a Pixel 7 profile; the iPhone profile ran in Chromium). A bare `npx playwright test` reports 15 passed and 6 skipped; the 6 are `e2e/screenshots.spec.ts`, which only runs with `STACKYARD_SCREENSHOTS=1` |

Not re-run for this README: `npm install` (the folder was already installed), `npx playwright install chromium`, a bare `npm run dev` with a hand-opened browser (the Playwright runs start the same dev command on port 5174), and `npm run mcp` by hand (`tests/mcp-stdio.test.ts` starts the server the same way, as a child process, and passes).

### The AI helper

Copy `.env.example` to `.env.local` and set `GEMINI_API_KEY` (a key from Google AI Studio). Without a key, the AI menu says it is switched off and nothing else changes. For tests only, `STACKYARD_FAKE_AI=1` turns on a fake model that gives the same fixed answers; the code refuses it in production and on Vercel (`api/_lib/fake.ts`, `tests/fakeAi.test.ts`). The real Gemini path has not been run yet.

### The MCP server (for Kiro and other agents)

`npm run mcp` starts a server with 14 tools to list, create, edit, validate, run and export stacks. It keeps stacks as JSON files in `stacks/` (git-ignored) and uses the same interpreter and validator as the app. To let Kiro use it, copy `mcp/mcp.example.json` to `.kiro/settings/mcp.json` and restart Kiro. `.kiro/skills/stackyard-author/SKILL.md` tells an agent how to use it. The tests pass; Kiro itself has not been seen using it yet.

## Deploy (Vercel)

`docs/DEPLOY.md` is a step-by-step guide for GitHub, Vercel, Upstash, the judge access code and the switch to a paid Gemini project. It was written from the code and **none of it has been run against a real account**.

## How the judging criteria map to this repo

| Criterion | Evidence in the repo |
| --- | --- |
| **Potential Impact**: a real audience, useful, accessible | Audience and problem: `.kiro/steering/product.md`. Five sample stacks (`src/samples/`). Exported stacks run offline, with no account and no AI, for players of any age (`e2e/demo-path.spec.ts`). Accessibility: automated axe-core checks found no serious problems on the main screens and a keyboard-only test passes (`e2e/a11y.spec.ts`); no manual screen-reader test has been done. Phone layout is tested in emulation only (`e2e/mobile.spec.ts`). Live app: not deployed yet. |
| **Technological Implementation**: deep, skilled use of Kiro | Two specs written before the code: `.kiro/specs/stackyard-core/` (34 requirements, 210 acceptance criteria, design, tasks) and `.kiro/specs/stackyard-mcp/` (19 requirements, 140 criteria). Steering: `.kiro/steering/` (product, hackathon rules, tech). Hooks: `.kiro/hooks/` (four, only one has a recorded run). A skill: `.kiro/skills/stackyard-author/SKILL.md`. Property-based tests in 10 files in `tests/`. An MCP server in `mcp/`. What was and was not used, with file paths: `docs/kiro-writeup-notes.md`. Day-by-day record including failures: `docs/build-log.md`. A sample stack that tells the same story and is checked by a test: "How Stackyard Was Built" (`src/samples/howBuilt.ts`, `tests/howBuilt.test.ts`). |
| **Design**: complete, coherent, polished | 1-bit black and white, 512x342 cards, whole-number scaling (`src/app/styles.css`; `tests/one-bit.test.ts` and `e2e/one-bit.spec.ts` check that screens use only black and white). Original pixel art drawn in code (`src/samples/bitmap.ts`) and sounds made with Web Audio (`src/app/sound.ts`). A first screen that says what to do (`src/app/FirstScreen.tsx`). Every screen is in `docs/screenshots/` (taken with the fake AI). |
| **Innovation / Idea** | The AI must write a readable language, and its output is parsed, checked against a language reference generated from the interpreter, and run on a copy before anyone sees it (`api/_lib/modes.ts`, `src/validator/validate.ts`). Failures go back to the model as plain-English problems. The same checker is exposed to agents through MCP. Prior art and what is different: `.kiro/steering/product.md`. |
| **Presentation** | Demo video: not recorded yet. The plan with exact narration, timings and the feature each beat shows: `docs/demo-script.md`. The end-to-end story is also a test: `e2e/demo-path.spec.ts` (open a sample, read a script, change a word, export, open offline) and `e2e/demo-ai-path.spec.ts` (with the fake AI). |

## What is here

- `src/interpreter/` HyperTalk lexer, parser, formatter and evaluator. Pure TypeScript, no `eval` (a search of the folder finds none): scripts are parsed to a tree and walked, with limits on time, depth and size, and a Stop command.
- `src/model/`, `src/validator/` the stack model and the headless checker that the app, the AI function, the MCP server and the tests all share.
- `src/app/` the React interface. `src/player/` the read-only runtime that is inlined into exported files (with a Content-Security-Policy that blocks the network).
- `api/` the one serverless AI function (Gemini behind an interface, model fallback, per-visitor limits, a judge reserve, a region rule for the free tier, daily counters only).
- `mcp/` the MCP server.
- `src/samples/` five sample stacks. `docs/` build log, deploy guide, demo script, outlines and screenshots.

## Features

Working and covered by tests:

- HyperTalk interpreter with plain-English errors, a message box, a script editor with error markers, and a language reference whose examples are all run by a test (`tests/reference.test.ts`).
- Browse and author modes: buttons, fields, graphics, cards, backgrounds, undo and redo (50 steps), visual effects and sound, picture import with Atkinson dithering.
- Stacks saved in the browser; export to and import from one HTML file; play links for small stacks.
- Five sample stacks, including "How Stackyard Was Built".
- AI create, change (with a before and after view and one-step undo), Explain this script and Fix it, an 18+ confirmation, rate limits and a judge access code. **These are tested with a fake model only.**
- An MCP server with 14 tools.
- Keyboard-only use, reduced-motion support and automated accessibility checks. A phone-sized layout.

Not working yet or not proven: see Status.

## Disclosures

- **New work only.** Everything in this repository was written during the submission period (from Oct 30, 2026). `git log` shows the history, all dated 2026-11-07. No earlier code is included. Frameworks and libraries are listed below.
- **Libraries** (licences read from `node_modules/*/package.json` on 2026-11-07): React 19.3.1, React DOM, Vite 8.3.6, @vitejs/plugin-react, Vitest 5.1.0, fast-check 4.10.2, @modelcontextprotocol/sdk 1.32.2, zod 4.6.7, tsx 4.23.15 (all MIT); Playwright 1.65.0 and TypeScript 7.0.2 (Apache-2.0); axe-core and @axe-core/playwright 4.14.0 (MPL-2.0).
- **Fonts:** Pixelify Sans and VT323 through `@fontsource` (SIL Open Font License 1.1).
- **Art and sound:** pictures are drawn by code in this repo and sounds are synthesized in the browser. No Apple names, fonts, icons or sounds are used. The app and docs describe HyperCard only as history.
- **AI:** Gemini API behind the function in `api/`. On the free tier Google may use prompts to improve its products, so the app tells people not to type private information. Google's terms require API users to be adults and require paid services in the EEA, Switzerland and the UK, so the free-tier function refuses those regions and the app asks for an 18+ confirmation. Exported files and play links contain no AI.
- **License:** MIT (`LICENSE`). Whether GitHub detects it is checked after the repository is public (see User actions).

## Status

**Works, with the command that showed it (2026-11-07):**

- Typecheck is clean: `npx tsc --noEmit`, exit 0.
- Unit and property tests: `npx vitest --run`, 24 files, 354 passed, 1 skipped (the skipped test only runs when `.kiro/settings/mcp.json` exists).
- Build: `npm run build`, exit 0.
- End-to-end: 15 Playwright tests passed, including the demo path (read a script, change a word, export, open the file offline with no network requests), the AI flow with the fake model, accessibility with axe-core, one-bit-colour checks, and the phone-sized flows in emulated iPhone 13 and Pixel 7 profiles.
- The MCP server, started as a real child process, lists 14 tools and runs create, validate, press a button and read a field (`tests/mcp-stdio.test.ts`).

**Not verified:**

- The real Gemini API: never called. Prompt quality and the retry loop have only been exercised against the fake model and test doubles. Task 8.7 in `.kiro/specs/stackyard-core/tasks.md` is open.
- Deployment: none of Vercel, Upstash, the uptime workflow or `docs/DEPLOY.md` has been run. `.github/workflows/ci.yml` has never run on GitHub.
- Kiro using the MCP server: `.kiro/settings/mcp.json` does not exist yet. Tasks 1.3, 11.1 and 12.1 of the MCP spec are open.
- Real phones (iOS Safari, Android Chrome). The iPhone profile ran in Chromium, not WebKit.
- Screen-reader use: only automated checks and a keyboard test.
- Three of the four hooks (`reference-drift`, `guard-secrets`, `build-log`) have no recorded run.
- `verify-on-stop` repeatedly reported every test file failing with `Cannot read properties of undefined (reading 'config')`, and each time the same checks passed by hand. One cause is now reproduced: the suite fails when started from a path with a lowercase drive letter (`c:\Users\...`, which is what the hook's log showed) and passes from `C:\Users\...`. `.kiro/hooks/scripts/verify.mjs` now uppercases the drive letter of its root; run by hand from the lowercase path, the collection crash is gone (before the change: "24 failed" at collection; after it: 23 files passed and a different failure, described in the next point). The hook itself has not been seen firing since that change. Whether the earlier failures all had this cause is not proven, because their logs were overwritten (`docs/build-log.md`).
- That rerun exposed a second, rare failure: on Windows with Node 24.15.0, a file name containing the character U+10FFFF aborts the whole Node process (`Assertion failed: code_point < 0x10FFFF, file src\idna.c`). The MCP path-safety property test hit it in about 1 run in 8 and killed its worker. Fixed in `mcp/names.ts` (the character is dropped from file names) with a failing test first (`tests/mcp-store.test.ts`). Before the fix, the path-safety test crashed 3 times in 25 runs; after it, 0 times in 30 runs. A direct `fs.writeFileSync` with that character crashes Node and with U+10FFFE or U+FFFF it does not.
- One property test (`tests/playLink.test.ts`, round trip through the link) took 7.8 s once while all 24 files ran together, over the 5 s default, and about 1 s when run alone (6 runs). Its timeout is now 30 s. Slow under load, not a wrong answer.

## User actions remaining

These need you; nothing here can be done from the repo alone.

1. **Gemini API key.** Create one in Google AI Studio. Put it in `.env.local` (never commit it) and in Vercel. Run one real create, change and explain by hand, then tune the prompt (task 8.7).
2. **Decision D1 and D2** (`.kiro/specs/stackyard-core/requirements.md`): adults-only AI and the paid-tier switch. The recommendation is a paid Gemini project with a spending cap before Dec 16, 2026 (`docs/DEPLOY.md`, step 9).
3. **GitHub:** create a public repository, add the remote, push. `docs/DEPLOY.md` step 1 lists the checks to run first, including that `.kiro` is not ignored.
4. **License detection:** after the push, check that the repository's About box shows MIT.
5. **Vercel deployment**, then run the demo path against the live address and set `STACKYARD_URL` for the uptime workflow.
6. **Upstash Redis account** (free plan) so daily limits survive between function calls.
7. **Judge access code:** make the hash with `scripts/judge-code.mjs`, set `JUDGE_CODE_HASHES`, and share the code only in the private Devpost field.
8. **Connect Kiro to the MCP server** (copy `mcp/mcp.example.json` to `.kiro/settings/mcp.json`) and watch it work, before filming it.
9. **Real-device testing** on an iPhone and an Android phone.
10. **Record and upload the video** (under 3 minutes, public on YouTube) using `docs/demo-script.md`.
11. **Write the blog post** (third-party platform, published during the submission period, says it was written for Kiroween 2026) and the **Social Blitz post** (begins with `#KiroweenHackathon26`) in your own voice, using `docs/blog-outline.md` and `docs/social-blitz-outline.md`.
12. **Request the Kiro credits by Dec 1, 12:00 PM PT**, redeem by Dec 4. Redeemed credits expire Dec 31, 2026.
13. **Best Startup eligibility:** decide whether to apply; the rules do not say whether the startup must exist before the hackathon, so ask Devpost in writing.
14. **Student details** for Best Student Project: LinkedIn, student email, year and degree, school. Be ready to show proof of enrolment.
15. **Decide what to say about Kiro CLI, Web and Crew** in the write-up: the repo evidences the IDE only (`docs/kiro-writeup-notes.md`).
16. **Submit on Devpost** before Dec 4, 2026, 2:00 PM PT: repository link, live URL, description, video, category and bonus categories, the Kiro write-up, the private testing instructions.
