# Social Blitz post: outline and fact-check list

This is an outline and a checklist. It is not the post. The Kiro team judges "original thoughts versus AI writing", insights, and the quality of images or video, so the words have to be yours. The prize is 3 months of Kiro Pro+ (5 winners). Rules summary is in `.kiro/steering/kiroween-2026.md`; the Official Rules win if anything differs.

## Requirements from the rules

- [ ] The post **begins with `#KiroweenHackathon26`** (first characters of the post, not further down).
- [ ] It shares **a favorite thing about Kiro** and **how it changed your approach** to building.
- [ ] The social **profile matches your submission details** (same name or handle as on Devpost and GitHub; check before posting).
- [ ] It has an image or a short video of good quality. Use your own capture, not another company's logo or music.
- [ ] It is public, and the link goes into the Devpost submission.
- [ ] Posted before the submission closes (Dec 4, 2026, 2:00 PM PT). The rules paraphrase does not say the post must fall in that window, but the blog prize does, so treat it as required.
- [ ] No Apple logo or screenshots, no secrets or judge code visible in the image.

## Outline (answer these yourself, short)

1. **The favourite thing.** One feature of Kiro you liked best. Pick the one you can describe from experience, not the longest list. Candidates in this repo: specs (requirements before code), steering files, hooks, subagents in parallel, the MCP integration. Only pick one you used. `docs/kiro-writeup-notes.md` says which are evidenced.
2. **How it changed how you build.** What did you do differently from before? One concrete moment: for example the requirements pass that surfaced the Gemini age and region terms before any code (`docs/build-log.md`, first entry).
3. **One honest detail.** Something that did not work or surprised you (the hook that crashed the test runner and still has no known cause, a task that needed redoing). This is what makes a post read as yours.
4. **What you built, in one line**, and a link. Stackyard: describe an app, the AI writes readable HyperTalk, you change one word and it still runs.
5. **The image or clip.** Candidate: the 20-second hook from `docs/demo-script.md` beat 1, or one screenshot from `docs/screenshots/` (for example `22-script-editor.png`). Only use the AI clip if the real Gemini path has run.

## Fact-check table

| Claim you might make | How to verify | Checked |
| --- | --- | --- |
| The hashtag is exactly `#KiroweenHackathon26` | Compare with the Official Rules and https://kiroween.devpost.com/ | [ ] |
| I built X in Y days | `git log --format="%h %ad %s" --date=iso` shows when commits were made (current history is one day, 2026-11-07, 5 commits); do not claim a duration the history does not show | [ ] |
| Kiro specs / steering / hooks did Z | The file in `.kiro/` that holds it; see `docs/kiro-writeup-notes.md` for what ran | [ ] |
| Subagents or "Crew" built parts in parallel | Only claim what you saw. `docs/build-log.md` latest entry lists the parallel tracks. No Crew app repo exists | [ ] |
| Tests pass | `npx vitest --run` (24 files, 354 passed, 1 skipped on 2026-11-07) | [ ] |
| The AI writes the stack | **Not proven with Gemini.** Only the fake provider has run; claim it only after a real run | [ ] |
| The MCP server works with Kiro | **Not proven.** Test-level only; see `docs/kiro-writeup-notes.md` section 6 | [ ] |
| Exported stacks run offline | `e2e/demo-path.spec.ts`; try by hand with Wi-Fi off | [ ] |
| Inspired by HyperCard / Bill Atkinson | Source links (Wikipedia, Wired, Ars Technica); describing history is fine, do not use Apple names as product names | [ ] |

## Before you post

- [ ] First characters are `#KiroweenHackathon26`.
- [ ] You wrote every sentence yourself. If you asked an AI for help, rewrite until it says only what you think.
- [ ] Image checked for secrets, other companies' logos and audio.
- [ ] Profile name and picture match Devpost.
- [ ] Copy the post URL into the Devpost form.
