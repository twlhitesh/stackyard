# Kiro write-up: evidence notes

> **The submission text is now `docs/submission/kiro-writeup.md`.** This file is the older, longer evidence trail it was
> drawn from, kept because it records what was and was not proven at each point. Where the two differ, the submission
> file is current.

This file is raw material for the Devpost "how you used Kiro" answer. It is organised by the questions the Kiroween rules ask (`.kiro/steering/kiroween-2026.md`, "Submission checklist"). It is not the write-up: write that in your own voice.

Rules for this file: each claim names a file or a command. Where there is no evidence it says **NOT USED** or **NOT PROVEN**. Anything marked **YOUR CALL** is something only you know.

> **Read this first: what changed after these notes were written (2026-11-11).**
> - The Vitest suite (`tests/`, `e2e/`, `playwright.config.ts`), including every property-based test listed in section 7,
>   was **removed on 2026-11-08** (the owner tests the UI by hand). It is in git history (commits `840d4ac`, `e447c89`,
>   `829be87`), so you may describe it as something you built and later removed, but not as part of the repo today.
> - The hooks `verify-on-stop.json` and `reference-drift.json` were removed. Today's hooks: `guard-secrets.json`,
>   `typecheck-on-stop.json`, `build-log.json`.
> - What replaced the tests: headless checks run by `npm run check` and CI (`scripts/check-language.ts`,
>   `check-samples.ts`, `check-starters.ts`, `check-mcp.mjs`), and a measured AI evaluation (`npm run eval:ai`,
>   `docs/eval/`).
> - The AI vendor is no longer Gemini: Azure AI Foundry (writer, illustrator, eye) with Groq as backup.
> - **MCP is now proven with Kiro:** on 2026-11-11 Kiro created, validated (with a check) and exported a stack through
>   the Stackyard server, and the same session found that a running server keeps old code after an interpreter change
>   (it must be reconnected). Kiro also used the Playwright, Context7 and Azure MCP servers during the build (`docs/build-log.md`).
> - New: Langfuse tracing (`docs/observability.md`) and the HyperTalk comparison (`docs/hypertalk-benchmark.md`).

Numbers below come from commands run on 2026-11-07 in the workflow that wrote this file:

- `npx tsc --noEmit`: exit 0.
- `npx vitest --run`: 24 test files passed, 354 tests passed, 1 skipped (the skipped one is `it.skipIf` in `tests/mcp-docs.test.ts`, which only runs when `.kiro/settings/mcp.json` exists).
- `npx playwright test` on seven spec files (everything except `e2e/screenshots.spec.ts`, which only runs when `STACKYARD_SCREENSHOTS=1`): 15 passed across desktop, an iPhone 13 profile and a Pixel 7 profile. The iPhone project ran in Chromium, not in WebKit (`playwright.config.ts`).
- `npm run build`: exit 0.

## 1. Kiro IDE, CLI, Web and Crew: which did you use, and how did they differ?

| Surface | Evidence | Status |
| --- | --- | --- |
| Kiro IDE | `.kiro/` holds steering, specs, hooks and a skill, all in Kiro's formats. Your messages in the task say you used plan mode for the first message and then spec mode. | Used. |
| Kiro CLI | Nothing in the repo uses or mentions it. | **NOT USED** as far as the repo shows. If you used it, that is **YOUR CALL**, and nothing here can prove it. |
| Kiro Web | Nothing in the repo uses or mentions it. | **NOT USED** as far as the repo shows. |
| Kiro Crew | You asked for "kiro crew" and subagents. The parallel work in this session ran as workflow steps launched from the IDE (separate tracks for the MCP spec and server, unit tests, end-to-end tests, CI and deploy docs, a sample stack, polish, and this documentation). Their reports are summarised in `docs/build-log.md`. | **Unclear whether this counts as Kiro Crew.** There is no separate Crew app repo, so the "Best Kiro Crew App" bonus is **not** claimed. Tell the Devpost form only what you can show. |

How they differed: the repo cannot tell you, because only the IDE is evidenced. Do not write a comparison you did not experience. If you tried the others, write what you saw.

## 2. Custom agents

**NOT USED.** There is no `.kiro/agents/` folder and no custom agent definition anywhere in the repo (`git ls-files` and a directory listing of `.kiro/` show none). The closest thing is `.kiro/skills/stackyard-author/SKILL.md`, which teaches any agent how to use the Stackyard MCP tools. A skill is not a custom agent.

## 3. Hooks

Four hooks exist, all in `.kiro/hooks/`:

| Hook | File | What it is for | Has it fired? |
| --- | --- | --- | --- |
| Typecheck and test when the agent stops | `verify-on-stop.json`, `scripts/verify.mjs` | Run `tsc --noEmit` and `vitest --run` after each agent turn. | **Yes, many times.** `docs/build-log.md` records the first run. During this session the parallel tracks each reported that the hook run failed at the start with `TypeError: Cannot read properties of undefined (reading 'config')` in every test file, with no tests run. Every one of them then ran `node .kiro/hooks/scripts/verify.mjs` or `npx vitest --run` by hand and it passed. **A cause was found late on 2026-11-07:** the hook log of its latest failure shows `cwd: c:\Users\...` (lowercase drive letter), and running `node .kiro/hooks/scripts/verify.mjs` from `c:\Users\hites\Desktop\kiro_all` reproduced the crash while `C:\Users\...` passed (see `docs/build-log.md`). Earlier failures are not proven to share it. Nothing has been fixed yet. The hook script now writes `test-results/hook-verify.log` with its environment. That file is git-ignored, and my Playwright run deleted it (Playwright empties `test-results/`), so the next hook run recreates it. |
| Re-run the language reference tests when interpreter files are saved | `reference-drift.json` | Keep `src/interpreter/reference.ts` honest. | **No recorded run.** No log, build-log entry or report says it fired. Its test files (`tests/reference.test.ts`, `tests/parser.test.ts`, `tests/runner.test.ts`) do pass when run by hand. |
| Block secrets from being written | `guard-secrets.json`, `scripts/guard-secrets.mjs` | Exit code 2 on a write that contains an API key or a judge code. | **No recorded run.** I cannot say whether the refusal to write `.kiro/settings/` seen by the MCP track (`.kiro/specs/stackyard-mcp/tasks.md`, task 11.1) came from this hook or from a Kiro permission rule. The script's own patterns are not tested by a test file; the separate repository scan in `tests/secrets.test.ts` is. |
| Write a build-log entry after each spec task | `build-log.json` | Collect evidence while building. | **No recorded run.** Every entry in `docs/build-log.md` was written by an agent on request, not by this hook. |

What the hooks gave you that you can honestly claim: a working Stop-time check whose only observed outputs are "pass" and one unexplained runner crash; the diagnostic script that records the environment; and three hooks that are configured but unproven. The sample stack "How Stackyard Was Built" (`src/samples/howBuilt.ts`) says the same, and `tests/howBuilt.test.ts` checks that every file it names exists.

## 4. Specs compared with vibe coding

What exists:

- `.kiro/specs/stackyard-core/`: `requirements.md` (34 requirements, 210 numbered acceptance criteria), `design.md`, `tasks.md`, `.config.kiro` (workflow type `requirements-first`).
- `.kiro/specs/stackyard-mcp/`: `requirements.md` (19 requirements, 140 criteria), `design.md`, `tasks.md`. Written after the core spec, then implemented in `mcp/`.
- Tasks carry requirement numbers, and tests cite them in their names (for example `(19.4)`, `(26.4)`, `(33.2)`), so a reader can follow a requirement to its test.

Concrete things the spec step changed (from `docs/build-log.md`, first entry): writing requirements first brought up the Gemini terms (adults only, paid services in the EEA, Switzerland and the UK) before any code, which changed the product so the AI is for adult authors and exported stacks contain no AI. The open decisions D1 and D2 in `.kiro/specs/stackyard-core/requirements.md` come from that.

What is **NOT PROVEN**: that specs were better than vibe coding. There was no side-by-side attempt, no timing and no count of rework. `src/samples/howBuilt.ts` says the same on its Specs card. The honest framing for the write-up is what the spec changed and what it cost, not a comparison. The git history (`git log`: 5 commits, all on 2026-11-07) does not show how much of the work followed the task list and how much was chat. **YOUR CALL** how you describe that; only you know.

Spec state: `.kiro/specs/stackyard-core/tasks.md` is updated in this change (see its ticks). `.kiro/specs/stackyard-mcp/tasks.md` still has open tasks (1.3, 6.2, 10.4, 11.1, 11.3, 11.4, 12.x) and that is by design: they need Kiro, a browser or your decision.

## 5. Steering

Files: `.kiro/steering/product.md` (pitch, audience, product rules, AI provider, prior art), `.kiro/steering/kiroween-2026.md` (rules, dates, judging, working rules), `.kiro/steering/tech.md` (stack, layout, commands, and "rules that keep the product honest").

Rules that visibly shaped the code, with the check that enforces them:

- "The interpreter never turns script text into JavaScript": `tests/mcp-docs.test.ts` fails if `eval(` or `new Function` appears in `mcp/`. The interpreter itself is a parser and tree walker (`src/interpreter/`).
- "Every error message a person can see is plain English": `tests/export.test.ts` ("error messages are plain English") and `tests/mcp-tools.test.ts` ("plain-English messages").
- "When a command is added, add it to `reference.ts` with an example": `tests/reference.test.ts` runs every example.
- "Anything the AI returns must pass `validateStack`": `api/_lib/modes.ts` (`checkAnswer`), `tests/ai.test.ts`, `tests/fakeAi.test.ts`.
- "Do not add `.kiro` to `.gitignore`": `tests/secrets.test.ts` checks `.gitignore` for it. `git check-ignore -v .kiro` printed nothing and exited 1 (not ignored) when I ran it.
- "No Apple names": `src/app/MenuBar.tsx` About text says "Inspired by HyperCard ... not made by or connected to Apple".

**NOT PROVEN:** that any steering rule changed what Kiro did in a way a log shows. The evidence is that the rules are in the repo and the code agrees with them.

## 6. MCP

Two sides:

- **Stackyard as an MCP server.** `mcp/` (about 940 lines, tests excluded; the spec's limit is 1,500), 14 tools registered in `mcp/create-server.ts` and `mcp/tools/*.ts`, a skill in `.kiro/skills/stackyard-author/SKILL.md`, a config example in `mcp/mcp.example.json`. Run it with `npm run mcp`.
  - Proven by tests that passed today: `tests/mcp-stdio.test.ts` (the real server as a child process over standard input and output: 14 tools listed, create, validate, press a button, read a field, clean exit), `tests/mcp-tools.test.ts` (each tool), `tests/mcp-store.test.ts`, `tests/mcp-docs.test.ts`, `tests/mcp-properties.test.ts` (see section 7).
  - **NOT PROVEN:** that Kiro can use it. `.kiro/settings/mcp.json` does not exist in the repo, so Kiro has not been configured to start the server. Tasks 1.3, 11.1 and 12.1 of the MCP spec are open on purpose. Until you copy `mcp/mcp.example.json` there and watch Kiro call the tools, say only that the server passes protocol-level tests.
- **Kiro used MCP servers while building.** Nothing in the repo shows any. The Gemini provider is a plain HTTP call from `api/_lib/`, not MCP. **NOT USED**, unless you configured others in your user settings (**YOUR CALL**, not visible here).

## 7. Property-based testing

Library: fast-check 4 (`package.json`), run through Vitest.

Property tests in the repo (files that call `fc.assert`, `fc.property` or `fc.asyncProperty`):

| Test file | What it states |
| --- | --- |
| `tests/parser.test.ts` | The parser never throws and finishes in a second on arbitrary text (Requirement 1.6); formatting is idempotent and keeps the syntax tree (2.3, 2.4). |
| `tests/chunks.test.ts` | Putting a chunk into text and reading it back returns it; joining all items returns the text (5.6, 5.7). |
| `tests/export.test.ts` | Any stack text survives export and import; hostile text cannot break out of the data tag (26.4). |
| `tests/validator.test.ts` | Saving and loading any generated stack gives an equal stack (10.9). |
| `tests/changeset-properties.test.ts` | Objects a change set does not name stay equal; a failed change set changes nothing; apply then undo returns the original stack (19.4, 19.5). |
| `tests/history.test.ts` | Undo/redo matches a simple model for any mix of changes, undos and redos (17). |
| `tests/dither.test.ts` | The Atkinson dither returns one black-or-white value per pixel, and packing bits round-trips any picture (14). |
| `tests/playLink.test.ts` | Any stack text round-trips through a play link, and the packed bytes round-trip (32). |
| `tests/scriptHelp.test.ts` | Reading references from untrusted data never throws. |
| `tests/mcp-properties.test.ts` | Any name either fails with a message or touches one file directly inside the stack folder; random sequences of edit calls keep every file loadable with unique ids, and a failed call changes no byte; run tools never write to the file. |

**What a test actually caught.** From `docs/build-log.md`: a unit test (not a property test) found that a one-line `if ... then beep else ...` failed because `beep` read `else` as its argument; the fix was an `argsEnd()` check. The same entry records that the stop-button test exposed a real design point in the headless host. **One entry records a property test surfacing a real bug, in the last entry of `docs/build-log.md` (final integration):** the MCP path-safety property, fed random file names, sometimes killed its worker because a file name containing U+10FFFF aborts Node 24.15.0 on Windows; `mcp/names.ts` now drops that character (unit test first in `tests/mcp-store.test.ts`; 3 crashes in 25 runs before, 0 in 30 after). It crashed instead of failing an assertion, and the cause was found by logging inputs. The other property tests were written alongside the code and have passed; the log does not show one failing first. One failure was reported by the unit-test track in this session: `tests/playLink.test.ts` "says a stack is too big and points to file export (32.3)" failed while another agent's `src/export/playLink.ts` was still being written. That is a unit test on unfinished code, and it passes in the run above. I did not see the original failure myself. If you want a property-test story for the write-up, you can run a property against a deliberately broken function and record it, but do not describe that as something it caught in the build.

Also useful, and checked: `tests/howBuilt.test.ts` fails if the "How Stackyard Was Built" sample names a file that does not exist; `tests/reference.test.ts` runs every example in the language reference, which is the same text sent to the AI.

## 8. Kiro powers

**NOT USED.** No powers are installed (the Powers tool in this workflow lists none), and the repo contains no power. For the MCP guidance the design chose a skill file over a power (decision M1 in `.kiro/specs/stackyard-mcp/requirements.md`, resolved in its `design.md`). Task 13.1 of the MCP spec keeps "package as a power" as an optional later step.

## 9. Other things a reviewer can check

- Skills: `.kiro/skills/stackyard-author/SKILL.md` has `name` and `description` front matter. Whether Kiro lists it is **NOT PROVEN** (MCP task 1.3).
- Requirements traceability: test names cite requirement numbers; tasks cite requirement numbers.
- Honest failure records: `docs/build-log.md`, the "Hooks, honestly" card in `src/samples/howBuilt.ts`, and this file.
- AI use inside the product is not the same as Kiro use. Do not mix them in the write-up. The product's AI is Gemini (`api/_lib/`), and it has never been called for real; see `README.md`, Status.

## 10. Gaps to close before you write it

- Decide what to say about Kiro CLI, Kiro Web and Crew (sections 1 and 2). Say "not used" if that is true.
- Run the MCP server from Kiro once so the claim in section 6 can be made (steps in `docs/demo-script.md`, beat 6).
- Let the hooks fire during normal work, then record in `docs/build-log.md` which ones did. The three with no recorded run should either fire or be described as untested.
- Fix the lowercase drive-letter crash in `verify-on-stop` (normalise the path in `.kiro/hooks/scripts/verify.mjs` or in the Vitest config), then record that a hook run passes on its own. Until then the hook is a story about a bug found, not a working check.

## 11. Update 2026-11-08 (read this before sections 3, 6, 7 and 8)

These notes were written earlier. Four things changed, and the older sections are wrong about them:

- **Hooks (section 3).** Two hooks that ran tests (`verify-on-stop`, `reference-drift`) were removed with the tests. Three remain: `guard-secrets`, `build-log` and the new `typecheck-on-stop` (`.kiro/hooks/`). None has a recorded run in `docs/build-log.md` except what is written there.
- **Property-based testing (section 7).** The property tests existed during the build and were removed on 2026-11-08 at the owner's request. They are in git history. Do not claim them as current evidence; claim only what the build log says they caught, and say they were removed.
- **MCP (section 6).** Playwright MCP was connected in Kiro and used to study two reference sites and to check the app in a real browser. That is real use of an MCP server by Kiro. Stackyard's own MCP server (`mcp/`) is still not shown being called by Kiro.
- **Kiro powers (section 8).** The Context7 power was used once, to check the Lenis smooth-scroll setup; it led to the `allowNestedScroll` fix. Narrow, but real. The skill `karpathy-guidelines` was installed in the user's Kiro skills folder and followed as a working rule (surgical changes, state assumptions, verify before saying done).

- **Skills and rules followed on 2026-11-08.** Two outside rule sets were read in full and applied: the Apple-design motion notes (ui-skills.com) for springs, interruptible motion and origin-anchored menus and windows, and avoid-ai-writing (SKILL.md and its pattern catalogue) for every sentence in the website, desktop, dialogs, errors and tour. Neither is installed as a Kiro skill; they were fetched and followed in chat. The Skiper UI notch component is paid, so only its idea of several named states was used.
