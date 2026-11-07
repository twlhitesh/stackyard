# Stackyard: product context

## Pitch
Stackyard brings back HyperCard (Apple, 1987 to 2004) with an AI co-author. You describe a small app in plain words, the AI builds it as a stack of black-and-white cards, and every script is written in HyperTalk, which reads like English. Stackyard's own interpreter runs the stack in the browser, so you can open any button, read its script, change a word, and it still works.

## Audience and problem
- Authors are adults: teachers, parents, hobbyists and small shop owners who want software they can read, change and keep: lessons, quizzes, flashcards, recipe boxes, inventories, small games.
- Players can be any age, including the students and children the stacks are made for. They get stacks as exported files or play links, which contain no AI.
- AI app builders such as v0, Lovable and Bolt produce React code their owners can't read or fix. HyperCard showed that non-programmers build their own software when the language is readable.
- HyperCard's creator, Bill Atkinson, died in June 2025. The demo video can open with a short, respectful tribute.

## Product rules
- The interpreter must parse and run every AI-generated script before the user sees it. Scripts that fail go back to the model with the error.
- Generated scripts stay short and readable by a 10-year-old. Prefer plain HyperTalk idioms over clever code.
- Users own their stacks: a stack exports to one HTML file that runs offline without an account.
- Everything except AI generation works without the AI: sample stacks, editing, running and export.
- Scripts run sandboxed. They can't reach the page, the network or storage beyond the stack's own data. Treat AI output and imported stacks as untrusted input.
- The AI API key lives only in the server-side function, never in client code or the repo.
- Look: every card is 1-bit black and white in the style of late-1980s desktop software, 512x342. The app frame around the cards uses a warm palette (cream, warm ink, night plum, pumpkin, lantern yellow; see src/app/palette.ts), soft depth and original pixel characters: Pip, an index card with a face, is the guide. A status capsule hangs from the menu bar. Free lookalike fonts, original icons, art and sounds only. Never call the capsule a "Dynamic Island" (an Apple trademark).

## AI provider
- Gemini API behind one serverless function. Try Gemini 3.8 Flash first and fall back to Gemini 3.5 Flash-Lite on quota errors.
- Gemini API Additional Terms (effective Mar 23, 2026, https://ai.google.dev/gemini-api/terms): API users must be 18 or older; the API must not be part of an app directed at or likely to be accessed by under-18s; only paid services may serve users in the EEA, Switzerland and the UK. So the AI co-author is for adult authors (18+ confirmation), the live app is not aimed at children, and every path built for players has no AI. Pending the builder's decision: D1 in .kiro/specs/stackyard-core/requirements.md.
- Free-tier limits are tight: about 20 requests a day on 3.8 Flash and 500 on 3.5 Flash-Lite as of Oct 2026. Check AI Studio for the project's real limits.
- On the free tier Google may use prompts to improve its products, so the UI tells users not to enter private data.
- Recommended for the judging period (Dec 16, 2026 to Jan 29, 2027), pending the builder's decision: switch to a paid Gemini project with a spending cap. The free daily quota would restrict judges, and Gemini's terms require paid services for users in the EEA, Switzerland and the UK. Switching must be a configuration change, not a code change.
- Public visitors get a per-visitor rate limit. Judges get an access code, shared only in the private Devpost form, that bypasses it.
- Keep the provider behind an interface so another provider, such as Amazon Bedrock, can be added later.

## Prior art to stand apart from
- Decker: HyperCard-like tool with its own scripting language (Lil).
- HyperCard Simulator: a HyperCard clone that runs in the browser.
- Kado: HyperCard-inspired builder posted on Devpost in December 2025; its page mentions no scripting or AI.
- Taskade Genesis: markets AI micro-apps as HyperCard's successor.
- The demo must show the difference in its first 20 seconds: the AI writes HyperTalk, the user changes one word, the stack still runs.

## Planned specs
1. stackyard-core: interpreter, card runtime and editor, AI generation, single-file export, sample stacks, 1-bit look.
2. An MCP server so AI agents, including Kiro, can build, run and inspect stacks.