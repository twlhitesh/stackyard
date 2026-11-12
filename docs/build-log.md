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

## 2026-11-08: the fusion redesign, the new status capsule, and a clean-up

**What changed.** The owner asked for a deep study of two reference sites, a clean-up of test and scratch files, and a much better status capsule.
- **Recon with Kiro's tools.** Playwright MCP drove the two reference sites with real wheel and pointer input: it read computed styles and CSS variables, listed the network requests, and saved screenshots at each scroll position (`docs/research/`). The cloned `ai-website-cloner-template` supplied the method (map, observe, build, compare). Reading the sites' public JS showed how their motion works (smooth scroll library, a line-field renderer, a rigged hand). Those algorithms are written up in `docs/research/peabodyhouse-engine-notes.md` and re-implemented from scratch in `src/app/fx/`. No code, fonts or artwork were copied; the glove and eye tokens are drawn in this repo.
- **Context7 power.** Used once, for real: checking the Lenis setup against current docs. It showed that the home screen needed `allowNestedScroll: true`, because the playground text box and code blocks scroll on their own and smooth scrolling would have taken over the wheel there. Fixed in `src/app/fx/useHomeMotion.ts`.
- **Capsule.** Rewritten as one shape that measures its content and morphs on a spring (`src/app/Capsule.tsx`, `src/app/capsule.css`): a card deck when opened, an AI build with steps and a timer, a running-script timer with Stop, and a finished-build burst.
- **Clean-up.** The owner removed all automated tests and test scripts (`tests/`, `e2e/`, Playwright and Vitest configuration, scratch scripts, build output). Two hooks that ran tests were removed. A new hook, `typecheck-on-stop`, runs `npm run typecheck` after each agent turn. A backup of what was removed is outside the repository, and the files are in git history.

**What went wrong.**
- PowerShell's `Get-Content`/`Set-Content` re-encoded several files and turned `·` and `–` into garbage. It was found by looking at a screenshot, then repaired. From then on edits used the editor tools.
- The browser used for screenshots only draws a frame when asked, so the first captures of the capsule showed it mid-animation at the old size. It looked like a layout bug and took four runs to see that it wasn't. Lesson: take a throwaway frame, wait, then take the real one.
- The in-app sample "How Stackyard Was Built" still named the deleted test files. Found by searching the repo, not by running anything. The cards were rewritten to say what was removed.

**What was not tested.** No automated test exists any more; everything above was checked by running the app in a browser and looking at it, at 1440 px and 390 px. The real Gemini API has still never been called: the AI-build views were driven with a mocked server that fails once and then answers with a saved stack.

## 2026-11-08 (later): a design audit against "AI slop", and the first real Gemini runs

**The audit.** The owner said the product felt overwhelming and some things were misplaced. I read published checklists of AI-design tells (a catalogue by funboy322, the Anthropic frontend notes it quotes, and UX writing on progressive disclosure) and then looked at my own screens with that list. Several of my own earlier choices were on it: tracked all-caps labels above headings, one highlighted word in the headline, a row of identical cards, numbered "how it works" steps, a stat that said "0%", and Inter as the only body face. What changed:
- The home screen went from ten sections to five (hero, the six ways in with a live preview of the card under the pointer, the acted-out demo, the contrast with typical AI code, and "ask for something small"). The duplicate examples gallery, the numbered steps, the dark AI slab and the playground (now one click away) were removed. Scroll length 4,184 px to 3,227 px.
- Labels are sentence case; the headline has no highlighted word; the success-rate stat stays hidden until there are at least 20 finished runs.
- Body text is Atkinson Hyperlegible, chosen for legibility. Inter is gone.
- On the stack screen, "Things to try" is closed by default and the card window shows the stack's name on its title bar.
- On phones, the stack screen had no visible Home button, and the opened capsule spilled off the right edge of the screen. The deck now has a Home chip and centres on the screen; its width was measured, not guessed (366 px, no overflow).

**Real Gemini.** The owner supplied an API key; it is in the git-ignored `.env.local` only. First run: the request hung for 50 seconds and failed. Direct calls showed the key was fine and `gemini-3.5-flash-lite` answered in 2.5 s, while `gemini-3.8-flash` returned a 503 and then hung. Fixes in `api/_lib/`: fall back on "did not answer" (not only on quota), a 20 s limit on the primary and 30 s on the fallback so both fit Vercel's 60 s limit, a 90 s skip after a primary failure, and `thinkingLevel: "low"` for Gemini 3 and 4 models (Context7 docs). Results: planet quiz 5 s on the first try during a window when the primary happened to answer; recipe box needed 3 attempts (the capsule showed 2/3 and 3/3); times-table game 30 s (one primary stall); bake-sale price list 4 s once the primary was being skipped. Four runs is not a success rate.

**What went wrong.** My first "real" run was not real: mock routes from earlier test sessions were still installed in the browser and answered with a saved stack. It was caught because the stack that appeared was Haunted House, not a quiz. Mocks are now cleared at the start of every run.

**Security note.** The key was pasted into a chat. Rotate it in AI Studio after the hackathon (or sooner), and never paste it into a file other than `.env.local`.

## 2026-11-08 (night): two screens, a centred notch, springs, and a writing pass

**What the owner saw.** The notch sat off-centre; the brand button in the bar only showed on hover; the "Take the tour" button spilled out of the bar into the hero; the single page read as marketing while wearing a File/Edit menu bar and a footer; almost nothing animated between states; and a lot of the wording sounded like an AI wrote it. All five were right.

**What changed.**
- **Two screens.** `/` is the website (`src/app/Site.tsx`): its own bar with page links and one "Enter Stackyard" button, no app menus, and a notch that names the section you are reading. `/stackyard` is the computer (`src/app/Desktop.tsx` plus the existing stack screen): menu bar, a dithered desk, a window of stacks as 1-bit icons, and a message field, after the home window on hcsimulator.com but in our own pictures. Links from the website carry what to open (`?open=haunted`, `?ai=...`, `?tour=1`) and the computer does it once on arrival. Vercel serves `/stackyard` through a rewrite in `vercel.json`.
- **The way between them** is a pair of eyelids (`RouteCurtain.tsx`): they close in 240 ms, the route changes while the screen is covered, and they open on a spring. Reduced motion skips it.
- **The notch** is now `position: fixed` with auto side margins (`src/app/Notch.tsx`), so nothing in the bar can push it. Measured: centre at 720 of 1440 and 195 of 390. Both screens use the same shell.
- **The bar.** The hover-only brand text is gone. The logo is now a Stackyard menu (About, Desktop, Back to the website), the way the Apple menu worked on the machines this imitates. Below 980 px the menus would run under the notch, so they move into one sheet behind a Menu button.
- **Motion** follows the Apple-design notes from ui-skills.com (read in full): springs instead of fixed-length transitions, windows and menus that grow out of where they sit and leave the way they came, a scrim and sheet for dialogs, press feedback on pointer-down for menus, `prefers-reduced-motion` honoured through `MotionConfig`. Library: Motion (MIT). It is loaded lazily (`LazyMotion`, `m` components) so exported files only grow by about 90 KB raw (player 312 to 402 KB).
- **Words.** I read the avoid-ai-writing rules (SKILL.md and its pattern catalogue) first, then went through the website, desktop, AI windows, errors, dialogs, the tour and the sample descriptions: removed "please", "helper", filler hedges, a stacked triple in the demo heading, "I" speaking for the app in places, and fixed claims that had gone stale (Gemini, tests). I left the interpreter's own error voice alone ("I expected X after Y but found Z"): it is specific and consistent. I did not rewrite the HyperTalk reference, the authored text inside the sample stacks, or the prompts sent to the AI.

**Not copied.** The Skiper UI "dynamic island" page was the prompt for the notch's states, but its code is behind a paid license key, so none of it was used; the notch is written from scratch. The product keeps calling it the notch or the status capsule.

**What went wrong.**
- A scripted edit left a literal backtick-n in `Capsule.tsx` and the typecheck caught it. Edits now go through one reviewed replacement list that reports any phrase it could not find.
- The first run of the new site reload showed a blank plum screen for a moment. It was Vite re-optimising the new dependency, not the product; it did not repeat.
- Some phone widths overflowed (the "Enter Stackyard" button met the notch at 390 px; the opened notch ran off the right edge). Both were found by measuring boxes, not by eye, and fixed.

**Not done.** The author-mode toolbar, script editor and several dialogs got the new window animation but were not redesigned. The HyperTalk reference and the AI prompts were not edited for tone. No screen reader was used. Tablet widths (600 to 980 px) were only spot-checked.

## Nov 8, 2026: notch engine, window lights, Dock

- Notch rebuilt as an SVG shape with spring motion (Motion), drag with rubber band, long-press, and a second small bubble when two things happen at once (for example the AI building and a script running).
- Every window and dialog got red, yellow and green lights. Red closes, yellow shrinks the window into the Dock, green zooms (or hides the side panels on a card). Dialogs have red only.
- New Dock with magnification, minimize and restore. It is hidden on narrow screens and touch devices, and tucks away while a stack is open.
- All art is original pixel art. No Apple names or assets. Skiper UI was not used (paid).
- Player bundle is about 405 KB.
- Checked by hand in a browser: notch centering, drag limits, dock magnification, minimize, zoom, panel hide and shade, second bubble. Not yet checked on a real phone.

## Nov 8, 2026: floating pill notch, calmer first load

- Notch is now a floating pure-black pill (32 px tall, fully rounded, no shoulders or offset shade), after jhaemin/dynamic-island: it grows into a rounded card, content blurs and scales in, and a second activity splits off as a separate pill through the gooey filter.
- First load: the page is cream from the first paint (no purple), fonts load before the first render, and the page, hero text and hand start together once everything is ready. The site code is no longer lazy-loaded, and the app preload waits until the hand has finished.

## Nov 8, 2026: the portal

- Studied the ring effect on contentarchitecture.dev (docs/research/contentarchitecture-notes.md) and wrote our own: src/app/fx/portalRings.ts (WebGL2, one instanced draw) and Portal.tsx. HyperTalk words in rings, hover melts letters to dots, hold tightens and warms them, release ripples and dives into the computer through an iris (route.ts, RouteCurtain.tsx).
- Checked by hand: hover, hold to 'Let go', release, arrival at /stackyard, no console errors. Not checked: touch devices, Safari.

## Nov 8, 2026: Pip replaces the hand

- The pointing glove is gone. Pip now sits in the eye of the portal: asleep until the rings reach him, leans toward the pointer, concentrates and shivers while you hold, and spins into the centre on the dive. The hand was a generic HyperCard nod that covered the rings and competed with the product's own character.

## Nov 8, 2026: a live card in the eye of the portal

- Pip is out of the hero again. The centre of the portal is now a real Stackyard card (PortalDeck.tsx) that flips through real sample stacks with the interpreter's own HyperCard visual effects (dissolve, wipe, iris, checkerboard, barn door, scroll, blinds, zoom). A chip under it shows the two lines of HyperTalk that would run. Holding pauses it and the chip turns into 'visual effect zoom open / go to card Stackyard'; releasing zooms the card at you while the iris opens. Reason: it shows the product (a card that changes because a readable script said so) in the first seconds, and a hand or a mascot did not.

## Nov 8, 2026: Pip in the eye, drawn properly

- The card in the middle of the portal is gone (it looked like a widget, not a character). Pip is back at 220 px, drawn fresh on a 20x22 grid (PortalMascot.tsx): sleeps until the rings reach him, eyes follow the pointer in whole pixels, blinks, waves now and then, strains and sweats while you hold, jumps with a glow when the hold is full, leaps into the rings on release. A speech bubble says what to do until the pointer arrives.

## Nov 8, 2026: the glove holds Pip

- The old cartoon glove is back, redrawn on Pip's pixel grid (three fat fingers, a thumb, striped cuff, a pumpkin sleeve running off the bottom). It rises into the panel from below and grips Pip by his lower edge. It tilts with the pointer, lifts him when the hold is full, and on release Pip leaps into the rings while the hand sinks away. (Glove.tsx is gone; the hand now lives in PortalMascot.tsx.)

- The pixel hand looked wrong, so it is now a smooth vector fist in the old glove's style (thick ink outline, cream fill, shaded undersides): four curled fingers, a thumb across them, striped cuff, pumpkin sleeve. It grips Pip's lower edge.

## Nov 8, 2026: Pip in 3D

- The hand is gone (two attempts, both looked bolted on). Pip is now a real 3D index card in CSS 3D (PortalMascot.tsx, no libraries): front face, a back with ruled lines and the fold on the correct side, eight paper-coloured slices for a visible edge, face layers floating in front for parallax, a shine that slides with the tilt, a floor shadow and a lantern glow. He sways, turns toward the pointer, shakes while held, twirls (showing his back) when the hold is full, and spins into the rings on release. Checked frame by frame in the browser, including the back at mid-turn.

## Nov 8, 2026: a stack of cards instead of a mascot

- The centre of the portal is now a 3D stack of five index cards (PortalStack.tsx, CSS 3D, no libraries), one per sample: pixel icon and name on the front, ruled back, solid paper walls round each edge so they are slabs from every angle. The stack sways and turns toward the pointer; every 3 s the top card lifts, flips over and tucks in at the back (Web Animations API). Holding fans the cards out and makes them tremble; a full hold spins the whole stack; letting go spins it into the rings. PortalMascot.tsx (3D Pip) is removed; Pip stays in the footer, the tour and the app.

- The deal no longer collides: the top card now rises straight up until it clears the stack (Web Animations API keyframes, all poses with the same transform list), turns over in the air, travels back above the others and drops in behind; the rest wait 420 ms, then slide forward along their own planes, one card-thickness apart. Each card's back carries real HyperTalk from its sample (e.g. Haunted House: on mouseUp / play "creak" / go to card "Hall"), readable while the card hangs in the air. Checked by pausing the animation at 0, 12, 25, 40, 55, 65, 75, 85 and 95 percent.

## Nov 8, 2026: Pip balanced on the glove's fingertip

- The stack of cards is out; Pip and the hand are back, done properly. The original home-page glove (same SVG as before, in its pointing pose) rises from the bottom of the portal, and 3D Pip balances on the tip of its index finger like a spinning book (PortalMascot.tsx). The arm leans from the wrist toward the pointer and Pip rides along; he wobbles as he balances, teeters harder and strains while you hold, spins on the fingertip at full hold (his edge and ruled back go round), and on release the finger flicks him up into the rings while the glove sinks away. Fixed along the way: the hold shake had replaced the arm's rise animation, so the arm replayed its entrance; the shake now has its own wrapper.

## Nov 8, 2026: the glove holds Pip, and lets him go

- Pip has a full body now (card for head and torso, arms with round mitts, legs with shoes) and hangs from a glove that comes down from the top of the portal on a pumpkin sleeve, drawn in the old glove's style. Thumb and index finger pinch the top of his card in a V. He swings like a pendulum with his legs swinging; holding makes him struggle (legs kick, arms flail, the swing grows); a full hold makes him cheer. On release the finger and thumb open, the glove lifts away, Pip drops spinning into the middle of the rings, and only then (520 ms later) does the iris open onto the computer. Checked frame by frame.

## Nov 8, 2026: home page performance pass

- Measured first, with a Chrome trace of the production build (LCP 1268 ms, 96 ms of forced layout, a 650 KB computer chunk fetched at 3.5 s) and a per-package bundle breakdown.
- Home JavaScript on the critical path went from 528 KB to 347 KB (about 173 to 115 KB gzip). The interpreter, validator and samples no longer load with the first screen: main.tsx reached them through playLink.ts, and the AI status check pulled in the whole AI client. HeroDemo, Playground and the sample previews are separate chunks, prefetched at idle and mounted only near the viewport. The 512 KB export player is behind a dynamic import, so the computer chunk dropped from 561 KB to 47 KB. Animation features load after first paint.
- Runtime: Site holds no state and renders once (the AI status, the notch label and the hovered example each live in their own component). One shared pointer listener instead of four, applied once per frame. Eye positions are measured once, not on every move. The Lenis frame loop runs only while the page is moving. 3D Pip is a few paths per face instead of about 700 rects. Sections below the first screen use content-visibility, so the browser skips their layout and paint until they are near. The demo no longer wakes 25 times a second while off screen.
- Cleanup: the hero has one button (Enter Stackyard) and the notch menu one action; about 60 dead CSS rules (old gallery, tile and AI-band styles) are gone; /assets gets immutable cache headers.
- Repeat trace: LCP 1039 ms, forced layout 19 ms, no late 650 KB download. Checked by hand: nav anchors, lazy sections, the playground, export (downloads Haunted House.html), phone width. Not measured on real hardware.

## Nov 9, 2026: outside review, first pass (F3, F1, F2, F10)

A reviewer read the zip and wrote a work list (Downloads, "Stackyard product and engineering review"). He did not run the app, and some of his evidence is from old screenshots. What I did and found:

- **F3, the checker claimed more than it proved. True, fixed.** `src/validator/dryRun.ts` is new. The old dry run silently stopped after 8 seconds and the app still said "Every button was pressed." Now every pass counts what it ran (`Coverage`), nothing is skipped silently, and the sentence shown to a person is built from the numbers (`coverageLine`). Clones no longer copy the pictures, so a 20-card, 480-button stack is covered in full in about 0.6 s. A second pass presses every button in order, twice, on one copy so state carries over. A third pass runs the AI's optional `checks` (a few presses, then "this field should say that"); `src/ai/format.ts` reads them forgivingly, `api/_lib/modes.ts` runs them, the prompt asks for them, the MCP `validate_stack` tool takes them and returns the coverage. The thorough passes run only for AI-written stacks (and when asked), so opening an old file or a play link is never refused for something only the stricter pass finds. Hard-coded "every button" copy in the AI window, the demo and the site now comes from the coverage or says less.
  - Checked by hand with a throwaway script (not in the repo): all five samples pass thorough with full coverage; the wrong-field quiz fails with a readable message only when a check is given; a check naming a missing button is set aside and noted.
  - Not done: the real Gemini path has not been run since this change, so whether models write useful checks, and whether wrong checks cost retries, is unknown. The prompt tells the model to send fewer checks when unsure.
- **F1, the script is hidden behind Ctrl+Alt+click. Not true of the current build.** The Script panel beside the card shows the script of whatever you point at, there is a "Reveal scripts" switch, and a list of the card's scripts as chips; narrower screens get a "Scripts" drawer. The reviewer's screenshots predate that. What was stale was the text: the welcome card, the tour and the demo script still told people to Ctrl+Alt+click. Changed to "point at it, press Edit script", with the shortcut mentioned second.
- **F2, the editor covers the card. True, fixed on wide screens.** At 1241 px and up the editor opens inside the Script panel (which grows to 460 px); the card stays in view. A script that parses is applied about 0.6 s after typing stops; one with a mistake is not applied and the panel says the card is still running the last good version. Typing is one undo step (edits within 5 s coalesce). Narrow screens keep the floating window. Checked in a browser: change "Correct!" to "Bravo!", click the button, the dialog says "Bravo!"; break a line, the button keeps running the old script.
- **F10.** The README has an empty "Why I built this" for the author to fill.
- Open from the review, and why: F4 (first-screen and AI dialog rewrite) partly contradicts the decision to make the portal the way in and keep one button; F6 (restore the tests) contradicts the earlier decision to run no automated tests; F5 needs 15 real Gemini runs first; F8 and F7 not started.

## Nov 9, 2026: homepage cleanup and a sharper notch

- The six eyes no longer show sample stacks. They are six kinds of people (teachers, parents, shop owners, hobbyists, students, anyone); the pair under the pointer says one small thing that person might make, and pressing it starts the AI on that idea. The samples are still on the desktop inside the app.
- Removed from the home page: "What happens after you ask" (and the HeroDemo code), "AI app builders hand you code you can't read..." and "Try a line of HyperTalk here" (and the Playground code). The nav now has two links. About 80 more dead CSS rules went with them.
- Notch, rebuilt as plain DOM (Notch.tsx, capsule.css). The old one drew a goo filter inside an SVG whose filter region started exactly at the pill's top edge (so the top was clipped), clipped the text with a path, scaled it on press and blurred it while it changed. All of that is gone: the pill is a div with an animated width, height and radius, centred with a margin instead of a fractional transform, sized in whole pixels, with opacity-only cross-fades. On the home page it never changes: it says "Stackyard" and the AI dot whatever you scroll to, and opens to one button. The app's notch uses the same component; its second-activity bubble is now a plain pill that slides out from behind it (the liquid merge is gone, deliberately).
- Checked in a browser at 1x: the pill's box sits on whole pixels (left 641, width 157, height 32), the label does not change from the top of the page to the footer, open and hover states are clean. Not checked on a 2x or 3x screen, which is where softness would show first.

## 2026-11-10: Azure becomes the AI, stacks get pictures, new samples

**What changed.** Gemini is gone. The AI function now talks to Azure AI Foundry (Azure for Students credit, UAE North, pay-per-call deployments only) with Groq as the text backup, through one OpenAI-compatible provider class and a router (`api/_lib/provider.ts`). Three roles: a writer (gpt-5-mini) writes the stack and describes a picture for important cards; an illustrator (FLUX.2 pro) draws each picture through `/api/draw`; an eye (gpt-4.1-mini) finds the clickable objects so invisible buttons land on them. Pictures become 1-bit card pictures in our own code (`api/_lib/png.ts`, Atkinson dithering, no image library). A daily dollar budget, signed tickets and a picture cache protect the $100.

**Evidence and what failed.**
- Research first: 38 HCSimulator stacks studied with Playwright (`docs/research/hcs2/`), Groq and Azure probed with real calls (`docs/research/groq/`, `docs/research/azure/`). The Azure CLI and the Azure MCP server found which regions and models this student subscription can use: most image models had zero quota; FLUX.2 pro and gpt-oss-120b did not.
- gpt-oss-120b returned broken JSON in 3 of 3 long stacks on both Groq and Azure (`docs/research/azure/jsonmode.ts`). gpt-5-mini always returned valid JSON, so it became the writer. Its script mistakes are caught by the existing checker and fixed in a retry.
- Hotspot boxes were tested four ways against a known picture (`eye-test.ts`); a 0-1000 grid at low detail was closest, within about 20 pixels.
- First full build through the real UI: "a haunted lighthouse" became 4 cards and 3 pictures in 63 s, 13 buttons pressed by the checker.
- New samples (Night Kitchen, Ghost Flip, Poem Machine, Lights Out, Corner Shop Till) use art drawn by the same pipeline (`scripts/sample-art.ts`, prompts kept there). The model wrote "PICKLES" and "TEA" on jars in one picture despite the prompt; the art brief now forbids labels. The eye's boxes for the kitchen were too loose for clean puzzles, so those hotspots were placed by eye. `scripts/check-samples.ts` runs the checker on every sample: all 10 pass.
- The desktop at /stackyard became a gallery of each sample's real first card, with a prompt bar for the AI.

## 2026-11-10: UX/UI review of /stackyard, and making builds reliable

**What changed.** A review of the home screen and stack screen with Playwright (screenshots at 1440, 1280, 820 and 390 wide, a Tab walk, a contrast scan, target sizes, landmarks), plus guidance from WCAG 2.2 (24 px targets, focus not obscured, focus appearance) and first-run/empty-state articles.

**Found and fixed.**
- Opening any sample saved a copy to "Your stacks" (25 entries, mostly duplicates), and the tour reopened without its coach. Samples now open "pristine" and are saved only when edited or typed in (`ws.openSample`, `markEdited`).
- The gallery needed a double-click to open, and its detail box with the Open button was below the fold and under the dock. One click now opens; details follow hover/focus beside the heading.
- "Build it" opened a second window that needed another click. It now starts the build itself; on the very first use, ticking the 18+ box starts it.
- The hidden Script panel made the page scroll sideways by 65 px (`overflow-x: clip`). Card-jump dots were under 24 px (24 px targets via `::after`). Dock restore buttons were two identical unlabeled icons (now labeled pills). Added a skip link, `id="main"` landmarks and per-screen page titles.

**Reliability, with numbers (`docs/research/azure/failstats.ts`, `success.ts`).** First-try pass of the writer was 0 of 18 at the start. Causes, in order: unknown functions (`lowercase`, `format`, `toLower`), `global a b c` without commas, variables with no value at card open, invented icon names, the model's own wrong self-tests, a missing first-line comment, `(if ... )` as an expression, curly quotes. Fixes: added `lowercase`, `uppercase`, `format` to the language; server-side repairs (`api/_lib/repair.ts`, `modes.ts`) for globals, starting values, comments, symbols; invented icons ignored; the AI's wrong self-tests dropped on the second attempt (and said so in the report); the checker now opens each fresh copy the way a person does (runs `openStack` first); prompt rules for the rest. First try rose to 9 of 24, and **13 of 16 builds finish within three attempts** (3 at a time). What did not work: answers got long (21-31 K characters for a ten-word quiz with a picture on every card), which took 40-80 s and hit the 38 s limit; the backup (Groq free tier, 8 K tokens a minute) cannot take this prompt, so a slow primary looked like "resting until tomorrow". Fixed by guiding to 3-8 cards, the primary getting 50 s, and the backup only used when enough time is left.

## Nov 10: sharper discs, one AI flow, pictures that arrive
- Held discs looked soft: each label was a live SVG with blend modes, re-rasterized at low resolution while dragged. Labels are now drawn once into a 1024 px canvas (DiscLabel.tsx) and shown as one image; the 1-bit picture is enlarged nearest-neighbour first so dots stay crisp.
- Disc photos regenerated at 2048 px (desk-photos.ts name:hd:px2048) and cut with a box-based edge finder (desk-cut.mjs).
- Missing AI pictures: the FLUX deployment allowed 5 requests a minute while stacks planned up to 20. Raised to 15 (the regional quota), 429 now means 'busy' and the page waits and retries; max 12 pictures per stack.
- Prompt: 5-9 cards, rule 17 (make it worth opening), and a validated richer example (The Lighthouse).
- One AI flow: every 'Make a stack with AI' goes to the desk composer; BurnPanel shows real steps with clocks and each card's picture as it lands.
- Menu bar and notch only inside stacks; website notch and duplicate CTA removed; sounds rebuilt (no motor/spin whine, no 'Playing...' capsule).

## Nov 10 (later): loading screen, sounds everywhere, Reveal scripts, deleting discs
- Loading screen (disc/DiscLoader.tsx), from a recon of previouslyinstalled.com's bundle (phases spin up, reading, opening; a 4 px bar; Escape cancels). The disc you put in spins, speeding up and slowing to a stop; the stack opens behind the screen.
- Desk sounds are CC0 Freesound recordings (public/sounds/CREDITS.md), cut by scripts/cut-sounds.ts; a dropped disc stays where it lands. Interface sounds: one click listener (useUiSounds.ts) on the computer and the website, plus window, dialog, delete and finished-build sounds.
- Reveal scripts: the dashed outline was invisible on pictures and the switch looked the same on and off. Now parts are outlined in black and white with a 'script' tag, a click opens the script instead of running it, and Card script / Stack script links appear.
- Deleting: drop one of your discs on the bin, or press Delete on it; confirm, then Undo for 8 seconds.

## Nov 10 (evening): music for discs
- While a disc burns and while it is in the drive, a CC0/CC BY instrumental track plays, streamed from Jamendo via Openverse (api/music.ts, music.ts, MusicPlayer.tsx). The mood is read from the description (src/ai/mood.ts, word matching, ten moods) and can be changed before Burn or in the player. Controls: play/pause, another track, mood, volume, close (stays off for that disc). Ejecting fades it out; re-inserting brings the same track back.
- Openverse caught: anonymous page_size max is 20 (401 above it); 200 searches/day, so answers are cached 12 h and a fallback list ships (scripts/music-catalog.ts). Tracks with harsh styles or lyrics are left out.
- Bug caught in testing: no saved volume read as 0, so music played silently.

## Nov 10, 2026: the burner, a second machine for the AI

- Request: a CD burner under "Your discs" where AI burning happens, with the description box part of it and Enter starting "the magic".
- Art: FLUX take 1 of the `burner` brief (top-loading, beige, LCD strip). Take 2 had stray hinge parts. `scripts/burner-measure.mjs` found the spindle, LCD and LED; `scripts/burner-cut.mjs` cuts `public/desk/burner.webp` (800 x 883) and writes `src/app/disc/burnerArt.ts`.
- `Burner.tsx`: phases feed → drop → burn → done (or fail). A blank disc drops onto the platter and spins slower than the reader; the burned ring (`.ds-burnmark`) grows with `burnProgress`. The LCD shows `WRITE 34%`, `DRAW 3/8`, `DONE 100%`, `ERROR`, `READY` or `NO DISC`. The LED blinks yellow when ready, red while writing and turns green when done.
- `Feed.tsx`: on Enter, each word of the description lifts off the paper, glows and is drawn into the spindle (staggered, 0.62 s each), and the platter lights up as they land. Then the blank drops in.
- The composer is the burner's paper slip, tucked under its right edge (wide desk). The status line says "Enter burns it" once the box is ready. The BurnPanel takes the same tucked place.
- When it's done, the disc wears its new label on the platter, slows, then lifts off and flies to your pile (phase `made` → `back`). The tray burn in the player drive and its `load`/`burn` phases are gone.
- Bug caught in testing: the burner's `feed` phase class matched the overlay's `.feed` rule, so the burner turned `position: fixed` mid-pour. Renamed the overlay to `.ds-pour`. The words also waited ~300 ms for an animation frame in the test browser; they now start in the layout pass.
- Verified with the fake provider (`STACKYARD_FAKE_AI=1`, generate delayed by Playwright routes): phase order feed 0 ms → drop 590 → burn 1140 → done → made → back → rest; pour positions sampled mid-flight; wide and phone layouts screenshotted (`docs/research/burner-*.jpg`). Typecheck, build, check-samples and check-starters pass. Not yet watched with the real AI.

## Nov 11, 2026: desk layout pass, docked music, stop and other burn edge cases

- Complaint: the paper slip tucked under the burner looked odd, the layout felt off, the music strip collided with other things, and stopping a burn midway had no animation.
- Layout: three columns that never overlap (your discs and the composer on the left, the player drive and burner on one centre axis, the examples on the right) and one bottom row. The desk is now 1440 x 880 scene units. The composer and the progress panel stand on the burner's baseline. Measured at 1440x900: composer 90-494, burner 585-855, drive 507-937, examples from 940, footer from 822, all apart.
- Music: on the wide desk the player lives in the bottom row in place of the tagline (the floating one hides). The volume moved into the mood menu so the strip fits its place. The menu closes on an outside click or Escape. On phones it still floats, with room left under the last disc. While you hold your own disc, the bin takes the left of the bottom row as a "Drop here to delete" tray.
- Burn edge cases:
  - Stop (or Escape): the disc slows down from the angle it was at (Web Animations, never a jump), the LCD says STOPPED, the light turns amber, and the disc is lifted away at 1.5 s. Your words stay in the box, and the balloon says so.
  - Stop while drawing: keeps the stack with the pictures drawn so far. The button says "Stop drawing, keep the disc". This needed `drawPictures` to stop discarding what it had.
  - Failure: the same slow-down, with ERROR.
  - Every burn has a sequence number, so Try again or Burn another pressed during a previous burn's animations cancels them instead of fighting them.
  - Dragging is off while the burner holds a disc.
  - A finished disc slows down to rest at the exact angle it will lie at on the desk, so the hand-off to the pile doesn't jump. It flies there lifted, with a long shadow.
- Bug found by testing: an unknown mood name crashed the page (`MOODS[m].label`). The player now falls back to "Mood", and `music.forDisc` ignores unknown moods.
- Verified with the fake provider: the stop timeline (stop at 6 ms, away at 1527 ms, idle at 2088 ms, words kept), the full burn (feed → drop → spin → done with slow-down → made → fly → rest), the docked player and its menu, and 1024x576 and 390x844 viewports. Not yet tested: Stop during the Draw step, because the fake provider plans no pictures.

## Nov 11, 2026: the AI moves to the middle (a slate on a branch), plus fixes

- Requests: a new disc landed under the others; dragging a disc into the drive didn't work (you had to click); typing in a flat box felt wrong next to the photographed machines; music should live in the notch inside a stack; the AI should sit in the middle like a chat box, on something physical "hanging from a tree branch".
- Causes found:
  - Drag into the drive: `insert` refused while the "Burned" panel was still showing (`burn` set). Putting a disc in now clears that panel.
  - New disc hidden: it took slot 0 even when a disc you had dropped by hand covered it. Free slots now skip any slot a dropped disc covers (within 0.62 D), and the new disc draws above the pile.
- Art: FLUX `branch` take 2 (mirrored so it reaches in from the right) and `slate` take 1. `scripts/hang-cut.mjs` keys them out of black and writes `src/app/disc/hangArt.ts` with the bark's underside (so the strings tie onto the bark) and the slate's screw eyes and writing surface.
- `Slate.tsx`:
  - Two twine strings run from knots on the branch to the screw eyes, and the slate sways about 0.45 degrees.
  - Enter gives it a tug, a damped swing done with the Web Animations API.
  - The composer is written in chalk (Patrick Hand, OFL, self-hosted via @fontsource), with chalk buttons and a ♪ mood select that includes "No music".
  - While burning, the BurnPanel is drawn on the same slate in chalk, with the cards as little pinned paper cards.
- Layout (1440 x 930): the drive at the top left with your discs under it; the slate and the burner on the centre axis; the examples on the right under the leaves; the bottom row unchanged. The words now fall down into the burner. The burner LCD uses VT323.
- Music in a stack: a small turning disc beside the notch while music plays. Opening the notch shows the player inside the deck, with the title, credit, play, next, a mood select and the volume. The floating player hides while a stack is open.
- Enter pressed while a disc is still travelling is kept and runs when the disc lands; before, it was silently ignored.
- Verified (fake provider): wide layout measured (slate 482-946, burner 580-850, drive 27-457, examples from 955); burn → done → drag the fresh disc onto the tray while "Burned" shows → the stack opens; the fresh disc is on top (elementFromPoint); music satellite and deck player in the stack; stop on the new layout; phone layout. Typecheck, build, check-samples and check-starters pass. Harness note: headless Chromium didn't advance CSS transitions between screenshots, so a resized view looked stuck until a frame was drawn. That was the test browser, not the app.

## Nov 11, 2026: the desk fills the window

- Complaint: on a wide screen the desk left dark bands at the sides. It was a fixed 1440 x 930 scene, scaled to fit, so on a ~1.9:1 window it was height-limited.
- `wideGeo(W, H)`: the scale still fits 1440 x 930, but the scene then widens (up to 2400) or deepens (up to 1240) to fill the window.
  - Wider: the left column moves out by 12% of the extra width, the middle by 50%, and the right by 88%.
  - The branch grows to keep reaching past the right edge, keeping its shape.
  - The slate grows with the room (420 to 640), as far as the burner still fits above the bottom row.
  - Deeper: the lower things move down.
- Discs you placed by hand are kept inside the current window. The bottom row lines up with the left and right columns.
- Measured: the stage covers the whole viewport at 1920x990, 1366x650 and 2560x1300. At 1920 the burner ends at 911 and the bottom row starts at 926.

## Nov 11, 2026: "every burn makes Fake Quiz"

- Cause: the builder's `npm run dev` (07:44) ran in a Kiro terminal opened at 07:40, the same time as my test server, which had set `$env:STACKYARD_FAKE_AI="1"`. The new server inherited the switch and answered every request with the practice quiz. Nothing was wrong with the app or the Azure setup.
- Fix: `/api/status` now returns `practice: true` when the practice AI is on, and the slate says "Practice AI: makes a test quiz" in orange, so it can't be mistaken for the real AI again.
- Restarted the dev server on 5173 with the variable removed. Its status reports available, with no `practice` flag.
- Lesson: start test servers with the switch set only for that one command, and never leave the terminal behind for the builder to reuse.

## Nov 11: clean-up, measuring the AI, MCP proven with Kiro, Langfuse

- **Clean-up.** 517 research files (161 MB of screenshots, dumps and probes) moved out of the repo to an archive folder
  next to it; kept the notes that the README cites and the probe scripts behind the Azure decisions. Large asset
  originals and sound scratch are git-ignored. Deleted `.playwright-mcp/` logs, an unused component (`FitThumb.tsx`,
  found by knip) and a one-off script. `scripts/README.md` lists every script and why it exists.
- **Measured instead of guessed.** New `scripts/eval-ai.ts` (`npm run eval:ai`) sends 12 fixed requests through the real
  function. First run: a plain times-table quiz failed all 3 attempts. Causes found, in order:
  - The writer ran at reasoning effort `minimal`. Same 4 requests: `minimal` 1 of 4, `low` 4 of 4. Default is now `low`.
  - The model wrote 27-line handlers and repeated the mistake after "the limit is 25". The feedback now says how to fix it
    (HyperTalk's message path: one shared handler in the stack script), and the system prompt teaches it up front.
  - `target` as a variable name gave an error the model couldn't act on; it now names the word and suggests another.
  - Blank lines counted toward the 60-line script limit, fighting the new advice; they no longer count.
  - Result: 11 of 12 pass with every button pressed. Only 4 of 12 pass on the first attempt; mean 59 s. Not good enough yet.
- **Interpreter, against the HyperTalk paper's grammar.** `the first word of the third line of ...` failed (the `the`
  before an ordinal); `the number of lines in x` failed; `put into` was accepted as a variable named `into`;
  `set the loc of button "Ball" to 100, 50` did not parse and `rect` could not be set. All fixed, each with a check.
  Gap list: `docs/hypertalk-benchmark.md`.
- **MCP, end to end.** New `scripts/check-mcp.mjs` drives the server over stdio with the official client. Kiro itself then
  created, validated and exported a stack through the server. What failed: the server Kiro had started earlier still ran
  the old parser, so a fixed phrase failed there. Lesson, now in the tech steering: reconnect the server after interpreter changes.
- **Object selection.** Tested in a browser: all 12 parts of the shop and all 5 hotspots in the kitchen could be selected,
  but in Author mode the hotspots were invisible, so nobody could find them to select. Author mode now outlines every
  part and labels hotspots by name, as the 1987 button tool did.
- **Langfuse.** `api/_lib/trace.ts` sends OTLP traces (the old ingestion API is retired on 2026-11-16) for the AI
  function and every MCP tool call, with scores for validated, first try, attempts and button coverage. Prompt and
  answer text is sent only when allowed and only for judge/builder requests. Verified against a local receiver; no real
  Langfuse project is connected yet.
- **CI** now runs `npm run check` (typecheck plus the four headless checks).

## Nov 11 (later): Author mode, HyperTalk for games, MCP edge cases, a first-visit welcome

- **Blurry slate, fixed at the cause.** The slate sways forever (a CSS rotation) and had a drop-shadow filter, so the
  browser drew its text as a rotated bitmap. A screenshot looked sharp (it repaints), which is why this hid. Now the slate
  holds still while you write on it, and the shadow sits on the slate picture only. Checked: while focused, no rotating
  or filtered layer is above the text.
- **Author mode, rebuilt around "where is everything?".** Turning it on opens the card list and the script panel;
  selecting a part shows its script on the right; the bar is grouped Add / Card / Script of, with New, Duplicate and
  Delete card and the card, background and stack scripts one click away; a hint says what to do next; parts can no longer
  be dragged off the card. A bug found while testing: the selection stayed on a part of the previous card after New card.
- **HyperTalk for games and lists:** `delete`, `sort`, `there is a`, `push`/`pop card`, `repeat 3` without `times`,
  the `arrowKey` and `idle` messages, `the mouseLoc`/`clickLoc` and friends, `is within`. The checker now sends `idle`
  and every arrow to each card, so a broken game handler is caught before a person sees it. New sample: **Lantern Hunt**.
  Played to the end in a browser by a script that steers with the arrow keys; it found that the score could pass 5
  without the game ending (a respawn landing inside the light counted twice).
- **MCP, attacked on purpose:** `scripts/check-mcp-edges.mjs`, 42 cases. Reading every answer by hand showed two of the
  first tests passed for the wrong reason (an endless loop "stopped" on an unset variable; a growth test failed to parse
  `repeat 40`), which exposed the `repeat` gap above. What looked like a case-sensitivity bug was my own test file,
  double-encoded by a PowerShell edit; a scan found BOMs added to 15 other files by the same edits, all removed.
- **First visit:** Pip walks a newcomer round the desk with a spotlight on the real objects, then offers the tour.
- **Research:** last year's Best Resurrection winner (Faxi) and what it did right, in `docs/hackathon-strategy.md`.

## Nov 11 (evening): the welcome teaches the whole screen, and the stack screen fits small windows

- **Request:** the welcome's guide was cut off at the top, and it ended at the desk, leaving people in the stack screen
  without knowing the windows, panels or menus.
- **The welcome now walks into a real stack** (`src/app/Welcome.tsx`, shown from `App.tsx` so it survives the change of
  screen): the desk, then open Night Kitchen, click a button, next card, Reveal scripts, the dock, the window lights,
  the menus, Author mode, the author bar, Eject. Only the lit-up control can be clicked; hands-on steps move on when you
  have done the thing, or "Do it for me" presses the real control. It pauses for dialogs and disc loading, skips controls
  a screen does not have (Browse/Author live in the Menu sheet on a phone), and places itself where it covers least of
  what it points at, with room kept for Pip.
- **A layout bug found by testing at the owner's window size (1024 x 490):** a later CSS rule (`.lens { position:
  relative }` in fusion.css) pulled the script drawer back into the grid on every screen up to 1240 px wide. It took a
  second grid row and squeezed the card's row to 12 px, so the card slid under the menu bar. Fixed; the drawer now
  opens from the dock and Author mode too. On short screens the author bar is one scrolling row and the space round the
  card is tighter: the card went from clipped to 374 x 250 at that size.
- **Checked:** the whole walkthrough driven by real clicks at 1024x490, 1366x640, 1440x900 and 390x760: every hands-on
  step advanced by itself on the three desktop sizes, the guide and Pip stayed on screen at every step, no console errors.

## Nov 11 (night): look-only welcome steps, and /about

- **Bug:** while Pip only explained something, the lit-up object could still be clicked, so clicking a disc opened a
  stack in the middle of the walk. Now only steps that ask you to do something let a click through. Checked in a
  browser: a click on a lit disc during an explanation did nothing; during "Open your first stack" it opened it.
- **/about** (`src/app/About.tsx`): the whole project on one page, so nobody (the builder included) has to piece it
  together from the README, the docs and the code. The idea and who it is for, what you can do, HyperTalk, the AI
  pipeline with the measured numbers, the parts and how they connect, the MCP server, Kiro, the checks, privacy, and a
  dated status. Linked from the website's bar and footer, the sitemap and llms.txt. Checked at 1440 and 390 wide: no
  sideways overflow, no console errors, the contents list follows the reading. Found while checking: the active
  contents item was cream on cream; fixed.
- **Correction:** the first clean-up entry above says `FitThumb.tsx` was deleted. It was found then but only deleted now.

## Nov 11 (late): the submission pack

- **`docs/submission/`:** the Devpost story (`description.md`), the Kiro write-up answering each question in the rules
  with its evidence (`kiro-writeup.md`), private testing instructions (`testing-instructions.md`), and a README mapping
  every form field to its source, with a dated plan to Dec 4, a consistency checklist and a risk table. The old demo
  script (it assumed Gemini and an older layout) was rewritten around a teacher's quiz, the proof in the first 30 seconds,
  and Kiro using Stackyard through MCP. The blog and social outlines were corrected (both still said Gemini) and filled
  with moments that can be checked. The posts themselves stay yours to write.
- **Checked against commands, not memory:** 8 example stacks, 14 MCP tools, 42 edge cases, 91 reference entries, 11 of
  12 and 4 of 12 on the evaluation. One wrong claim caught on the way: a draft said the arcade game is "four handlers";
  it is seven. A scan of the new prose for the avoid-ai-writing patterns (word list, em dashes, "not X, it's Y") came back
  clean except for HyperTalk code comments.
- **Screenshots replaced.** The 38 old ones showed the previous interface and came from a deleted test using a fake AI.
  Nine new ones from the running app with the real AI (about 1.4 MB as WebP), including a real build: "8 cards, 8 of 8
  pictures. All 21 buttons were pressed on their own, then in order, twice, 1 of 1 checks passed."
- **A failure seen once, then fixed in the open.** One of the four real builds finished with "0 of 7 pictures" and no
  reason; the next one drew all 8. The cause was not captured, because the app swallowed the server's message. It now
  carries the first reason through to the slate ("`pictureProblem`"), so the next time says why.
- **Guard hook widened:** it now also blocks Langfuse keys and the server's signing secrets (tested: 3 blocked, 3 let through).

## 2026-11-12: no access codes, sharper pictures

- Removed the judge access code and every per-person limit (visitor caps, judge reserve, wrong-code lockout, the Access code window). Only the shared budgets remain: the daily call budget and the daily and lifetime picture dollars, counted in Upstash. Langfuse content capture is now one switch (off in production).
- Found by screenshot at 1920x1080 and at 2x: cards were drawn at a fractional size with the 512x342 dither smoothed, which smeared it. Pictures are now stored at 1024x684 (the illustrator already draws 1024 wide; the old path threw half of it away), and drawn with a repeat-then-shrink step that keeps dots crisp at any size. Older 512 pictures still load and now stay sharp too. Samples keep their 512 art, because their hotspots were placed by eye on those pictures.
- Checked: typecheck, npm run check, npm run build; one real FLUX picture dithered at 1024x684 (about 117 KB of text, instead of 29 KB).
