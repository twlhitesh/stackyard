# Kiroween 2026: how it is judged, what won last year, and how Stackyard wins

Researched 2026-11-11 from the live Devpost pages (overview, resources, FAQ, updates) and the Kiroween 2025 gallery.
Where the Official Rules and this file differ, the rules win.

## Facts that change what we do

| Fact | Source | What it means for us |
| --- | --- | --- |
| 11,787 participants this year (4,958 in 2025) | [kiroween.devpost.com](https://kiroween.devpost.com/), [2025 page](https://kiroween-2025.devpost.com/) | About 2.4 times the competition. Being good is not enough; being *memorable in 3 minutes* is |
| Judges may skip testing; in 2025 entrants saw no judge logins at all | [2025 forum thread](https://kiroween-2025.devpost.com/forum_topics/42949-request-for-clarification-on-kiroween-hackathon-evaluation-criteria) | The video and the description carry the score. The live app must still work, but polish where judges look first |
| Judges need not watch past 3 minutes | FAQ | Every second of the video earns its place |
| 2025 blog winners all had dev.to links | Same forum thread (Devpost manager) | Publish the blog on dev.to |
| Credits need an ID check (selfie + government ID via Didit); the Devpost profile name must match the ID exactly | [Resources](https://kiroween.devpost.com/resources) | Fix the profile name before requesting; request by Dec 1, 12:00 PM PT |
| Residents of 16 countries/territories are excluded (including the UAE, Italy, Australia, Brazil, the Philippines) | Overview | **Confirm your country of residence is not on the list.** The Azure region (UAE North) does not matter; where you live does. Git commits are stamped +05:30 (India), which is not excluded |
| Build session with the Kiro team: Nov 11, 10:00 AM PT; office hours every other Monday on Discord | Updates, Resources | Free chances to ask about judging and show the MCP server |
| Edits after the deadline are not allowed | FAQ | Submit a complete draft by Dec 2 |

## What won Best Resurrection in 2025, and why

**Faxi** ([devpost.com/software/faxi-16iecy](https://devpost.com/software/faxi-16iecy)) won Best Resurrection and the Influencer Judges' Choice.

- **One precise audience with a real problem:** seniors in Japan who never went online but trust their fax machine.
- **The page opens with a "Summary (for Judges)" paragraph:** what it is, what was built, how Kiro drove it.
- **It is tryable in seconds without an account:** "send a fax to this number and it will fax you back".
- **An end-to-end pipeline shown working,** with MCP agents doing the real actions.

The other winners repeat the pattern: BlueKai (BlueSky on $20 flip phones, "the next billion users"), Seance (Best Costume
Contest: a book you page through, with sound and atmosphere).

**The lesson:** the winning Resurrection entry did not resurrect the technology for nostalgia. It resurrected it *for a
specific group of people today*, and proved it worked end to end.

## Stackyard's one-line USP

> **The only AI app builder whose apps a 10-year-old can read, because every line the AI writes must run in our own
> HyperTalk interpreter, button by button, before you ever see it.**

Why it is defensible: v0, Lovable and Bolt produce React only a developer can fix; Decker and HyperCard Simulator
revive the tool but have no AI; Kado and Taskade Genesis have AI but no readable language. Stackyard is the only one
where the AI's output is *both* checked by execution *and* readable by the person who asked for it. And because it is
an MCP server too, any AI agent (Kiro included) gets the same readable, checkable target.

## The story to tell (Faxi's pattern, applied)

**Audience:** a teacher (and the parent at home). Concrete, sympathetic, and the original HyperCard audience.

**The 20-second proof the rules ask for:** "A 3rd-grade teacher types *a times-table quiz that keeps score*. Forty seconds
later it runs. She opens the Check button, reads its script, changes `12` to `15`, and it still works. She exports one
file and puts it on the class laptop: no account, no internet, no AI."

**The "send a fax" moment:** a judge-proof link that opens a working stack in one click with nothing to set up (a play
link, or `/stackyard?open=tour`), at the top of the description.

## Scorecard: where we stand on each criterion, and the next move

| Criterion (10 points each) | Today | Next move that scores |
| --- | --- | --- |
| Potential impact | Audience named in steering, not yet in the product's first minute | Lead the site and the video with the teacher story; one sample made *for a classroom* (spelling or times tables) |
| Technological implementation | Own interpreter and checker, measured AI loop (11 of 12), MCP server with an end-to-end and an adversarial suite, Langfuse tracing, specs, steering, hooks, a skill | Connect Langfuse and show one real trace; record Kiro building a stack through MCP; raise the first-try rate |
| Design | Strong look; Author mode just reworked; first-visit welcome added | Walk the demo path on a phone and a laptop; fix what is rough |
| Innovation | Unique combination (above) | Say it in the first sentence of the description and the video |
| Presentation | No video yet; demo script out of date | Rewrite the demo script around the teacher story; record by Nov 30 |

## Bonus prizes worth the effort

| Prize | Cost | Do it? |
| --- | --- | --- |
| Best Student Project: Resurrection ($1,500 + Kiro Pro Max) | Student details in the form | Yes: highest odds of any cash prize, scored on the same criteria |
| Best Demo ($1,000) | Top 10% overall plus best Presentation | Yes: it is the same video we need anyway |
| Bonus Blog (2,000 credits, 100 winners) | One dev.to post | Yes: cheap, and 2025 winners used dev.to |
| Social Blitz (Kiro Pro+, 5 winners) | One post starting with #KiroweenHackathon26, in your own words, with a good clip | Yes |
| Best Kiro Crew App ($1,000) | A separate public repo built with Kiro Crew | Only if there is time after the video. A small Crew app that drives the Stackyard MCP server ("a crew that builds a class's week of quiz stacks") would fit |
| Best Startup Project ($10,000) | Founder, LinkedIn, startup website; eligibility at the sponsor's discretion | Ask Devpost in writing first |

## Plan to the deadline (Dec 4, 2:00 PM PT)

1. **This week:** deploy; connect Langfuse; pick and build the classroom sample; rewrite the demo script.
2. **Next week:** HyperTalk gaps that games need (done: `arrowKey`, `idle`, `set the loc`; next: a moving-character sample); first-try rate.
3. **Week of Nov 23:** record the video (twice); write the description with a judges' summary first; draft the blog and social post.
4. **By Dec 1:** credits requested; **Dec 2:** submission complete as a draft; **Dec 3:** final checks; submit.

## Risks

- **The AI is slow or fails live:** 11 of 12 pass, but only 4 of 12 on the first attempt (mean 59 s). The video should show
  a real build, cut honestly, and the description should state the measured rate.
- **Judges never open the app:** the description and video must stand alone.
- **Credit for the picture model runs out during judging:** set `AI_ART_DAILY_USD` and `AI_ART_TOTAL_USD` so pictures
  last until Jan 29, 2027; stacks work without pictures.
- **Eligibility:** country of residence (above) and student proof, ready before Feb 3, 2027.
