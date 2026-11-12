# Submission pack

Everything the Devpost form asks for, where it comes from, and what is still open. Deadline: **Friday Dec 4, 2026,
2:00 PM Pacific** (that is Saturday Dec 5, 2026, 3:30 AM in India). No edits after it. The Official Rules win over anything
here: <https://kiroween.devpost.com/rules>.

Last updated Nov 11, 2026.

## The form, field by field

| Devpost field | Fill it from | State |
| --- | --- | --- |
| Project name, tagline | `description.md` (top) | Ready |
| Category | **Resurrection** | Decided |
| Project story (inspiration, what it does, how, challenges, accomplishments, learned, next) | `description.md` | Ready, except "Inspiration", which only you can write |
| Built with | `description.md` (last line) | Ready |
| Public GitHub repo URL | create the repo (`../DEPLOY.md`, step 1) | **Open** |
| Open source licence visible in About | MIT, `LICENSE` is in the repo | Check after the first push |
| `/.kiro` at the repo root, not ignored | present; `git check-ignore -v .kiro` prints nothing | Ready |
| Working app URL | deploy (`../DEPLOY.md`) | **Open** |
| Testing instructions (private) | `testing-instructions.md` | Ready after the URL and code exist |
| Demo video (YouTube, public, under 3:00) | `../demo-script.md` | **Open** |
| How Kiro was used | `kiro-writeup.md` | Ready, except the bracketed lines only you can answer |
| Screenshots / images | `../screenshots/` (upload order in its README) | Ready |
| Bonus: Best Student Project: Resurrection | LinkedIn, student email, year and degree, school; be ready to show proof of enrolment | **Open**, needs your details |
| Bonus: Bonus Blog Prize | a dev.to post, written for Kiroween 2026, link in the form | **Open**, `../blog-outline.md` |
| Bonus: Social Blitz | a post that starts with `#KiroweenHackathon26`, link in the form | **Open**, `../social-blitz-outline.md` |
| Bonus: Best Demo | automatic | nothing to do |
| Bonus: Best Kiro Crew App | needs a separate public repo built with Kiro Crew | Not planned |
| Bonus: Best Startup | founder, LinkedIn, startup website; sponsor decides eligibility | Ask Devpost in writing first, or skip |

A project can win one Overall or one Category prize, plus any number of bonus prizes.

## Do these first (they have waiting times)

1. **Confirm you are eligible.** Residents of 16 countries and territories are excluded, including the United Arab
   Emirates, Italy, Australia, Brazil and the Philippines (list on the contest page). Your Azure resources are in the UAE;
   that does not matter, where you live does. Confirm yours is not on the list.
2. **Fix your Devpost profile name so it matches your government ID exactly.** The Kiro credits check (selfie plus ID,
   run by Didit) fails most often on a name mismatch.
3. **Request the Kiro credits** (4,000, one time) on the Resources tab. Deadline Dec 1, 12:00 PM PT, review takes up to 48
   business hours, redeem by Dec 4, they expire Dec 31. Do it this week.
4. **Create the GitHub repo and push** (`../DEPLOY.md` step 1). Commit first: most of the work is uncommitted.
5. **Deploy** (`../DEPLOY.md` steps 2 to 8) and run the testing instructions yourself, signed out, in a private window.

## Plan

| By | What |
| --- | --- |
| Nov 13 | Repo public, MIT shown in About, CI green; eligibility and name checked; credits requested |
| Nov 15 | Deployed; judge code made; uptime check green; Langfuse keys set and one traced build seen |
| Nov 18 | Re-run `npm run check` and `npm run eval:ai`; update every number in `description.md`, the README and `/about` |
| Nov 22 | Demo script rehearsed; every "Needs you" line in it closed |
| Nov 25 | Video recorded and cut; uploaded Public; opened signed out |
| Nov 28 | Blog published on dev.to; social post published; both links saved |
| Dec 1 | Credits request deadline (12:00 PM PT) is behind you; testing instructions tested by someone else if possible |
| Dec 2 | The whole Devpost form filled in as a draft (drafts can be saved any time) |
| Dec 3 | Final read of every field against the live app and the video; fix mismatches |
| Dec 4 | Submit before noon Pacific. Not at 1:59 PM |

## What a judge sees, in order, and what we control

1. The Devpost tile: name, tagline, first image. The first image is `08-ai-built-disc`, the proof line.
2. The video: the first 30 seconds. `../demo-script.md`.
3. The story's first paragraph, "Summary for judges". `description.md`.
4. The repository: README, `/.kiro`, the build log, the checks. The README maps each criterion to its evidence.
5. The app, only if they choose to open it: `testing-instructions.md`.

## Consistency checks before you submit

Everything below must say the same thing. Search for each number in the repo and the form.

- [ ] **AI pass rate:** `npm run eval:ai` result vs `description.md`, `README.md`, `src/app/About.tsx`, the video.
- [ ] **Tools in the MCP server (14)** and **edge cases (42):** `scripts/check-mcp.mjs`, `scripts/check-mcp-edges.mjs`.
- [ ] **Reference entries (91)**, **example stacks (8)**: `npm run check:language`, `src/samples/catalog.ts`.
- [ ] **Models:** gpt-5-mini writer, Groq gpt-oss-120b backup, FLUX.2 illustrator, gpt-4.1-mini eye: `.env.example`, `.kiro/steering/product.md`.
- [ ] **Not claimed unless true on the day:** a live URL, Langfuse running in production, Kiro CLI/Web/Crew use, a custom agent, phones tested, a screen reader tested.
- [ ] **No secrets** in any file, image or video frame: `git ls-files | Select-String "\.env"` shows only `.env.example`.
- [ ] **No Apple names or assets** anywhere. "Inspired by HyperCard" is fine.
- [ ] **English only.** Video under 3:00 and Public.
- [ ] `npm run check` and `npm run build` both exit 0 on the commit you submit.

## Risks, and what to do about each

| Risk | What to do |
| --- | --- |
| The live AI is slow or fails during judging | The video shows a real build; the description states the measured rate honestly (11 of 12 pass, 4 of 12 on the first attempt) and says a build takes about a minute. Set `AI_ENABLED` and the budgets so judges are never turned away (`../DEPLOY.md`, step 4) |
| Pictures fail on a build | Seen once in testing (0 of 7), then 8 of 8. The stack works without them. The slate now says why when pictures don't arrive; if you see it, check the Azure image deployment's rate limit |
| The picture credit runs out before Jan 29 | `AI_ART_DAILY_USD` and `AI_ART_TOTAL_USD` fence it; check the Azure budget emails (25, 50, 75 dollars) |
| Judges never open the app | The description and video stand alone; screenshots show the proof line |
| Eligibility or student proof problem | Check the country list now; have the enrolment proof ready before Feb 3, 2027, when winners are verified |
| A late change breaks the demo path | Freeze features on Nov 28. After that: only fixes, and re-run `npm run check` and the demo beats after each one |
