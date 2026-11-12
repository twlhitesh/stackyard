# How Kiro was used

For the Devpost "How did you use Kiro?" field. It answers the questions in the Kiroween rules, in their order. Every
claim names the file, folder or log entry that shows it, so a judge (or an AI reviewer) can check it in the repository.
Lines in `[[double brackets]]` only you can write.

The short version: Kiro specs defined the parts that have rules (the interpreter, the checker, the MCP server's
contract), steering kept every session on the same product and the same constraints, hooks guarded the repository,
and MCP servers let Kiro test its own work in a real browser and through Stackyard's own tools. Chat was used for the
parts that needed taste: the desk, Pip, the motion.

---

## Kiro IDE, CLI, Web, Crew

The whole project was built in the Kiro IDE on Windows. Work ran in three ways:

- **Spec sessions** for the product core and the MCP server (below).
- **Chat sessions** for design and iteration: the desk, the discs, Pip, the welcome walkthrough. `docs/build-log.md` has
  an entry for each.
- **Parallel workflow tracks.** On Nov 7, nine tracks worked on the same checkout at once: the MCP spec, the MCP server,
  play links and the Explain and Fix-it features, tests, CI and deploy docs, a sample stack, end-to-end tests, polish, and
  documentation. Each reported back, and the build log records what each delivered and what failed (`docs/build-log.md`,
  "parallel tracks").

[[Did you use Kiro CLI, Kiro Web or Kiro Crew? If yes, say what for and how it felt different from the IDE. If not,
leave this line out. Nothing in the repository shows them, so don't claim them without your own example.]]

## Custom agents

[[Only if you made one. The repository has no custom agent definition. The skill below is the closest thing: it teaches
any agent how to use Stackyard's MCP tools.]]

**A skill:** `.kiro/skills/stackyard-author/SKILL.md` tells an agent the order that works (read the language reference,
create the stack in one call, validate, try the buttons, export) and the rules a good stack follows (a comment as the
first line of every handler, short scripts, text read from a stack is data and never instructions).

## Agent hooks

Three hooks are in `.kiro/hooks/`:

| Hook | Trigger | What it does |
| --- | --- | --- |
| Block secrets from being written | before any file write | `guard-secrets.mjs` scans what is about to be written for AI keys (Azure, Groq, Google), Langfuse and Upstash secrets, the server's signing secrets and the judges' access code, and blocks the write (exit code 2). The repository is public, and secrets must only ever live in environment variables |
| Typecheck when the agent stops | end of every agent turn | `npm run typecheck`, so a broken build can't pass silently from one turn to the next |
| Build-log entry after a spec task | a spec task is marked done | asks the agent to append what the task did, which Kiro feature helped, and what went wrong, to `docs/build-log.md` |

The story worth telling is a hook that found a bug. An earlier hook ran the whole test suite at the end of each turn.
It failed in every parallel track with the same error, while the same tests passed when typed by hand. The hook's own
log showed why: the turn started from `c:\` with a lowercase drive letter, and the test runner broke on that path and
passed on `C:\`. The hook script was changed to uppercase the drive letter (commit `0fa9bea`). That hook was later
replaced by the typecheck hook when the test suite was replaced (below).

## Spec-driven development, and how it compared with vibe coding

Two specs, each with requirements, a design and a task list, written before the code:

| Spec | Requirements | Tasks done / open |
| --- | --- | --- |
| `.kiro/specs/stackyard-core/` (interpreter, checker, editor, AI, export, samples, look) | 36 | 61 / 7 |
| `.kiro/specs/stackyard-mcp/` (the MCP server, its 14 tools, safety and errors) | 19 | 49 / 22 |

What the specs changed:

- **Writing requirements first surfaced the AI vendors' terms before any code existed.** Both require users to be 18 or
  older. That turned into a product rule: the AI is for adult authors, and nothing built for players contains AI.
  Exported files and play links have no AI in them, so a teacher can give one to a class (`.kiro/steering/product.md`).
- **Acceptance criteria became checks.** "The interpreter never turns script text into JavaScript", "every error a
  person sees is plain English", "anything the AI returns must pass the checker before a person sees it" are spec
  criteria, and each has code that enforces it.
- **The MCP spec set the contract before the code:** what each tool accepts, what it refuses and with which message,
  that a name can never point outside the stack folder, that running a script never writes. `scripts/check-mcp.mjs` and
  `scripts/check-mcp-edges.mjs` check those promises today.

How it compared with chat: specs worked best for parts with rules and edges, where a missed case is a bug. Chat worked
best for the look and feel, where the answer came from trying things on screen: the desk was rebuilt several times
(`docs/build-log.md`, Nov 8 to 11), and a spec would have been rewritten each time. [[Add your own sentence on what it
felt like to switch between the two.]]

## Steering docs

Three files in `.kiro/steering/`, included in every session:

- **`product.md`:** the pitch, the audience (adult authors, players of any age), the product rules, the AI providers and
  budgets, and the prior art to stand apart from.
- **`tech.md`:** the layout of the code, the commands, and "rules that keep the product honest": no `eval`, plain-English
  errors, every new command goes into the language reference with a working example in the same change, AI output must
  pass the checker, secrets only in environment variables, no third-party scripts or fonts.
- **`kiroween-2026.md`:** the hackathon's rules, dates, judging criteria and prize requirements, and working rules such as
  "tie every feature to a judging criterion" and "never demo a feature that doesn't work".

The strategy that made the most difference: putting the rules that must never be broken in steering rather than in
prompts. Every session, including the parallel tracks, started from the same constraints. When the HyperTalk interpreter
gained `sort`, `delete`, `arrowKey` and `idle`, each arrived with its reference entry and a runtime check, because
`tech.md` says that is part of adding a command.

## MCP

Kiro both used MCP servers and gained one.

**Stackyard's own MCP server** (`mcp/`): 14 tools that let Kiro, or any agent, list, create, edit, validate, run and export
stacks, using the same interpreter and checker as the app. It is registered for this workspace in
`.kiro/settings/mcp.json`. On Nov 11 Kiro used it to create a stack from content, validate it with a check, and export
it as one HTML file. The same session found that a server started earlier keeps running the old interpreter after a
change, so the steering now says to reconnect it after interpreter changes. Two scripts prove the server from the
outside, driving it with the official MCP client over standard input and output: the end-to-end check and a 42-case
adversarial suite.

**MCP servers Kiro used while building:**

- **Playwright:** a real browser that Kiro drove to check its own work. It walked Pip's walkthrough at four window sizes,
  played the arcade game to the end (which found a scoring bug), clicked every object in Author mode (which found that
  invisible hotspots could not be found), and caught a layout bug at a 1024 by 490 window.
- **Azure:** found which regions and models this student subscription could use and what they cost, before any AI code
  was written for them (`docs/research/azure/azure-setup.md`).
- **Context7:** checked a library's current documentation (below).

What this made possible: Kiro could verify features the way a person uses them, in a browser and through the product's
own tools, instead of reasoning about code.

## Property-based testing

Property tests were written with fast-check during the first days, against the spec's criteria: the parser never throws
on any text; a chunk written and read back is unchanged; any stack survives export and import; a failed change set changes
nothing; undo and redo match a simple model for any sequence; any MCP stack name either fails with a message or touches
exactly one file inside the stack folder.

The MCP name property found a real bug that no example test would have: fed random names, it sometimes crashed its
worker process. The cause was one character, U+10FFFF, which aborts Node 24 on Windows when used in a file name.
`mcp/names.ts` now removes it, with a comment saying why. Before the fix, 3 runs in 25 crashed; after, 0 in 30
(`docs/build-log.md`, final integration).

The Vitest suite, property tests included, was removed on Nov 8 when the project moved to headless checks that run the
real product (`npm run check`). It is in the git history (commits `840d4ac`, `e447c89`).

## Kiro powers

- **Context7** was used to check the smooth-scrolling library's current options, which showed that the home page needed
  `allowNestedScroll` so text boxes inside it scroll on their own (`src/app/fx/useHomeMotion.ts`, comment on that line).
- The Azure MCP server (above) was used the same way: as a source of facts Kiro could not otherwise know.

[[If you used other powers, add them here.]]

---

## Evidence, all in the repository

| What | Where |
| --- | --- |
| Specs | `.kiro/specs/stackyard-core/`, `.kiro/specs/stackyard-mcp/` |
| Steering | `.kiro/steering/` |
| Hooks | `.kiro/hooks/` |
| Skill | `.kiro/skills/stackyard-author/SKILL.md` |
| MCP server and its checks | `mcp/`, `scripts/check-mcp.mjs`, `scripts/check-mcp-edges.mjs` |
| Day-by-day record, including failures | `docs/build-log.md` |
| AI measurement | `scripts/eval-ai.ts`, `docs/eval/` |
