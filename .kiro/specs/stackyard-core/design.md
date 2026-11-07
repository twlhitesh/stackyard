# Design Document: stackyard-core

## Overview

Stackyard is a TypeScript single-page app (React + Vite) plus one serverless function. The HyperTalk interpreter is a pure TypeScript library with no browser dependency. The app, the Stack_Player, the Validator and the AI function all import the same interpreter code, which is what Requirements 8, 20.7 and 25 rely on.

Decisions (resolving D3):
- **Hosting: Vercel hobby tier.** Static client plus `api/` functions, a `x-vercel-ip-country` request header for the region rule (Requirement 22.4), and secrets in environment variables. Rate-limit state lives in Upstash Redis (REST API, free tier, keys expire on their own). If the Redis variables are missing, the function uses an in-memory limiter so local development works.
- **Interpreter style: async tree-walking evaluator.** Every statement runs through `await host.tick()`, which yields to the event loop every 200 statements and checks the stop flag. This gives Stop within 250 ms (8.8), `wait` without freezing (7.9) and the statement budget (8.5) in one place. In headless mode `tick()` never waits.
- **No eval, no generated JavaScript** (8.2). Scripts are parsed to a syntax tree and walked.
- **Persistence:** `localStorage` index plus one key per stack, with an in-memory fallback (10.8).

## Architecture

```
src/
  interpreter/      pure TS, no DOM
    lexer.ts parser.ts ast.ts formatter.ts
    values.ts chunks.ts evaluator.ts host.ts
    reference.ts    command/function/property definitions -> Language_Reference
  model/            Stack types, JSON schema validation, change sets, ids
  validator/        headless stack validator (uses interpreter + model)
  app/              React UI: menu bar, card view, editors, dialogs, library
  player/           Stack_Player entry (Browse_Mode only, read-only scripts)
  assets/           fonts, icons, sounds (original or licensed, listed in README)
api/
  generate.ts       AI_Function: validate input, limits, provider, retry loop
  status.ts         availability check and public stats
  _lib/             provider interface, Gemini provider, rate limiter, config
tests/              unit and property-based tests (fast-check)
```

## Interpreter

**Lexer** produces tokens with line and column. Keywords are matched case-insensitively. `--` comments and `¬` line continuations are handled here.

**Parser** is recursive descent. It returns `{ ok: true, script }` or `{ ok: false, errors }`. Every error has `line`, `column` and a plain-English `message`. The parser never throws and stops after 20 errors.

**AST** keeps comments and original identifier spelling so the Formatter can preserve them (Requirement 2.2).

**Values** are strings. `toNumber` returns `undefined` for non-numbers so the Evaluator can raise the plain-English error from 4.3. Numbers print with at most six decimals and no trailing zeros (4.7).

**Evaluator** holds a call stack of frames with local variables, a table of globals, and the current target and `me` (6.6). Messages walk the Message_Path: part, card, background, stack. `pass` ends the handler and continues the walk. Function calls look for a `function` handler on the path before built-in functions.

**Host interface** isolates everything with side effects:

```ts
interface Host {
  tick(): Promise<void>;                       // yield + stop check + statement budget
  answer(text: string, buttons: string[]): Promise<string>;
  ask(question: string, dflt: string): Promise<string | null>;
  beep(times: number): void;
  play(sound: string): Promise<void>;
  wait(ms: number): Promise<void>;
  visualEffect(effect: string, speed: string): void;
  lockScreen(): void; unlockScreen(effect?: string): void;
  showFind(match: FindMatch | null): void;
  messageBox(text: string): void;
}
```

The browser host shows dialogs and plays sounds. The headless host (used by the Validator and tests) answers dialogs with the first button or default text, skips waits and records sound names.

**Errors** are `HyperTalkError` objects with `message` (plain English), `object`, `handler`, `line`. A test checks that no message contains JavaScript terms (16.3).

## Stack model

TypeScript types mirror the glossary: `Stack`, `Background`, `Card`, `Part` (button, field, graphic). IDs come from a per-stack counter stored in the stack (`nextId`) so they are never reused (10.3). Field text for background fields is stored per card in `card.fieldText[partId]` unless `sharedText` is true (10.4). Pictures are 1-bit bitmaps stored as run-length-encoded base64. A hand-written validator checks the JSON shape and the limits (10.10, 10.11); the format version starts at 1.

Equality for the round-trip properties is deep structural equality on the parsed JSON.

## Change sets

A Change_Set is a list of operations: `addCard`, `addPart`, `updatePart`, `removePart`, `updateScript`, `updateText`. Applying one returns a new stack plus an inverse change set, which gives the single undoable step (19.2, 19.5). Operations only touch objects they name (19.4).

## Validator

`validateStack(stack)` returns `{ ok, errors[] }`. Phases: size limits (18.6), parse every script, check unknown commands against the Language_Reference, check literal references, then the dry run (20.3): for each card, open it on a fresh copy and run `openCard`; for each visible button, run `mouseUp` on a fresh copy positioned at that card. Errors are plain English and include the object name so the model can fix them.

## AI function

Request: `{ mode: "create" | "change" | "explain" | "fix", text, stack?, judgeCode?, attempt? }`. Flow: check origin and schema, region rule in Free_Tier_Mode, Judge_Code or per-Visitor limit, daily budget with judge reserve, then up to 3 attempts. Each attempt calls the provider, parses the JSON, runs the shared Validator, and on failure sends the errors back. Provider interface:

```ts
interface AIProvider {
  generate(req: { system: string; messages: Message[]; model: string; signal: AbortSignal }):
    Promise<{ text: string } | { blocked: true } | { quota: true }>;
}
```

The Gemini provider calls `generateContent` with `responseMimeType: "application/json"`. On `quota`, the function retries once with the fallback model (21.4). Visitor identity is `sha256(salt + ip)`, kept in Redis with a 48-hour expiry (23.2). Only daily counters are stored (23.3).

## Export

`exportStackFile(stack)` builds one HTML file: the player bundle inlined as a script, the stack as a JSON `<script type="application/json">` block, fonts as base64, and a CSP meta tag with `default-src 'none'`. Import reads that JSON block with a regex-free string search, never by evaluating the file (26.1).

## Look

A CSS pixel grid at 512x342 scaled by 1x, 2x or 3x with `image-rendering: pixelated`. All UI colors are #000 and #FFF; grays are CSS dither patterns made from a 2x2 or 8x8 black/white tile. The original Chicago-style bitmap look is approximated with a free pixel font (license listed in README).

## Testing strategy

Property-based tests (fast-check) cover: format idempotence and round-trip (2.3, 2.4), parser never throws and is fast (1.6), chunk put/get and item join laws (5.6, 5.7), stack save/load and export/import round-trips (10.9, 26.4), change set isolation and undo (19.4, 19.5, 17.3). Example-based tests cover the Language_Reference examples (9.3), sample stacks (27.3), and error message hygiene (16.3).
