# Blog post: outline, material and fact-check list

This is not the post. It is the material for it, with the facts checked, so you can write the post in your own voice. The
Bonus Blog Prize (2,000 Kiro credits, 100 winners) goes to the highest-scoring submissions that link a public post. The
Official Rules win if anything here differs from them.

## What the rules ask for

- [ ] A public post about Kiro and your project, on a third-party platform. Kiroween 2025's blog winners all used dev.to
      (the Devpost manager said so in the 2025 forum), so use dev.to unless you have a reason not to.
- [ ] Published between Oct 30, 2026 (9:00 AM PT) and Dec 4, 2026 (2:00 PM PT), with the date visible on the page.
- [ ] It says plainly that it was written for the Kiroween 2026 hackathon.
- [ ] The Devpost form links to it.
- [ ] English. No Apple logo, name used as a product name, or Apple screenshots; "inspired by HyperCard" is fine.
- [ ] Your own screenshots only. Check every image for the judges' access code, API keys, and the address bar.
- [ ] Don't claim anything `docs/kiro-writeup-notes.md` marks NOT USED or NOT PROVEN.

## A shape that works

A post people finish has one story and a few specific moments, not a feature tour. The material below is chosen because
it is specific and checkable. Pick two or three moments, not all of them.

**Title ideas** (yours to change): "I asked an AI to write HyperCard scripts, and made it prove they run" / "What Kiro
changed when the thing I was building was a language".

**Opening.** One scene. For example: you describe a times-table game to an AI, and a minute later it runs, and you can
read every line of it. Then one sentence on why that is rare: most AI builders hand over code only a developer can fix.

**The idea in three sentences** (in your words): HyperCard let teachers and shop owners build their own software because
the language read like English; the AI has to write that language; and the app runs everything the AI writes before you
see it.

## Moments you can use, with where to check each

### 1. The specs surfaced the AI's terms before any code
Writing requirements first brought up the AI vendors' terms: both require users to be 18 or older. That turned into a
product rule: the AI is for adult authors, and nothing built for players contains AI. Exported files and play links have
none. Check: `docs/build-log.md` (first entry), `.kiro/steering/product.md`.

### 2. The AI failed on a rule, then I measured instead of guessing
You wrote a script that sends 12 fixed requests through the real function. The first request, a times-table quiz, failed
all three attempts. Three causes, each found by reading the output:
- the writer model ran at a reasoning setting chosen for speed; on the same four requests the low setting passed 1 of 4
  and the next one up passed 4 of 4;
- the model wrote 27-line handlers and repeated the mistake after being told "the limit is 25". Telling it how to fix
  it in HyperTalk's terms (move the shared steps into the stack script) worked, telling it what was wrong did not;
- a variable called `target` is a HyperTalk word, and the error gave the model nothing to act on.
Result: 11 of 12 requests build a working stack, 4 of 12 on the first attempt. Check: `docs/eval/ai-eval-2026-11-11.md`,
`scripts/eval-ai.ts`. Say the numbers from the day you publish: re-run `npm run eval:ai`.

### 3. The language's own best-known sentence didn't parse
`put the first word of the third line of field "hello" into field "goodbye"` is the line every HyperTalk introduction
quotes (the 2004 paper in your downloads uses it). It failed until `the` before an ordinal was handled. Check:
`scripts/check-language.ts` lists it.

### 4. Kiro tested its own work through MCP
Stackyard is an MCP server, and Kiro used it to create, check and export a stack. In the same session, Playwright MCP
walked the app in a real browser and found things reading code would not: invisible hotspots couldn't be found in
Author mode; a layout bug squeezed the card to 12 pixels at a 1024 by 490 window; and an arcade game's score could pass
five without ending. Check: `docs/build-log.md` (Nov 11 entries), `scripts/check-mcp.mjs`.

### 5. The agent is a careless user
A 42-case suite throws path-escaping names, endless loops, runaway text and 12 simultaneous writes at the MCP server.
Reading every answer by hand showed two tests passing for the wrong reason. Check: `scripts/check-mcp-edges.mjs`.

### 6. A property test found a one-character bug
Fed random stack names, a property test sometimes crashed its worker. The cause was U+10FFFF, which aborts Node 24 on
Windows when used in a file name. Before the fix 3 runs in 25 crashed, after it 0 in 30. The tests were removed later
when the project moved to headless checks; say so. Check: `docs/build-log.md` (final integration, Nov 7), `mcp/names.ts`.

### 7. A hook found a bug about drive letters
An end-of-turn hook that ran the tests failed in every parallel track, while the same tests passed by hand. Its own log
showed `c:\` against `C:\`. Check: `docs/build-log.md` (Nov 7), commit `0fa9bea`.

## What went wrong (include at least one; it makes the post read as yours)

- The first welcome walkthrough got cut off at the top on a short laptop screen. Walking it at your own window size also
  showed that an earlier CSS rule had been squeezing the stack screen on every window under 1240 pixels wide.
- Two of the first MCP edge tests passed for the wrong reason (an endless loop "stopped" because of an unset variable, not
  the time limit). Reading the output, not the green ticks, caught it.
- [[Anything else only you know: a day you were stuck, a decision you reversed.]]

## What to say about Kiro (only what you did)

Specs for the parts with rules, steering for the constraints, hooks that guard the repository, a skill for agents, MCP
servers for testing, and chat for the parts that needed taste. `docs/submission/kiro-writeup.md` has each with its
evidence. [[Which of these changed how you work, and how? One honest paragraph beats a list.]]

## Facts to verify on the day

| Claim | Source to re-check |
| --- | --- |
| Bill Atkinson, March 17, 1951 to June 5, 2025 | Wikipedia; Wired or Ars Technica obituary |
| HyperCard released 1987; HyperTalk is its language | Kyle Wheeler's 2004 paper "HyperTalk: The Language for the Rest of Us" (cite it) |
| Test counts and pass rates | Run `npm run check` and `npm run eval:ai` that day |
| Prize rules | [kiroween.devpost.com](https://kiroween.devpost.com/) and the Rules tab |

## Before you publish

- [ ] Read it aloud; cut any sentence you wouldn't say.
- [ ] Remove "delve", "leverage", "robust", "seamless" and similar, and any "it's not X, it's Y" pair used for effect.
- [ ] Every number matches a command you ran this week.
- [ ] The first paragraph says it was written for Kiroween 2026.
- [ ] Link the live app and the repository near the top.
