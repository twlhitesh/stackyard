# Stackyard: tech and conventions

## Stack
TypeScript (strict), React 19, Vite, Vitest + fast-check for tests, Playwright (+ axe) for end-to-end and accessibility. Hosting: Vercel (static client + `api/` functions). Counters for limits: Upstash Redis over REST (memory fallback for local dev).

## Layout
- `src/interpreter/` pure TypeScript, **no DOM**. Lexer, parser, formatter, evaluator (`runner.ts`), `reference.ts` (the Language_Reference). Side effects only through the `Host` interface.
- `src/model/` stack types, schema validation (`loadStack`), ids.
- `src/validator/` headless stack checker. The same code runs in the app, in the AI function and in tests.
- `src/ai/` AI format, change sets, prompts, protocol, client. Shared between app and function.
- `api/` the AI function (`_lib/handler.ts` holds the logic; `generate.ts` and `status.ts` are thin wrappers).
- `src/app/` React UI. `src/player/` the read-only runtime that is inlined into exported files.
- `src/samples/` sample stacks, drawn in code (`bitmap.ts`) so all art is original.

## Commands (PowerShell on Windows)
- `npm run dev` (builds the player bundle first, then starts Vite on :5173, serving /api in dev too)
- `npm test` unit and property tests; `npm run test:e2e` Playwright; `npm run typecheck`; `npm run build`

## Rules that keep the product honest
- The interpreter never turns script text into JavaScript (no eval). Scripts are parsed to a tree and walked.
- Every error message a person can see is plain English. No JavaScript words (`undefined`, `null`, `NaN`, `exception`).
- When a command, function or property is added to the interpreter, add it to `reference.ts` with a working example in the same change. A test runs every example, and the same list is sent to the AI.
- Anything the AI returns must pass `validateStack` before a person sees it. Never bypass it.
- Secrets live only in environment variables. A hook blocks writing them, and `tests/secrets.test.ts` scans for them.
- No third-party scripts, fonts or analytics are loaded from other origins.
- Do not use Apple names or assets: no "HyperCard" or "Macintosh" as product or feature names, no Apple fonts or icons.
- Do not add `.kiro` to `.gitignore`.

## Test habits
- Property-based tests for round trips and laws (format idempotence, chunk put/get, save/load, export/import).
- A new bug gets a failing test first.
