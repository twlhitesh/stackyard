# Blog post: outline and fact-check list

This is an outline and a list of facts to check. It is not the post. You write the post in your own voice, from what you lived. The rules for the Bonus Blog Prize (2,000 Kiro credits for the 100 highest-scoring entries) are in `.kiro/steering/kiroween-2026.md`; the Official Rules win if anything differs.

## Requirements from the rules

- [ ] It is a public post about **Kiro and the build**.
- [ ] It is on a **third-party platform** (for example dev.to, Medium or Hashnode). A blog on your own domain or in the repo is not third-party.
- [ ] It is **published during the submission period**: Oct 30, 2026, 9:00 AM PT to Dec 4, 2026, 2:00 PM PT. Keep the publish date visible on the page. Check the platform shows the date in a way a reviewer can read.
- [ ] It says in plain words that it was **written for Kiroween 2026**.
- [ ] The Devpost submission **links to it**.
- [ ] English only.
- [ ] No Apple trademarks used as names, no Apple logo, no Apple screenshots. Describing history ("inspired by HyperCard") is fine.
- [ ] No third-party logos or copyrighted images. Use your own screenshots (`docs/screenshots/`) and your own diagrams.
- [ ] No secrets, judge code or API keys in text or screenshots. Check images for the address bar, the judge code dialog (`docs/screenshots/35-ai-access-code.png`) and environment variables.
- [ ] Publish after you have read `docs/kiro-writeup-notes.md`, and do not claim anything it marks **NOT USED** or **NOT PROVEN**.

## Outline (questions for you to answer, in your own words)

1. **The hook.** What is the one-sentence version, and what is the first thing a reader should see? (Candidate evidence: the AI writes a button script, you change one word, it still runs. Use only if the real Gemini path works by then; see `README.md`, Status.)
2. **Why this dead technology.** What did HyperCard let non-programmers do, and why does it matter now? Who is the reader you have in mind: a teacher, a parent, a shop owner? Say who Bill Atkinson was, with a source link. Decide how personal you want this section to be.
3. **What you built.** Cards, buttons, HyperTalk, your own interpreter, the AI that must write readable scripts, one-file export. Keep it to what `README.md` lists as working.
4. **How Kiro changed your approach** (the core of the post). Candidate material, each with the file that backs it:
   - Writing requirements before code and what that exposed (the Gemini age and region terms). `docs/build-log.md`, first entry; `.kiro/specs/stackyard-core/requirements.md`, decisions D1 and D2.
   - Steering files as shared memory. `.kiro/steering/`.
   - Hooks: what helped, what never fired, the unexplained runner crash. `docs/build-log.md`, `docs/kiro-writeup-notes.md` section 3.
   - Property-based tests: what they cover and, honestly, what they did or did not catch. `docs/kiro-writeup-notes.md` section 7.
   - The MCP server and the skill, only if you have seen Kiro use it. `docs/kiro-writeup-notes.md` section 6.
   - Parallel subagents: what went well and what collided (several tracks used the same checkout; see `docs/build-log.md`, latest entry).
5. **What went wrong.** At least one real failure with its cause or "cause not found". Candidates: the `beep else` parse bug (`docs/build-log.md`), the hook crash, the permission refusal on `.kiro/settings/`.
6. **Design choices that serve the audience.** Plain-English errors, 1-bit look, no AI inside exported files, offline export, adults-only AI because of the Gemini terms. Say why each exists.
7. **What is not done.** Be specific (real device testing, real-model tuning). Judges and readers trust a post that says so.
8. **Links and how to try it.** Repo, live app (after deployment), video, license. Do not put the judge code in the post.
9. **The sentence that says it was written for Kiroween 2026.** Put it near the top and not only at the end.

## Fact-check table

Fill the last column the day you publish. "Command" means a command you can run from the repo root in PowerShell.

| Claim you might make | How to verify | Checked |
| --- | --- | --- |
| Bill Atkinson created HyperCard and died on June 5, 2025, aged 74 | Wikipedia "Bill Atkinson"; obituaries in Wired and Ars Technica (links in the post) | [ ] |
| HyperCard ran from 1987 to 2004 | `.kiro/steering/product.md` says so; confirm against a primary source before quoting | [ ] |
| The project was built during the submission period | `git log --format="%h %ad %s" --date=iso` (current history: 5 commits on 2026-11-07) | [ ] |
| The interpreter never turns scripts into JavaScript | `.kiro/steering/tech.md`; `tests/mcp-docs.test.ts` covers `mcp/` only; read `src/interpreter/` for `eval` and `new Function` with `Select-String -Path src/interpreter/*.ts -Pattern 'eval\(|new Function'` | [ ] |
| N tests pass | `npx vitest --run` (last result on 2026-11-07: 24 files, 354 passed, 1 skipped) and `npm run test:e2e` (15 passed in the run on 2026-11-07, excluding the screenshots spec) | [ ] |
| Number of requirements | `.kiro/specs/stackyard-core/requirements.md`: 34 requirements, 210 criteria; MCP spec: 19 and 140 | [ ] |
| The MCP server has 14 tools | `tests/mcp-stdio.test.ts` asserts `toHaveLength(14)`; `npx vitest --run tests/mcp-stdio.test.ts` | [ ] |
| Kiro used the MCP server | **Not proven.** Only claim after you have watched it (`docs/demo-script.md` beat 6) | [ ] |
| The AI wrote the stack with Gemini | **Not proven.** Only the fake provider has run. Claim only after a real run; say which model answered | [ ] |
| Exported file runs offline with no network | `e2e/demo-path.spec.ts` (`npx playwright test e2e/demo-path.spec.ts`); try it by hand with Wi-Fi off | [ ] |
| No accessibility problems | `e2e/a11y.spec.ts` found no *serious* axe issues on the main screens. Do not say "fully accessible" | [ ] |
| Works on phones | **Not proven on real devices.** Emulated iPhone and Pixel profiles pass `e2e/mobile.spec.ts`; the iPhone profile used Chromium | [ ] |
| Which Kiro surfaces you used | `docs/kiro-writeup-notes.md` section 1: IDE evidenced; CLI, Web, Crew not evidenced | [ ] |
| Hooks "caught" something | Only `verify-on-stop` has run; it reported a runner crash that depends on the drive-letter case of the working directory (`c:\` fails, `C:\` passes; see `docs/build-log.md`), not a code bug (`verify.mjs` now uppercases the drive letter; the fix has not been seen firing in the hook itself). `reference-drift`, `guard-secrets` and `build-log` have no recorded run | [ ] |
| A property test found a bug | **One, narrow case, and say it plainly.** The MCP path-safety property (`tests/mcp-properties.test.ts`, random file names) sometimes killed its test worker; the cause was the character U+10FFFF in a file name, which aborts Node 24.15.0 on Windows. Fixed in `mcp/names.ts` with a unit test (`tests/mcp-store.test.ts`). The property did not report a failed assertion; it crashed, and the input was found by logging. See the last entry of `docs/build-log.md`. No other property test has a recorded finding | [ ] |
| License is MIT | `LICENSE` first line; the GitHub About box after you push (user action) | [ ] |
| Gemini terms: adults only, paid services in EEA/CH/UK | `.kiro/steering/product.md` cites https://ai.google.dev/gemini-api/terms (effective Mar 23, 2026). Re-read the page before quoting | [ ] |
| Free-tier limits | `.kiro/steering/product.md` says about 20 requests a day on 3.8 Flash and 500 on 3.5 Flash-Lite as of Oct 2026. Check AI Studio for the real numbers | [ ] |
| Other tools (Decker, HyperCard Simulator, Kado, Taskade Genesis) | `.kiro/steering/product.md` lists them. Check each page the day you publish before saying anything about them | [ ] |
| Fonts and art are original or open licence | `README.md` Disclosures; `src/samples/bitmap.ts`; `@fontsource` licences (SIL OFL 1.1) | [ ] |

## Before you publish

- [ ] Read it aloud. If a sentence sounds like a product page, rewrite it in how you would say it to a friend.
- [ ] Every number in the post appears in the table above and was re-run that day.
- [ ] Open the published URL in a private window. Check it is public and shows the date.
- [ ] Paste the URL into the Devpost submission form.
