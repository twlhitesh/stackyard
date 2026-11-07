# Build log

An honest record of how Kiro was used while building Stackyard, written as the work happened. It feeds the Kiro write-up and the blog post.

## 2026-11-07

**Spec first.** Wrote `.kiro/steering/{product,kiroween-2026,tech}.md`, then `.kiro/specs/stackyard-core/{requirements,design,tasks}.md`: 34 requirements and 210 acceptance criteria in EARS style, written before any code. The requirements pass turned up a real constraint: the Gemini API terms limit use to adults and require paid services in the EEA, Switzerland and the UK. That changed the product (AI for adult authors, exported stacks with no AI for children) before a line of code existed.

**Interpreter built test-first.** Parser, formatter and evaluator were written as pure TypeScript behind a `Host` interface. 136 unit and property tests were green before the first pixel was drawn. Properties used: parser never throws and finishes in 1 s on any text; formatting is idempotent and keeps the syntax tree; putting a chunk into text and reading it back returns it; joining all items returns the text; saving and loading any stack gives an equal stack.

**What the tests caught.**
- A one-line `if ... then beep else ...` failed because `beep` tried to read `else` as its argument. Found by a unit test, fixed with an `argsEnd()` check.
- My own expected value in a loop test was wrong (`26` instead of `32`); the interpreter was right.
- The stop-button test could not pass in a headless host because it never let the event loop run, which was a real design point: the browser host yields every 200 statements, and the test now does the same.

**Language reference as a contract.** Every command in the reference has an example, and a test runs all of them. The same text is sent to the AI as its manual, so the model can only be told about syntax that works. A `PostFileSave` hook re-runs those tests when the interpreter files change.

**Looking at the real thing.** Used Playwright screenshots to review the UI. The first screenshot of a card transition looked blank; the cause was catching the iris-open animation mid-way, not a bug (confirmed by reading the computed style).

**End to end.** One Playwright test plays the Haunted House sample, opens a button's script with Ctrl+Alt+click, changes a word, saves, exports one HTML file, opens that file from disk with the network switched off, and checks the changed word still works and that no request left the page. axe-core found no serious accessibility problems on the main screens, and a keyboard-only test passes.

**Not done / not verified yet.**
- The hooks in `.kiro/hooks` were created in this session and only become active in the next session, so they have not yet fired on their own.
- The AI path is covered by tests with a fake provider (retry, fallback, limits, region, judge code). It has not been run against the real Gemini API yet, because no API key has been supplied.
- Not yet deployed.

## 2026-11-07 (later): the first hook that fired

The `verify-on-stop` hook ran on its own for the first time and reported all 9 test suites failing with `Cannot read properties of undefined (reading 'config')`. That is a crash inside the test runner, not a failed assertion. I could not reproduce it: the same checks passed from the repo root, with the hook's JSON piped to stdin, under `NODE_ENV=production` and `CI=true`, and through direct `node` calls (typecheck clean, 180 of 180 tests). The hook's output was truncated, so I never saw its working directory or environment. I changed the hook to call `node node_modules/...` directly instead of `npx`, which removes one possible cause, but that is a guess. The edited hook is not active until the next session.

## 2026-11-07 (evening): parallel tracks, and what the hook said

Nine tracks worked on the same checkout at the same time. I did not watch them; this is built from their reports and from commands I ran afterwards, so treat the timings as theirs.

**What each track did.**
- MCP spec: wrote `.kiro/specs/stackyard-mcp/{requirements,design,tasks}.md` (19 requirements, 140 criteria). It could not run tests; its shell was interrupted twice.
- MCP implementation: built `mcp/` (14 tools), the skill `.kiro/skills/stackyard-author/SKILL.md`, and five `tests/mcp-*.test.ts` files plus helpers. A write to `.kiro/settings/` was refused, so `.kiro/settings/mcp.json` does not exist; the file to copy is `mcp/mcp.example.json`. It could not tell whether a Kiro hook or a permission rule refused it.
- Play links, Explain, Fix it: `src/export/playLink.ts`, `src/app/PlayLinkWindow.tsx`, `src/app/ScriptHelpWindow.tsx`, `src/ai/scriptHelp.ts`, `api/_lib/modes.ts`, with `tests/playLink.test.ts` and `tests/scriptHelp.test.ts`.
- Unit and property tests: `tests/dither.test.ts`, `tests/history.test.ts`, `tests/changeset-properties.test.ts`.
- CI and deploy docs: `.github/workflows/ci.yml`, `.github/workflows/uptime.yml`, `docs/DEPLOY.md`. Written from the code; none of it has run on GitHub, Vercel or Upstash.
- Sample stack: "How Stackyard Was Built" (`src/samples/howBuilt.ts`, `tests/howBuilt.test.ts`).
- AI flow and mobile end-to-end tests: a fake AI model (`api/_lib/fake.ts`, `tests/fakeAi.test.ts`), `e2e/ai-flow.spec.ts`, `e2e/demo-ai-path.spec.ts`, `e2e/mobile.spec.ts`, and a Playwright config that turns the fake on only for its own server on port 5174.
- Polish: its report only covers the hook failure and its own test counts (24 files, 353 passed). The first screen (`src/app/FirstScreen.tsx`), the one-bit checks (`tests/one-bit.test.ts`, `e2e/one-bit.spec.ts`) and the screenshots (`docs/screenshots/`, `e2e/screenshots.spec.ts`) appeared in this period; I cannot say which track made each.
- Documents (this track): `README.md`, `docs/demo-script.md`, `docs/kiro-writeup-notes.md`, `docs/blog-outline.md`, `docs/social-blitz-outline.md`, task ticks in `.kiro/specs/stackyard-core/tasks.md`.

**What failed.**
- `verify-on-stop` fired after the tracks stopped and, in every report that mentions it, said all test files failed at collection with `Cannot read properties of undefined (reading 'config')` and "no tests". Typecheck passed in the same run. The reports put the failures at 12:55, 13:36 and 14:19 (their clocks) and say the affected files included ones nobody touched (`secrets.test.ts`, `validator.test.ts`). In each case the track ran the suite or `node .kiro/hooks/scripts/verify.mjs` by hand and it passed (312, 256, 332 and 353 tests were the counts reported). The cause is still not known.
- Things I checked while writing this entry: with nothing else running I ran `node .kiro/hooks/scripts/verify.mjs` with standard input closed (`stdin is TTY: false`, the value the failing runs logged). It passed (24 files, 353 passed, 1 skipped). So a non-terminal stdin alone does not cause the crash, and two test runs overlapping is still only a guess; one track says no other node process was running at the time of its failure.
- Several tracks had their shell interrupted (`^C`) while running vitest, and so did mine. A foreground run in my shell was interrupted twice; the same command run in the background finished. I do not know why. The interrupted runs gave no result and I did not count them.
- `tests/playLink.test.ts` "says a stack is too big and points to file export (32.3)" failed in the unit-test track's run while another track's `src/export/playLink.ts` was unfinished. It passes now. I did not see the failure myself.
- My Playwright run emptied `test-results/` (Playwright does that), which deleted the old `test-results/hook-verify.log`. The file is git-ignored; my later run of the script wrote a new one, which only shows a passing run. The failing runs' logs are gone.

**What the tests caught.** No report from this session says a new test found a bug in the code it covers. The one failing test above was a test running against unfinished code. No property test has a recorded failure; they were written next to the code and have passed. I would rather leave that gap in the write-up than invent a story.

**Which hooks fired.** `verify-on-stop`: yes, repeatedly, with the crash above. `reference-drift`, `guard-secrets` and `build-log`: no recorded run. This file's entries were written by agents on request, not by the `build-log` hook. The `.kiro/settings/` write refusal might have been `guard-secrets`; nothing says so.

**Checked at the end of this entry (2026-11-07, Windows, Node v24.15.0).** `npx tsc --noEmit` exit 0. `npx vitest --run`: 24 files, 353 passed, 1 skipped. `npm run build` exit 0. `npx playwright test` on seven spec files (not the screenshots spec): 15 passed in desktop, iPhone 13 (Chromium) and Pixel 7 profiles.

**Task list.** Ticked in `.kiro/specs/stackyard-core/tasks.md`: 3.3.1, 5.10, 6.2, 13, 14. Each has a test file that passes. 13 and 14 have no browser-level test of their own; their windows appear in the screenshots. Still open: 8.7 (needs a Gemini key), 11 (real phones), 12.2 and 12.3 (deploy, uptime), 15.3 (the MCP spec's own rule says to tick it after its tasks 1 to 11 pass, and 1.3 and 11.1 are open).

**Update, 2026-11-07 (after the entry above): the hook crash is reproduced.** `verify-on-stop` fired again right after I finished, and again every test file failed with `Cannot read properties of undefined (reading 'config')` ("24 failed, no tests"). This time the log was intact. It shows `cwd: c:\Users\hites\Desktop\kiro_all` and `root: c:\Users\...`, with a lowercase drive letter. Every passing log I had seen showed `C:\`. With nothing else running, I ran `node .kiro/hooks/scripts/verify.mjs` twice with standard input closed: from `cd /d c:\Users\hites\Desktop\kiro_all` it failed with the same error (exit 1), and from `cd /d C:\Users\hites\Desktop\kiro_all` it passed (exit 0). So the crash depends on the case of the drive letter in the path that Vitest is started from, not on stdin or on overlapping runs, which I had suspected. I do not know why Vitest breaks (probably two spellings of the same file counted as two modules, which is a guess). I did not fix it: the hook script and the Vitest config are not files I own. A fix would be to uppercase the drive letter of `root` in `.kiro/hooks/scripts/verify.mjs` (or set the Vitest `root` the same way). It is also not proven that every earlier failure had this cause, since those logs were overwritten. This also means `npx vitest --run` typed in a lowercase-drive terminal would fail the same way (not tried).

**What remains.** Everything in the "User actions remaining" list in `README.md`. The biggest unknowns are the real Gemini path, the first deployment, whether Kiro can drive the MCP server, and the hook crash. Nothing from this session is committed yet.

## 2026-11-07 (final integration, track F)
**Checked on the merged checkout, from C:\Users\hites\Desktop\kiro_all:** 
px tsc --noEmit exit 0. 
px vitest --run 24 files, 354 passed, 1 skipped (first run of the step: 353 passed, before the new test below). 
pm run build exit 0. 
px playwright test: 15 passed, 6 skipped (the screenshots spec, which only runs on request).
**Hook crash, part 1 (reproduced again, then changed).** Running `node c:\Users\...\verify.mjs` printed `root: c:\Users\...` and "24 failed" at collection. I made `verify.mjs` uppercase the drive letter of its root. The same command then logged `root: C:\Users\...` and no collection failure. The hook has not fired on its own since the change.
**Hook crash, part 2 (found by that rerun).** The rerun showed 23 files passed and one worker killed: `Assertion failed: code_point < 0x10FFFF, file src\idna.c, line 397` (exit code 3221226505) while running `tests/mcp-properties.test.ts`. Run alone, that file crashed in 1 of 8 runs, and its path-safety test in 3 of 25. A throwaway script logged every file name before using it; the last name before the crash held U+10FFFF (fast-check's `binary` strings reach it). A direct `fs.writeFileSync` with that character aborts Node 24.15.0 on Windows; U+10FFFE and U+FFFF are fine. Real effect: an MCP `create_stack` with that character in the title would have killed the server process. Failing test first (`tests/mcp-store.test.ts`, `fileBase`), then `mcp/names.ts` drops the character. After the fix: 0 crashes in 30 runs of the path-safety test. This is the first bug a property test found in this build: the property test did not report it as a failed assertion; it killed its worker, and I found the cause by logging inputs.
**A slow test.** In the first full run of the step, the round-trip property in `tests/playLink.test.ts` took 7.8 s (limit 5 s) and failed with a timeout; alone it takes about 1 s (6 runs). I gave it a 30 s limit, like the MCP property tests. The assertions are unchanged.
**Other changes.** `.gitignore` now ignores `.env.*` except `.env.example`. README counts updated. `.kiro` is not ignored (`git check-ignore -v` printed nothing for `.kiro`, `.kiro/steering`, `.kiro/specs`, `.kiro/hooks`, `.kiro/settings`).
**Not done:** the lowercase-drive crash was only fixed in the hook script; `npx vitest --run` typed in a lowercase-drive terminal was not tried.

## 2026-11-07 (evening): a warmer frame, Pip, and the status capsule

The builder asked for a more premium feel: illustrations, characters, thoughtful color, and a status pill like the one on phones. Two decisions before any code:
- **Color only around the cards.** The cards, the samples and exported files stay 1-bit, which is the product's identity. The app frame got a warm palette (cream, warm ink, night plum, pumpkin, lantern yellow) in one file, `src/app/palette.ts`, with CSS variables to match. `.card-frame` resets its own ink and paper to pure black and white. Requirement 28.1 was revised to say exactly this, and Requirements 35 and 36 were added for the capsule and for Pip.
- **No Apple name.** The pill is called the status capsule everywhere. "Dynamic Island" is an Apple trademark and the hackathon rules forbid Apple trademarks.

What was built: Pip, an original pixel character drawn from text grids (`src/app/Sprite.tsx`) with five moods; a night-yard illustration drawn with SVG shapes (`src/app/Hero.tsx`); sample tiles on the first screen, which now replaces the Stacks window on a first visit; and the capsule (`src/app/Capsule.tsx`), which hangs from the menu bar and grows for AI steps, running scripts (with Stop), sounds, finds, undo, mode changes and errors.

What the tests caught:
- The old 1-bit tests failed, as they should once color was allowed. They were rewritten to check two separate rules: everything inside a card is pure black and white (computed colors, no transparency, every canvas pixel), and the frame uses only palette colors. A unit test also checks that `styles.css` and `palette.ts` agree.
- The palette browser test found a color that isn't in the palette, `rgb(138, 111, 52)`. The cause was a `steps(2)` animation drawing a halfway color between lantern yellow and ink on the save dot. It now uses `step-end`, which never blends.
- Moving the sample buttons onto the first screen gave two buttons with the same name, which broke seven browser tests. The tests now name the tile or the Stacks window they mean.
- Screenshots showed two things the tests didn't catch: a disabled default button was an empty orange blob (its words were dithered onto a fill that hid them), and the script editor's line numbers ran together on one line ("12345"). Both are fixed.
