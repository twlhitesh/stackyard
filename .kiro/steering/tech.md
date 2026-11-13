# Stackyard: tech and conventions

## Stack
TypeScript (strict), React 19, Vite, No unit-test framework: the owner tests the UI by hand, and headless checks (`npm run check`) prove the interpreter, samples, starters, MCP server, the AI function's limits and retry tokens, and change-set properties over random stacks. Langfuse traces the AI function and MCP tool calls when keys are set (`api/_lib/trace.ts`, docs/observability.md). Hosting: Vercel (static client + `api/` functions). Counters for limits: Upstash Redis over REST (memory fallback for local dev).

## Layout
- `src/interpreter/` pure TypeScript, **no DOM**. Lexer, parser, formatter, evaluator (`runner.ts`), `reference.ts` (the Language_Reference). Side effects only through the `Host` interface.
- `src/model/` stack types, schema validation (`loadStack`), ids.
- `src/validator/` headless stack checker. The same code runs in the app and in the AI function.
- `src/ai/` AI format, change sets, prompts, protocol, client. Shared between app and function.
- `api/` the AI function (`_lib/handler.ts` holds the logic; `generate.ts`, `draw.ts` and `status.ts` are thin wrappers; `_lib/art.ts` draws pictures).
- `src/app/` React UI. `Site.tsx` is the website at `/`; `App.tsx` is the computer at `/stackyard`. Link actions between them travel as query strings (`?open=`, `?ai=`, `?tour=`). `src/player/` the read-only runtime that is inlined into exported files.
- `src/samples/` sample stacks. Older art is drawn in code (`bitmap.ts`); newer art (`src/samples/art/*.json`) was drawn by Stackyard's own AI art pipeline with `scripts/sample-art.ts`, prompts kept in that file. `npm run check:samples` runs the checker on every sample.

## Commands (PowerShell on Windows)
- `npm run dev` (builds the player bundle first, then starts Vite on :5173, serving /api in dev too)
- `npm run typecheck`; `npm run build`
- `npm run check` (typecheck, language, samples, starters, MCP end to end, AI function limits, properties; also in CI)
- `npm run eval:ai` (12 real builds through the AI function; writes docs/eval/; costs a few cents). Run it before and after any prompt, model or checker change, and quote its numbers instead of guessing.
- After changing the interpreter or `mcp/`, reconnect the stackyard MCP server in Kiro: the running process keeps the old code.

## Rules that keep the product honest
- The interpreter never turns script text into JavaScript (no eval). Scripts are parsed to a tree and walked.
- Every error message a person can see is plain English. No JavaScript words (`undefined`, `null`, `NaN`, `exception`).
- When a command, function or property is added to the interpreter, add it to `reference.ts` with a working example in the same change. The same list is sent to the AI.
- Anything the AI returns must pass `validateStack` before a person sees it. Never bypass it.
- Secrets live only in environment variables. A hook blocks writing them.
- No third-party scripts, fonts or analytics are loaded from other origins.
- Do not use Apple names or assets: no "HyperCard" or "Macintosh" as product or feature names, no Apple fonts or icons.
- Do not add `.kiro` to `.gitignore`.

