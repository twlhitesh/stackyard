# Observability with Langfuse

Stackyard's AI is a loop: the writer model drafts a stack, Stackyard's own checker parses and presses every button,
and problems go back to the model for up to three attempts. Most of what goes wrong happens inside that loop, out of
sight. Langfuse makes the loop visible: every attempt, its tokens and cost, what the checker said, and how the stack
scored.

## Status (2026-11-12)

| Piece | State | How it was checked |
| --- | --- | --- |
| Tracer (`api/_lib/trace.ts`) | Built | Local OTLP receiver first, then a real Langfuse Cloud project (US region) |
| AI function: `/api/generate`, `/api/draw` | Instrumented | Real builds through `npm run eval:ai`, fetched back with `langfuse-cli` |
| MCP server: every tool call | Instrumented | `scripts/check-mcp.mjs`-style run against the local receiver: 14 calls, 14 traces, 14 scores |
| Privacy gate | Built | With capture off, no input or output text left the machine; with an access code and capture on, it did |
| Audit against Langfuse's best practices | Done once | See "Audit" below |
## Design

**No SDK.** Langfuse accepts OpenTelemetry traces as plain OTLP/JSON over HTTP. The function makes a few `fetch` calls,
so `trace.ts` builds the spans itself (about 200 lines, no new dependency) and posts them once per request. The
older `/api/public/ingestion` endpoint is retired on Langfuse Cloud on 2026-11-16, so it is not used
([Langfuse public API docs](https://langfuse.com/docs/api-and-data-platform/features/public-api)). Scores go to
`/api/public/scores`, which stays.

**Never in the way.** Without both keys the tracer is a no-op. Every send is wrapped and limited to 1.5 s in the
function, and in the MCP server it runs in the background so an agent never waits for it.

**Private by default.** The AI function promises not to store prompts, stacks or people. Tracing keeps that promise:

| Always sent | Only with `LANGFUSE_CAPTURE_CONTENT=1`, and only for judge/builder requests and the MCP server |
| --- | --- |
| Timings, model name, token counts, picture cost, outcome, the kinds of checker problems, button coverage, a salted visitor hash | The request text, the model's answer, the checker's full problem list |

Public visitors' text is never sent, whatever the setting.

## What a trace looks like

Names are verb-first and stable, so Langfuse can group them. Model names are the real model (`gpt-5-mini`), not our
deployment alias, so Langfuse prices the call.

`ask-helper` (session = the generation id, so the 3 attempts of one build read as one story; user = salted visitor
hash; tags = mode and judge/public; metadata = mode, attempt, tier; input = the request, output = a one-line result)
- `write-stack` / `change-stack` / `explain-script` / `fix-script` (generation): real model name, input, output and
  reasoning tokens, cost, model parameters (reasoning effort, token limit), and the conversation in role/content form
  (system prompt, user request, earlier answer and checker feedback)
- `check-stack` (guardrail): passed or not, issue kinds (`syntax`, `reference`, `runtime`, `limit`, `style`, `check`), buttons pressed
- scores: `validated` (1/0), `first_try` (1/0), `attempts`, `button_coverage` (0 to 1)

`draw-picture`: a `draw-picture` generation (with the dollar cost the daily budget uses) or a `reuse-picture` event
when the picture came from the cache.

One root per MCP tool, named after the tool (`validate-stack`, `press-button`, ...; session = one MCP server run, so an
agent's whole conversation with Stackyard is one session): a `run-tool` (tool) step with the arguments and the reply
text, and a `tool_ok` score.

## Audit

Following the [Langfuse skill](https://github.com/langfuse/skills) loop, a real build was traced, fetched back with
`npx langfuse-cli api observations list --trace-id ...`, and compared with Langfuse's
[best practices](https://langfuse.com/docs/observability/best-practices). The first trace had these gaps:

| Found | Fixed |
| --- | --- |
| Names like `ai.generate` and `model.create` (dotted, not verb-first) | `ask-helper`, `write-stack`, `check-stack`, `draw-picture` |
| Model shown as `azure:writer` (our alias), so no cost | Real model name; cost is now computed (about $0.009 for one recipe-box build) |
| Reasoning tokens not recorded | Sent as `output_reasoning_tokens`; Langfuse splits them from output |
| Root observation had no input or output | Request in, one-line result out (input only for access-code requests) |
| The checker was a plain span | Typed `guardrail` |
| No model parameters, no system prompt | Parameters recorded; messages sent in role/content form |
| Eval traces had no content | `EVAL_ACCESS_CODE` lets the eval send as a judge, so its traces keep text |
## Why it matters, with evidence from today

The evaluation script (`scripts/eval-ai.ts`) was written as part of this work, and its first runs found what tracing
is meant to find:

- **The writer's reasoning effort was set to `minimal`.** On the same 4 requests, `minimal` passed 1 of 4 and `low`
  passed 4 of 4. The default is now `low`.
- **The model got stuck on one rule.** It wrote 27-line handlers, the checker said "the limit is 25", and it repeated
  the mistake three times. The feedback now says how to fix it with HyperTalk's message path (a shared handler in the
  stack script), and the system prompt teaches it up front.
- **Two interpreter gaps were found by model output:** `target` as a variable name gave an error the model could not act on,
  and `put into` was accepted as a variable named `into`.
- Result on 12 requests: 11 of 12 pass the checker with every button pressed (from 0 of 1 at the start). Only 4 of 12
  pass on the first attempt, and builds take about 60 s on average. `docs/eval/ai-eval-2026-11-11.md`.

Each of these took a hand-written debug script to see. With tracing connected, each is a filter in Langfuse.

## Next, in order of value

1. **Run the full 12-request eval traced.** The pipeline is proven; this puts the baseline in Langfuse.
2. **Datasets and experiments.** Load the 12 eval requests as a Langfuse dataset. Each prompt or model change then
   runs as an experiment, and Langfuse compares pass rate, first-try rate, cost and time side by side. This replaces
   the A/B by hand above.
3. **Prompt management.** Move `systemPrompt()` into Langfuse with a `production` label, fetch it once per cold start
   and fall back to the code copy. Traces then show which prompt version built each stack. Keep the checker's rules in
   code: only the wording moves.
4. **An LLM judge for readability.** The checker proves a stack works, but not that a 10-year-old could read it.
   A Langfuse evaluator scores sampled builds for plain naming, comment quality and script length, which is exactly
   the product promise.
5. **Dashboards and alerts:** pass rate, first-try rate, mean attempts, backup-model share, cost per stack, and
   picture spend against `AI_ART_DAILY_USD`. A drop in first-try rate is the earliest sign a model update broke something.
6. **For the write-up and demo:** a public trace link (`langfuse.trace.public`) of one real build, showing attempt 1
   failing a check and attempt 2 passing, is concrete evidence that "the interpreter runs every script first" is real.

What the Pro plan adds over the free one (per [Langfuse's own comparison pages](https://langfuse.com/compare/sentry)):
longer data history and more included units. Stackyard's traffic (the builder and the judges) fits well inside it;
the value is in using datasets, experiments, prompt management and evaluators, not in volume.
