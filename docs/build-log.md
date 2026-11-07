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
