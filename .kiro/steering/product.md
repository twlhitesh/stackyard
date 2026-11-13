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
- Azure AI Foundry (Azure for Students, $100 credit, UAE North, pay-per-call deployments only, never hourly "provisioned" billing) behind one serverless function. Details and prices: docs/research/azure/azure-setup.md.
- Roles: the writer (`writer`, gpt-5-mini, reasoning "low") writes stacks; the illustrator (`art`, FLUX.2 pro) draws card pictures; the eye (`eye`, gpt-4.1-mini) finds the clickable objects in a picture. Groq (openai/gpt-oss-120b) is the text backup when Azure is busy or out of credit.
- Pictures are turned into 1-bit card pictures by our own code (api/_lib/png.ts, Atkinson dithering). Only positions of hotspot buttons change after drawing, never scripts. A stack works without its pictures.
- Spending: two dollar fences keep the credit alive until Jan 29, 2027: a daily picture budget (AI_ART_DAILY_USD, $6 by default) and a lifetime picture cap (AI_ART_TOTAL_USD, $80 by default), which is the hard stop. Only the builder and the judges use the app, so there are no per-person limits or access codes: the two dollar fences and the daily call budget (kept in Upstash) are the only limits. An Azure budget emails at $25, $50 and $75; reaching $100 disables the subscription.
- Both vendors require users to be 18 or older, so the AI co-author is for adult authors (this build is used only by its author and the judges, so there is no age prompt) and every path built for players has no AI. Neither vendor trains on prompts.
- Everything is configuration: vendors, models, deployments and budgets come from environment variables (.env.example).

## Prior art to stand apart from
- Decker: HyperCard-like tool with its own scripting language (Lil).
- HyperCard Simulator: a HyperCard clone that runs in the browser.
- Kado: HyperCard-inspired builder posted on Devpost in December 2025; its page mentions no scripting or AI.
- Taskade Genesis: markets AI micro-apps as HyperCard's successor.
- The demo must show the difference in its first 20 seconds: the AI writes HyperTalk, the user changes one word, the stack still runs.

## Planned specs
1. stackyard-core: interpreter, card runtime and editor, AI generation, single-file export, sample stacks, 1-bit look.
2. An MCP server so AI agents, including Kiro, can build, run and inspect stacks.
