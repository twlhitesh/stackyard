# Demo video script (under 3:00)

Target 2:50, with ten seconds of room. Public on YouTube, recorded on the Windows PC the app was built on, in a desktop
browser, one continuous take per beat so nothing looks staged. No music unless you made it or hold the licence. No
third-party logos or product names on screen. Rewritten Nov 11, 2026 for the current product. Nothing here has been
recorded yet.

## What the video has to do

Judges often watch several videos in a row and may never open the app, so this video and the Devpost text carry the
score. Kiroween 2025's Best Resurrection winner (Faxi) showed the pattern: one specific person with a real problem, the
whole pipeline working end to end, something a judge could try in seconds. So the order is:

1. The person and the problem, in one sentence.
2. Proof in the first 25 seconds: the AI builds an app, you read its script, you change one word, it still runs.
3. The language is real: an arcade game in a few readable lines.
4. Kiro: the specs, and Kiro using Stackyard through MCP.
5. The app leaves with you: one offline file.

The line the whole video earns: **"software you can read, because the AI had to write it in a language you can read, and
its work was run before you saw it."**

## Rules for what appears on screen

- Show only what works. Each beat has a **Rehearse** line: do it once the day you record and write down what you saw.
  A beat marked **Needs you** cannot be filmed honestly until you do the step named.
- A real AI build takes about a minute. Cut the wait, and put the words "waiting time cut" on screen. Don't speed up the
  build view; judges will notice.
- If a real build needs a second attempt, that is fine and honest: the checker catching a mistake is the product working.
  Say so in the Devpost text.
- Don't read a remembered result. Read the sentence that is on screen.

## Beats

Narration is written for about 2.3 words per second. Read it aloud once with a stopwatch; cut words, not speed.

### 1. The person, and the AI builds her app (0:00 to 0:28)

| | |
| --- | --- |
| On screen | 0:00 to 0:04: the desk, the slate in the middle. 0:04 to 0:10: type "A times-table quiz for a 3rd grader that keeps score and says well done at the end", tick 18+, press Enter. The burner works; the slate shows the steps. 0:10 to 0:13: cut the wait, caption "waiting time cut". 0:13 to 0:20: the disc goes into the drive and the first card appears. Read the line saying what was checked (cards opened, buttons pressed). 0:20 to 0:28: click through two questions; the score field changes. |
| Narration | "A third-grade teacher wants a times-table game that keeps score. She describes it. An AI builds it, but Stackyard doesn't trust it: it opens every card and presses every button first, and only then hands it over." |
| Rehearse | Run the same request twice with the access code; note the attempts. Use the take where it passes cleanly; keep one where it retried, in case you want to show the checker working. Check the request is the one in `scripts/eval-ai.ts` (it passed 4 of 4 in the measured runs). |
| Needs you | Live app with the AI keys set and the access code (`docs/DEPLOY.md`). |

### 2. Read it. Change one word. It still runs. (0:28 to 0:50)

| | |
| --- | --- |
| On screen | Turn on Reveal scripts. Click the Check button on a question card: its script opens instead of running. Show the short script and the shared handler in the stack script (one `checkAnswer`, called by every button). Press Edit script, change the "well done" text (or the points added per answer), watch "Applied", turn Reveal off, click Check: the new behaviour. |
| Narration | "This is what the AI wrote, in HyperTalk, a language from 1987 that reads like English. Every button is a few lines. I change one word, and the app changes with it. That's the difference from code she could never read." |
| Rehearse | Pick the word beforehand. Make sure the change is visible within one click. |

### 3. Why this exists (0:50 to 1:02)

| | |
| --- | --- |
| On screen | Help > About Stackyard, or the footer of the website: the line about Bill Atkinson. Hold two seconds. No logos, no old software footage. |
| Narration | "This is HyperCard, brought back. Its creator, Bill Atkinson, died last year. He showed that people who aren't programmers will build their own software if the language is one they can read. Stackyard is a thank-you, with an AI that has to write in that language." |
| Fact check | Atkinson: March 17, 1951 to June 5, 2025 (Wikipedia; Wired and Ars Technica obituaries). Re-read one source the day you record. Say "inspired by", never anything that suggests Apple's involvement. |

### 4. It's a real language: an arcade game in a few lines (1:02 to 1:22)

| | |
| --- | --- |
| On screen | Open Lantern Hunt. Press Start, steer Pip with the arrow keys, catch two ghosts (cut to the end: the "caught all five" dialog). Reveal scripts, click the Start button, then show the `arrowKey` and `idle` handlers in the card script. |
| Narration | "It's a real language. This arcade game is steered with the arrow keys, and the ghost moves on its own. The whole game is a few short handlers you can read, in a language the AI is allowed to use too." |
| Rehearse | Play it once end to end; it takes about fifteen seconds. Hold the arrow keys properly so Pip's legs move. |

### 5. Make it yours (1:22 to 1:34)

| | |
| --- | --- |
| On screen | Switch to Author. Every object is outlined, labelled; click the invisible hotspot over the kitchen picture, its script appears on the right. Add a button, name it. 10 seconds, no more. |
| Narration | "In Author mode every object is outlined, even the invisible ones over a picture. Click one, read it, change it, add your own." |
| Optional | Two seconds of Pip's walkthrough on a fresh browser profile ("Show me around" on the desk), if there is room. It's the first thing a new person sees. |

### 6. Kiro builds with it through MCP (1:34 to 2:08)

| | |
| --- | --- |
| On screen | Kiro IDE. 1:34 to 1:42: the `.kiro` folder open: two specs, steering, hooks, the skill. 1:42 to 2:02: in Kiro chat, ask "Use stackyard to make a three-question quiz about our class pet, check it, press the Check button, and export it". Show the tool calls scrolling by: `create_stack`, `validate_stack`, `press_button`, `export_stack`. Show the validate reply that says what was pressed. 2:02 to 2:08: in a terminal, `npm run check:mcp-edges` finishing with "held up to every edge case". |
| Narration | "Stackyard is also an MCP server. Kiro builds a stack the same way a person does, with the same checker in the way, and refuses anything that doesn't run. Forty-two hostile cases, from endless loops to path tricks, and the server stays up. This is how I built it: two specs, steering, hooks, and an agent that tests its own work." |
| Rehearse | Reconnect the Stackyard MCP server in Kiro first, so it runs the current code. Run the request twice. Keep the best take, but don't edit out a refusal if one happens: it's the product working. |
| Needs you | Kiro connected to the server (`.kiro/settings/mcp.json` is already there). A recording of Kiro's chat window. |

### 7. The proof, in two seconds of numbers (2:08 to 2:18)

| | |
| --- | --- |
| On screen | Terminal output of `npm run eval:ai` (or the table in `docs/eval/ai-eval-2026-11-11.md`): 12 requests, 11 passed with every button pressed. Then, if the Langfuse project is connected, one trace of a build showing attempt 1 failing a check and attempt 2 passing. |
| Narration | "Twelve different requests: eleven became working apps. Every failure the checker caught went back to the AI before the teacher saw it." |
| Needs you | The Langfuse part only if keys are set (`docs/observability.md`). Without it, show the evaluation table alone, and don't mention Langfuse in the video. |
| Rehearse | Re-run the evaluation the day before and say the number from that run, not this one. |

### 8. It leaves with you: one offline file (2:18 to 2:40)

| | |
| --- | --- |
| On screen | Export. In File Explorer show the single `.html` file and its size. Turn the network off (show the icon). Open the file; the quiz works, including the changed word. |
| Narration | "Export, and it's one file. No account, no AI inside it, nothing to host. I turn the network off, open it, and the teacher's quiz still runs on the class laptop." |
| Rehearse | Measure the size; don't quote one you haven't measured. |

### 9. Close (2:40 to 2:50)

| | |
| --- | --- |
| On screen | The website home with the live address as plain text. Hold two seconds on the last frame. |
| Narration | "Describe it. Read it. Change one word. Keep it. Stackyard: software you can read." |
| Needs you | The live address exists after deployment (`docs/DEPLOY.md`). Until then, don't show one. |

## What to cut if running long

In this order: beat 5 down to the Author outline only; beat 3 to one sentence (never remove it); the terminal in beat 6;
the second question click in beat 1. Never cut: the build and the changed word (beats 1 and 2), the MCP tool calls
(beat 6), and the offline file (beat 8).

## Pre-recording checklist

- [ ] Fresh browser profile with no saved stacks or cookies, window about 1280x800, zoom 100 percent, notifications off,
      other tabs closed. Windows: Do Not Disturb on, clean desktop, screen recorder at 1080p, microphone tested.
- [ ] `git status` is clean and what is on screen is the version you will submit.
- [ ] `Invoke-RestMethod <live address>/api/status` says `state: available`. `STACKYARD_FAKE_AI` is not set anywhere.
- [ ] The access code works (AI menu on the desk, "Access code"). Keep it out of frame; never show it on screen.
- [ ] Kiro: Stackyard's MCP server reconnected and showing its 14 tools.
- [ ] A real mouse (pointer effects need one); no touch screen.
- [ ] Every number you say matches the day's commands: `npm run check`, `npm run eval:ai`, the file size, the card count.
- [ ] No Apple logo, fonts or screenshots; no other company's logo or product name; no music you don't own.
- [ ] English captions on. Final cut under 3:00 on the YouTube timer. Upload Public (not Unlisted), then open it signed out.
- [ ] The video link is pasted into the Devpost form, and the description matches what the video shows.
