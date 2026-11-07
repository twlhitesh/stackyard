# Demo video script (under 3:00)

Target length 2:50, with 10 seconds of room. Public on YouTube. Recorded on the Windows PC the app was built on, in a desktop browser. No music, or only music you made or have a licence for. No third-party logos or product names on screen.

Status of this plan: written from the repo on 2026-11-07. Nothing here has been recorded. Every beat names the test or screenshot that shows the feature works today. A beat marked **needs your action** cannot be filmed honestly until you do the step named.

## The one rule about the AI

The video must show what really works.

- The only AI that has run in this repo is a **fake provider** (`api/_lib/fake.ts`). It returns the same two-card "Fake Quiz" every time and only echoes your request in a field (`tests/fakeAi.test.ts`, `e2e/ai-flow.spec.ts`). It is for tests. **Do not film it and call it Gemini or "the AI".**
- The real Gemini path has never been run. It can be filmed only after you add a Gemini key (`docs/DEPLOY.md` step 4, or `.env.local` for local use) and check the result by hand. Task 8.7 in `.kiro/specs/stackyard-core/tasks.md` stays unticked until then.
- If the real path does not work by recording day, use **Plan B** in beat 1 and drop every sentence that says an AI wrote something. Say so in the Devpost text.

## Beats

Narration is written for about 2.3 words per second. Read it aloud once with a stopwatch before recording; cut words, not speed.

### 1. Hook: AI writes HyperTalk, one word changes, it still runs (0:00 to 0:20)

| | |
| --- | --- |
| On screen | 0:00 to 0:05: Stackyard's first screen. Menu **AI > Make a stack with AI...**. The request is already typed: "A flashcard quiz about the planets with a score". Tick the 18+ box, click **Make it**. 0:05 to 0:08: the finished stack appears (cut the wait; put a small caption "waiting time cut"). 0:08 to 0:12: **Ctrl+Alt+click** a button; the script window shows a few lines of HyperTalk. 0:12 to 0:16: change one word inside a quoted text, click **Save**. 0:16 to 0:20: click the button; the dialog shows the changed word. |
| Narration | "I asked an AI for a planets quiz. It wrote this button script in HyperTalk, a language that reads like English. I change one word, save, and the stack still runs." |
| Shows | AI create flow (Requirement 18), Ctrl+Alt+click to open a script (15), script editor save (15.9), HyperTalk interpreter. |
| Proven by | Fake provider only: `e2e/demo-ai-path.spec.ts` (passed in this workflow: 15 of 15 e2e tests). Real Gemini: **not run**. |
| Needs your action | A Gemini key and one successful real run, with the script you will actually change chosen in advance. The cut must not hide a failure: if the real AI needed retries, say so in the Devpost text. |

**Plan B (no working Gemini path).** Same 20 seconds without any AI claim: open the **Haunted House** sample, **Ctrl+Alt+click** the Kitchen button, change `Kitchen` to `Library`, Save, click it, and show the card change. This is exactly what `e2e/demo-path.spec.ts` does. Narration: "This is a stack. Every button has a script in HyperTalk, a language that reads like English. I open one, change one word, and the stack still runs." The requirement "AI writes HyperTalk in the first 20 seconds" is then **not met**, and the pitch must not claim it.

### 2. Tribute (0:20 to 0:32)

| | |
| --- | --- |
| On screen | **Help > About Stackyard**. The dialog text already says "Inspired by HyperCard and its creator, Bill Atkinson (1951-2025). Stackyard is not made by or connected to Apple." Hold on it. No logos, no old screenshots, no clips of other people's software. |
| Narration | "Stackyard is inspired by HyperCard and by Bill Atkinson, who made it and died in June 2025. He showed that people who are not programmers will build their own software if the language is one they can read. This is a thank-you." |
| Shows | The story behind the idea. |
| Fact check | Atkinson: March 17, 1951 to June 5, 2025 (Wikipedia; Wired and Ars Technica obituaries). HyperCard credited to him by the same sources. Re-read one of them the day you record. |

### 3. The problem and the audience (0:32 to 0:50)

| | |
| --- | --- |
| On screen | Close the About box. Show the first screen (`docs/screenshots/01-first-screen.png` is the same view), then the **Stacks** window with the five samples. |
| Narration | "Most AI app builders hand you code you cannot read, so when something is wrong you are stuck. Teachers, parents and shop owners want small tools they can read, change and keep: a quiz, a recipe box, a stock list. Stackyard's AI has to write a language they can read." |
| Shows | The pitch (`.kiro/steering/product.md`), five samples (`src/samples/index.ts`). |
| Do not | Name or show other AI builder products. Do not claim a user count or any user feedback; none exists. |

### 4. End to end: change a stack by asking, read what changed, undo (0:50 to 1:15)

| | |
| --- | --- |
| On screen | **AI > Change this stack with AI...**, type "Add a thank you card at the end", click **Change it**. The window **What the AI changed** lists each change. Click one entry to see the script before and after. Click **Undo it all**. |
| Narration | "I can ask for a change in plain words. Stackyard shows exactly what changed, line by line, and the whole change is one undo step. Nothing reaches me unless the stack passes Stackyard's own checks." |
| Shows | Change flow with diff view (Requirement 19), undo as one step (17), validator before display (20). |
| Proven by | `e2e/ai-flow.spec.ts` (fake provider; passed), `tests/changeset-properties.test.ts` (undo returns the original stack). `src/validator/validate.ts` line 153 clicks every visible button on a copy. Real Gemini: **not run**. |
| Needs your action | Same as beat 1. In Plan B, skip this beat and use beat 5 for 25 seconds. |

### 5. Plain-English errors and the language reference (1:15 to 1:30)

| | |
| --- | --- |
| On screen | Open a script, delete the word `end` on the last line, click Save. The dialog says what is wrong in ordinary words (`docs/screenshots/23-script-editor-mistake.png`). Then **Tools > Message**, type `put 2 + 2`, press Return. |
| Narration | "When a script has a mistake, it says so in plain words and points at the line. And a message box runs one line at a time, so you can try things." |
| Shows | Parser errors (Requirement 1), error hygiene (16.3), message box (12). |
| Proven by | `tests/parser.test.ts`, `tests/export.test.ts` ("error messages are plain English"), `tests/runner.test.ts`. Run the exact deletion once before recording and read the message you get; the wording above is not quoted. |

### 6. The MCP server, driven from Kiro (1:30 to 2:00)

| | |
| --- | --- |
| On screen | Kiro IDE with this workspace open. In chat: "Use stackyard to make a small quiz about our class pet, check it, press the Check button, and export it." Show the tool calls as they scroll: `list_stacks`, `get_language_reference`, `create_stack`, `validate_stack`, `press_button`, `read_fields`, `export_stack`. End on the answer Kiro reads back. Then the new stack file opens in Stackyard. |
| Narration | "Stackyard also ships an MCP server, so an agent like Kiro can build a stack with the same interpreter and checker the app uses. Here Kiro writes the stack, validates it, presses a button, reads the field, and exports it." |
| Shows | `mcp/` server with 14 tools, `.kiro/skills/stackyard-author/SKILL.md`, the second spec `.kiro/specs/stackyard-mcp/`. |
| Proven by | `tests/mcp-stdio.test.ts` starts the real server over standard input and output and runs create, validate, press, read (passed in this workflow). Also `tests/mcp-tools.test.ts`, `tests/mcp-properties.test.ts`. |
| **Needs your action** | Nobody has connected Kiro to this server yet. `.kiro/settings/mcp.json` does not exist (a write there was refused during the build). Copy `mcp/mcp.example.json` to `.kiro/settings/mcp.json`, restart Kiro, and run the sentence above. Tasks 1.3, 11.1 and 12.1 in `.kiro/specs/stackyard-mcp/tasks.md` stay open until you have seen it work. If Kiro does not call the tools in sequence with no manual help, cut this beat, or show `npx vitest --run tests/mcp-stdio.test.ts` passing and say "tests drive the same server". Never narrate Kiro doing something it did not do. |

### 7. Export to one file and open it offline (2:00 to 2:25)

| | |
| --- | --- |
| On screen | **File > Export as one file**. In File Explorer show the single `.html` file and its size. Turn Wi-Fi off in Windows (show the icon). Double-click the file. The stack opens in the browser and works, including the changed word. |
| Narration | "Any stack exports to one HTML file. No account, no AI inside it. I turn the network off, open it, and it runs. A student gets a file they can keep." |
| Shows | Export (Requirement 25), no network in exported files (a Content-Security-Policy with `connect-src 'none'`), the Stack_Player. |
| Proven by | `e2e/demo-path.spec.ts` exports, goes offline, opens from disk and checks no request left the page (passed). `tests/export.test.ts`. |
| Do not | Quote a file size in narration before you have measured it. |

### 8. The build, as a stack (2:25 to 2:40)

| | |
| --- | --- |
| On screen | Open the sample **How Stackyard Was Built**. Flip through the Steering, Specs and Hooks cards, then **Hooks, honestly**. |
| Narration | "Stackyard documents its own build in a stack: steering files, two specs, hooks, and property-based tests. It also says which hooks have never fired." |
| Shows | Kiro use as evidence, with honesty (`src/samples/howBuilt.ts`, checked by `tests/howBuilt.test.ts`, which fails if a named file does not exist). |
| Check | Re-read the cards the day you record; the sample must match `docs/kiro-writeup-notes.md`. |

### 9. Closing (2:40 to 2:52)

| | |
| --- | --- |
| On screen | The first screen with the live address overlaid as plain text. Hold two seconds on the last frame. |
| Narration | "Describe it, read it, change one word, keep it. This is Stackyard, built with Kiro, for everyone who wants software they can read." |
| Needs your action | The live address exists only after the Vercel deployment (`docs/DEPLOY.md`). Until then do not show an address. |

## Pre-recording checklist

- [ ] Fresh browser profile with no saved stacks and no cookies, window about 1280x800, zoom 100 percent, notifications off, other tabs closed, bookmarks bar hidden.
- [ ] Windows: Do Not Disturb on, clean desktop, a screen recorder that records at 1080p. Test the microphone.
- [ ] `git status` is clean and the app on screen is the deployed or locally built version you will submit.
- [ ] Decide AI mode, and write it down: **real Gemini** (key set, one successful run today) or **Plan B** (no AI claims). Check with `Invoke-RestMethod http://localhost:5173/api/status` (or the live address): `state` must be `available`. Make sure `STACKYARD_FAKE_AI` is **not** set in the shell you start the app from.
- [ ] If real Gemini: do the AI take twice. Keep the free-tier notice in mind: do not type private information. Note how many attempts it took.
- [ ] Rehearse the exact word you will change, and what the dialog will say afterwards.
- [ ] Beat 6: `.kiro/settings/mcp.json` copied, Kiro restarted, the sentence run once with a clean `stacks/` folder (folder is git-ignored).
- [ ] Beat 7: run the export once, check the file opens with Wi-Fi off, measure its size.
- [ ] No Apple logo, no Apple fonts, no HyperCard or Macintosh screenshots, no other company's logo or product name, no music you do not own.
- [ ] Captions: add English captions; check every claim in the narration against this file's "Proven by" lines.
- [ ] Final cut under 3:00 by the YouTube timer. Upload as Public (not Unlisted), then open it signed out.

## What to cut if running long

In this order:

1. Beat 8 (How Stackyard Was Built), 15 seconds.
2. Beat 5 (errors and message box), 15 seconds.
3. The Stacks window shot in beat 3, 5 seconds.
4. Shorten beat 4 to the diff window only, no undo, 10 seconds.
5. Beat 2 can go down to one sentence (6 seconds); do not remove it.
Never cut: beat 1, the offline export, and the closing line.
