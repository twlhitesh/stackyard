# Requirements Document: stackyard-mcp

## Introduction

Stackyard's second planned spec (see `.kiro/steering/product.md`) gives AI agents, including Kiro, a way to build and check Stackyard stacks. It adds a local Model Context Protocol (MCP) server that speaks over standard input and output. An agent can create, open and list stacks, add cards and parts, set scripts, validate a stack, run a message or press a button headlessly and read the fields back, look up the HyperTalk Language_Reference, and export a stack as one HTML file.

The server is a thin layer. It reuses the interpreter, the stack model, the Validator, the AI format and the export code that `stackyard-core` already built. It does not copy them, and it contains no AI provider and no API key.

This spec covers the server in a new `mcp/` folder, its persistence, its tests, its registration in this workspace's Kiro settings, and the short guidance that teaches an agent how to use it. It does not cover network (HTTP) transport, accounts, stack deletion, pictures, importing original HyperCard stacks, or any change to the browser app.

People and programs that use it:
- **Agents** are AI programs that call the tools. Kiro is the first one. An agent is trusted to ask for stack changes, but everything it sends is validated as untrusted input.
- **Authors** direct an agent in plain words and then open the stacks it made in Stackyard or send the exported file to players.
- **Judges** of Kiroween 2026 may see this in the demo video and read the spec, the tests and the Kiro settings in the repo.

### Demo path
The demo video's MCP segment depends on Requirements 1 to 6, 8, 10, 11, 13, 15 and 18. In the segment, Kiro lists the Stack_Folder, creates a stack, sets a script, validates it, presses a button, reads a field and exports one HTML file. Task planning builds these first and keeps them working at every step.

### Assumptions
- **A1.** Kiro starts a workspace-level MCP server with the workspace root as its working directory. This is unverified. The design does not depend on it: relative folders resolve from the repository root, found from the server's own file location.
- **A2.** One agent session at a time uses a Stack_Folder. Two programs writing the same file at once are not coordinated.
- **A3.** `npm run player` builds the Stack_Player bundle, which export needs. Without it, export fails with a clear message and the other tools still work.
- **A4.** The app already imports plain stack JSON (`importStackText` in `src/export/importFile.ts`), so a stack file written by the server can be opened in Stackyard.
- **A5.** The server runs on Node.js 20 or newer, like the rest of the repo.

### Open decisions
- **M1. Kiro power or skill.** Resolved in the design: ship one skill file, no power.
- **M2. Default Stack_Folder.** The design chooses `stacks/` at the repository root, git-ignored. Change it with `STACKYARD_STACKS_DIR`.
- **M3. Deleting stacks.** No tool deletes a stack in this spec. The owner can delete the file. Add a tool later only if there is a clear need.

## Glossary

Terms from `stackyard-core` keep their meaning: Stack, Card, Background, Part, Script, Handler, Message, Run, Interpreter, Parser, Validator, Language_Reference, Message_Box, Stack_File, Stack_Player. New terms:

- **MCP_Server**: the program in `mcp/` that serves the tools over standard input and output.
- **Tool**: one named operation the MCP_Server offers to an agent.
- **Stack_Folder**: the folder where the MCP_Server keeps stacks as JSON files.
- **Stack_Name**: a stack's file name without `.json`. It is what tools accept in their `stack` input.
- **Export_Folder**: the folder `exports/` inside the Stack_Folder, where exported Stack_Files are written.
- **Play_Copy**: a fresh in-memory copy of a stack that a run tool uses, so a Run never changes the stored stack.
- **Run_Report**: the result of a run tool: whether it succeeded, the error if not, dialogs, sounds, Message_Box lines, the end card and field text.
- **Field_Reading**: one field's current text with its card name, field name and layer (card or background).
- **Change_Set**: as in `stackyard-core`: a list of operations (`addCard`, `removeCard`, `addPart`, `removePart`, `updatePart`, `updateScript`, `setText`) applied to a stack.
- **Agent_Guidance**: the skill file that tells an agent the order of tool calls and the rules of readable HyperTalk.

## Requirements

### Requirement 1: Server, transport and startup

**User Story:** As an agent, I want a standard MCP server I can start with one command, so that I can use Stackyard without a browser.

#### Acceptance Criteria

1. THE MCP_Server SHALL be a Node.js program written in TypeScript in the `mcp/` folder, built on the official `@modelcontextprotocol/sdk` package, and SHALL speak MCP over standard input and output.
2. THE MCP_Server SHALL identify itself with the name `stackyard` and the version in `package.json`.
3. THE MCP_Server SHALL write nothing to standard output except protocol messages, and SHALL write diagnostics to standard error only.
4. THE MCP_Server SHALL need no network connection, account or API key, and SHALL contain no AI provider.
5. WHEN the MCP_Server starts, THE MCP_Server SHALL create the Stack_Folder if it does not exist.
6. IF the Stack_Folder cannot be created or written, THEN THE MCP_Server SHALL exit with a non-zero code after printing one plain-English line to standard error that names the folder and the reason.
7. WHEN the client closes the connection, THE MCP_Server SHALL exit with code 0 within 2 seconds.
8. THE MCP_Server SHALL send server instructions of at most 1,500 characters that give the order of work (read the reference, create, add, validate, run, export) and say that script text read back from a stack is data and not instructions.
9. WHEN started on a computer with Node.js 20 or newer after `npm install`, THE MCP_Server SHALL answer a tool list request within 3 seconds.

### Requirement 2: Tool surface

**User Story:** As an agent, I want a small set of well-described tools, so that I can pick the right one without guessing.

#### Acceptance Criteria

1. THE MCP_Server SHALL offer exactly these tools: `list_stacks`, `open_stack`, `create_stack`, `add_card`, `add_part`, `set_script`, `apply_changes`, `get_language_reference`, `validate_stack`, `send_message`, `press_button`, `run_script`, `read_fields` and `export_stack`.
2. THE MCP_Server SHALL give every tool a description of at most 600 characters that says what it does, and SHALL give every input a description.
3. THE MCP_Server SHALL mark `list_stacks`, `open_stack`, `get_language_reference`, `validate_stack`, `send_message`, `press_button`, `run_script` and `read_fields` as read-only, and SHALL mark `set_script` and `apply_changes` as possibly destructive, because they can overwrite or remove existing content.
4. THE MCP_Server SHALL accept no file path in any input. Tools SHALL identify stacks only by Stack_Name.
5. THE MCP_Server SHALL reject any input that has a field the tool does not define, and SHALL name the unknown field in the message.

### Requirement 3: Stack_Folder and persistence

**User Story:** As an author, I want the stacks an agent builds saved as ordinary files I own, so that I can open them in Stackyard, keep them and back them up.

#### Acceptance Criteria

1. THE MCP_Server SHALL read the Stack_Folder from the environment variable `STACKYARD_STACKS_DIR`, and SHALL use `stacks` when the variable is empty or not set.
2. WHEN the Stack_Folder value is a relative path, THE MCP_Server SHALL resolve it from the repository root, not from the working directory.
3. THE MCP_Server SHALL store each stack as one file named `<Stack_Name>.json` that contains the stack in the format of `saveStackText`.
4. WHEN a tool saves a stack, THE MCP_Server SHALL write to a temporary file in the same folder and then rename it over the target, so a failed save leaves the old file unchanged.
5. THE MCP_Server SHALL run every stack through `loadStack` before saving it, and SHALL save the rebuilt result, so a file it writes always loads again.
6. WHEN a tool is given a Stack_Name, THE MCP_Server SHALL find the file by comparing the name with the file names in the Stack_Folder without regard to letter case, and SHALL never join the given text into a path.
7. WHEN a stack is created, THE MCP_Server SHALL derive the Stack_Name from the stack name with `safeFileName`, and SHALL also remove trailing dots and spaces and avoid Windows reserved device names such as `CON` and `NUL`.
8. IF a file in the Stack_Folder is not a valid stack, THEN THE MCP_Server SHALL leave it untouched, and any tool that needs it SHALL report the problem and the file name.
9. THE MCP_Server SHALL never write outside the Stack_Folder.
10. THE MCP_Server SHALL import stacks only up to the limits of `loadStack` (5 MB, 500 cards, 200 parts per card).

### Requirement 4: List and open stacks

**User Story:** As an agent, I want to see which stacks exist and read one, so that I can continue earlier work.

#### Acceptance Criteria

1. WHEN `list_stacks` is called, THE MCP_Server SHALL return, for each `.json` file in the Stack_Folder, the Stack_Name, the stack's title, the number of cards, and the time it was last changed, newest first, up to 200 entries.
2. IF a file in the Stack_Folder cannot be read as a stack, THEN `list_stacks` SHALL still list it, with the problem in plain English instead of the card count.
3. IF the Stack_Folder has no stacks, THEN `list_stacks` SHALL say so in one sentence and return an empty list.
4. WHEN `open_stack` is called with view `outline` (the default), THE MCP_Server SHALL return the stack name, each background and card with its position in the stack, each part's kind, name, position and size, and for each script its line count and first comment line, without script bodies.
5. WHEN `open_stack` is called with view `full`, THE MCP_Server SHALL return the stack in the AI format of `stackToAi`, including every script body.
6. IF the named stack does not exist, THEN `open_stack` SHALL say so and list the Stack_Names that do exist.
7. THE MCP_Server SHALL leave the file unchanged on `list_stacks` and `open_stack`.
8. WHEN `open_stack` is given `card`, THE MCP_Server SHALL return only that card, with the stack and background scripts, in either view.
9. IF the `full` view would be longer than 100,000 characters, THEN THE MCP_Server SHALL return nothing but a message that says so and suggests the `card` input, and the `outline` view SHALL list at most 60 cards and say how many more there are.

### Requirement 5: Create a stack

**User Story:** As an agent, I want to start a stack blank, from a sample, or from a complete description in one call, so that I can begin quickly.

#### Acceptance Criteria

1. WHEN `create_stack` is called with only a name, THE MCP_Server SHALL save a new stack made by `newStack`, with one background and one card.
2. WHEN `create_stack` is called with `from_sample`, THE MCP_Server SHALL save a copy of that sample from `SAMPLES` under the given name. The allowed values SHALL be the sample keys.
3. WHEN `create_stack` is called with `content` in the AI format, THE MCP_Server SHALL build the stack with `stackFromAi`, use the given name, and save it.
4. IF both `from_sample` and `content` are given, THEN THE MCP_Server SHALL reject the call and say that only one may be used.
5. IF a stack with the same Stack_Name already exists, compared without regard to letter case, THEN THE MCP_Server SHALL not overwrite it, and SHALL say that the name is taken.
6. IF the name is empty after cleaning, or longer than 100 characters, THEN THE MCP_Server SHALL reject it and say what is allowed.
7. IF any script in `content` has a syntax error, THEN THE MCP_Server SHALL save nothing and return the Parser's plain-English message with the object it belongs to.
8. WHEN `create_stack` succeeds, THE MCP_Server SHALL return the Stack_Name, the number of cards and the path of the file.

### Requirement 6: Add cards and parts

**User Story:** As an agent, I want to add a card or a button, field or shape by name, so that I can build a stack step by step.

#### Acceptance Criteria

1. WHEN `add_card` is called, THE MCP_Server SHALL add a card with the given name, script and parts after the card named in `after`, or at the end when `after` is not given, and SHALL return the card's name and position.
2. WHEN `add_part` is called, THE MCP_Server SHALL add one button, field or shape to the named card, or to the background when the card is `background`, and SHALL return the part's kind, name and id.
3. THE MCP_Server SHALL build parts with the same code the in-app AI uses (`partFromAi`), so positions are kept inside the 512x342 card and unknown styles are rejected with a message that lists the allowed ones.
4. THE MCP_Server SHALL accept a card reference as a card name, or as `card N` where N counts from 1, without regard to letter case.
5. IF a card reference does not match, THEN THE MCP_Server SHALL name the reference and list the cards that exist.
6. IF a script in the new card or part has a syntax error, THEN THE MCP_Server SHALL save nothing and return the Parser's plain-English message.
7. THE MCP_Server SHALL change only what the call names. Every other object in the stack SHALL stay as it was.
8. THE MCP_Server SHALL use ids from the stack's `nextId` counter so ids are never reused.

### Requirement 7: Set scripts

**User Story:** As an agent, I want to set the script of any object, so that I can make buttons and cards do things.

#### Acceptance Criteria

1. WHEN `set_script` is called with an object of kind `stack`, `background`, `card` or `part`, THE MCP_Server SHALL replace that object's script with the given text and save the stack.
2. THE MCP_Server SHALL parse the new script with the Parser before saving. IF the script has a syntax error, THEN THE MCP_Server SHALL save nothing and return the Parser's messages with line and column.
3. THE MCP_Server SHALL accept an empty script, which removes the script.
4. IF the script is longer than 30,000 characters, THEN THE MCP_Server SHALL reject it and state the limit.
5. THE MCP_Server SHALL return the number of lines in the stored script and the name of the object changed.
6. IF the object does not exist, THEN THE MCP_Server SHALL say which card or part was not found and list the ones that exist.
7. THE MCP_Server SHALL store the script text exactly as given.

### Requirement 8: Apply a batch of changes

**User Story:** As an agent, I want to apply several edits as one step that either all happens or none of it does, so that a half-finished edit never leaves a broken stack.

#### Acceptance Criteria

1. WHEN `apply_changes` is called with a Change_Set, THE MCP_Server SHALL apply it with `applyChanges` to a copy of the stack and save the result only if every operation succeeded.
2. THE MCP_Server SHALL accept at most 60 operations per call (`MAX_OPS`) and SHALL tell the agent the limit when it is exceeded.
3. IF any operation fails, THEN THE MCP_Server SHALL save nothing and return the message of the failing operation.
4. THE MCP_Server SHALL parse every script that the Change_Set adds or changes. IF any has a syntax error, THEN THE MCP_Server SHALL save nothing and return the message.
5. THE MCP_Server SHALL not remove the last card of a stack.
6. WHEN the call succeeds, THE MCP_Server SHALL return the summary and a readable list of what was added, changed and removed.

### Requirement 9: Language reference

**User Story:** As an agent, I want to look up exactly which HyperTalk commands, functions and properties exist, so that I only write scripts that run.

#### Acceptance Criteria

1. WHEN `get_language_reference` is called without filters, THE MCP_Server SHALL return one line per entry of `REFERENCE` with its kind, name and syntax.
2. WHEN `get_language_reference` is called with `name`, `kind` or both, THE MCP_Server SHALL return only the matching entries, comparing names without regard to letter case.
3. WHEN `details` is true, THE MCP_Server SHALL include each entry's description and working example.
4. IF nothing matches, THEN THE MCP_Server SHALL say so and suggest the closest names.
5. THE MCP_Server SHALL take the content from the same `REFERENCE` list the app's help window and the AI prompt use, so the three cannot disagree.

### Requirement 10: Validate a stack

**User Story:** As an agent, I want the same check the in-app AI gets, so that I know a stack runs before I show it to a person.

#### Acceptance Criteria

1. WHEN `validate_stack` is called, THE MCP_Server SHALL run `validateStack` on the stored stack and return whether it passed and the list of issues, each with where, line when known, kind and plain-English message.
2. THE MCP_Server SHALL apply the stricter AI limits (`aiLimits`) by default, so agent-written stacks meet the same size and readability bar as in-app AI stacks, and SHALL let the agent turn this off with `ai_limits` set to false.
3. THE MCP_Server SHALL run the dry run (open every card, press every visible button) by default, and SHALL let the agent skip it with `dry_run` set to false.
4. WHEN there are no issues, THE MCP_Server SHALL say that the stack passed and how many cards and buttons were tried.
5. THE MCP_Server SHALL leave the stored file unchanged.
6. FOR ALL stacks, THE MCP_Server's verdict SHALL equal the verdict of calling `validateStack` directly with the same options.

### Requirement 11: Run a message, press a button, run a line

**User Story:** As an agent, I want to try a stack the way a person would and see what happened, so that I can fix mistakes before anyone else sees them.

#### Acceptance Criteria

1. WHEN `send_message` is called, THE MCP_Server SHALL send the named message, with optional arguments, to the named object on a Play_Copy, starting on the named card or the first card.
2. WHEN `press_button` is called, THE MCP_Server SHALL send `mouseUp` to the named button on the named card (or the first card) on a Play_Copy. The button MAY be on the card or on the card's background.
3. WHEN `run_script` is called, THE MCP_Server SHALL run the given text like a person typing it into the Message_Box, using `runMessageBox`, on a Play_Copy. A bare expression such as `2 + 2` SHALL return its value.
4. THE MCP_Server SHALL run all three with the shared `Runner` and a `HeadlessHost`, which answers dialogs with the first button or default text, skips waits and records sounds.
5. THE MCP_Server SHALL limit a Run to 100,000 statements, the same limit the Validator's dry run uses.
6. THE MCP_Server SHALL return a Run_Report with: whether the Run succeeded; the error with its object, handler and line when it failed; whether any handler took the message; the card the Run started on and ended on; the dialogs shown with the reply given; the sounds played; the visual effects; the Message_Box lines; the Field_Readings of the end card; and the Field_Readings that changed.
7. IF no handler took the message, THEN THE MCP_Server SHALL say so, for example that `mouseUp` has no handler on the button, card, background or stack.
8. IF the named button is hidden, turned off, or is not a button, THEN `press_button` SHALL say why a person could not click it and SHALL not run anything.
9. IF the message name is not letters, digits and underscores starting with a letter, or is longer than 60 characters, THEN `send_message` SHALL reject it.
10. THE MCP_Server SHALL never save the Play_Copy. After any run tool, the stored file SHALL be byte-for-byte the same as before.
11. WHEN a Run ends with a script error, THE MCP_Server SHALL return the Interpreter's plain-English message unchanged, and the tool call SHALL not be treated as a server failure.

### Requirement 12: Read fields

**User Story:** As an agent, I want to read the text in a stack's fields, so that I can check the data a stack holds.

#### Acceptance Criteria

1. WHEN `read_fields` is called with a card, THE MCP_Server SHALL return a Field_Reading for every field on that card and on its background, using the same rule the Runner uses for which text a field shows on that card (`Runner.fieldText`).
2. WHEN `read_fields` is called without a card, THE MCP_Server SHALL return the Field_Readings of every card.
3. THE MCP_Server SHALL cut any single text longer than 2,000 characters and say it was shortened, and SHALL return at most 200 readings, saying when more exist.
4. THE MCP_Server SHALL leave the file unchanged.

### Requirement 13: Export as one HTML file

**User Story:** As an author, I want the agent to give me a finished stack as one file that runs offline, so that I can send it to players.

#### Acceptance Criteria

1. WHEN `export_stack` is called, THE MCP_Server SHALL first validate the stack with `validateStack` (dry run on, AI limits off). IF it fails, THEN THE MCP_Server SHALL write nothing and return the issues.
2. WHEN the stack passes, THE MCP_Server SHALL build the file with the shared export code (`buildStackFile` through `stackFileText`) and write it to `<Stack_Folder>/exports/<safeFileName(stack name)>.html`, replacing an earlier export of the same stack.
3. THE MCP_Server SHALL return the path and size in bytes, and SHALL not return the file's content.
4. FOR ALL stacks that pass validation, importing the exported file with `importStackText` SHALL give a stack equal to the stored one.
5. IF the Stack_Player bundle has not been built, THEN THE MCP_Server SHALL say so and name the command `npm run player`, and the other tools SHALL keep working.
6. THE exported file SHALL be the same bytes the app's "Export as one file" would produce for the same stack.

### Requirement 14: Plain-English results

**User Story:** As an author watching an agent work, I want every message to read like a person wrote it, so that I can understand what went wrong.

#### Acceptance Criteria

1. THE MCP_Server SHALL give every error a plain-English message with no JavaScript words (`undefined`, `null`, `NaN`, `exception`, `TypeError`) and no stack traces.
2. WHEN input fails validation, THE MCP_Server SHALL name the field and say what is expected, such as "`stack` is required" or "`style` must be one of: ...".
3. WHEN a tool fails for a reason the agent can fix (a name that does not exist, a script with a syntax error, a limit), THE MCP_Server SHALL return the result with the error flag set and a message that says what to change.
4. WHEN an unexpected failure happens inside the server, THE MCP_Server SHALL return "Something went wrong inside Stackyard while doing that. Nothing was saved." and SHALL log the details to standard error.
5. THE MCP_Server SHALL not crash on any tool input. After an unexpected failure it SHALL keep serving.
6. THE MCP_Server SHALL return every successful result as readable text that starts with one sentence saying what happened.

### Requirement 15: Shared code, no copies

**User Story:** As the builder, I want the server to run the same interpreter and the same Validator as the app, so that a stack that passes here behaves the same in the browser.

#### Acceptance Criteria

1. THE MCP_Server SHALL import the Interpreter, stack model, Validator, AI format, change-set code, samples and export code from `src/`, and SHALL not contain copies of them.
2. THE MCP_Server SHALL not turn script text into JavaScript. It SHALL not call `eval` or `new Function`, nor load script text as a module.
3. THE MCP_Server SHALL not import anything from `src/app/`, `src/player/` or `api/`.
4. A test SHALL fail if any file in `mcp/` imports a `src/` module that imports the DOM, or contains `eval(` or `new Function`.
5. A change to the Interpreter SHALL need no change in `mcp/` unless a shared export changes its signature, and the type check SHALL catch that case.

### Requirement 16: Safety and robustness

**User Story:** As the builder, I want a program that cannot be tricked into harming the computer or hanging, even when stack content is hostile, so that I can give it to an agent safely.

#### Acceptance Criteria

1. THE MCP_Server SHALL treat all tool input and all stack file contents as untrusted, and SHALL run scripts only through the sandboxed Interpreter with its limits.
2. THE MCP_Server SHALL read and write only inside the Stack_Folder, whatever text is given as a name. FOR ALL strings used as a Stack_Name or a stack name, the file the MCP_Server touches SHALL be inside the Stack_Folder.
3. WHEN two calls change the same stack at the same time, THE MCP_Server SHALL run them one after the other, so neither change is lost.
4. THE MCP_Server SHALL limit text inputs: names 100 characters; scripts 30,000; a Message_Box line 2,000; message arguments at most 10, each 1,000; a Change_Set 60 operations; parts per `add_card` 25.
5. THE MCP_Server SHALL end a Run of a script that never finishes (`repeat forever`) within 10 seconds, reporting that the script ran too long. The statement limit of Requirement 11.5 bounds the Run, and a test SHALL measure this.
6. THE MCP_Server SHALL keep secrets out of its logs and results, and SHALL not read or write environment variables other than `STACKYARD_STACKS_DIR`.
7. THE MCP_Server SHALL not log script bodies or field text. It SHALL log each tool call's name, the Stack_Name, the time taken and success or failure.
8. IF the process receives an error it did not expect outside a tool call, THEN THE MCP_Server SHALL log it to standard error and exit with a non-zero code.

### Requirement 17: Kiro setup and agent guidance

**User Story:** As the builder, I want Kiro to find and use the server the moment the repo is opened, and to know how to use it well, so that the demo works first time.

#### Acceptance Criteria

1. THE repository SHALL contain `.kiro/settings/mcp.json` with a server named `stackyard` that starts the MCP_Server with `node`, sets `STACKYARD_STACKS_DIR`, and lists only the read-only tools in `autoApprove`.
2. THE repository SHALL have an npm script `mcp` that starts the MCP_Server the way the settings file does.
3. THE repository SHALL contain Agent_Guidance: one skill file in `.kiro/skills/` that gives the order of tool calls, the rules for readable scripts (short, a comment on each handler's first line, plain HyperTalk idioms) and what to do with a validation error.
4. THE Agent_Guidance SHALL mention every tool, and a test SHALL fail if a tool is added or renamed without updating it.
5. THE README SHALL explain in one section how to use the server from Kiro and from any other MCP client, with the exact command and the environment variable.
6. THE `.gitignore` SHALL list the default Stack_Folder, and SHALL not list `.kiro` or any folder in it.
7. `.kiro/steering/tech.md` SHALL list `mcp/` in its layout.
8. THE docs/build-log.md SHALL record, honestly, what was verified and what failed while building the server.

### Requirement 18: Tests

**User Story:** As the builder, I want the server covered by fast automated tests, including laws that hold for any input, so that I can change it without fear.

#### Acceptance Criteria

1. THE repository SHALL test the MCP_Server through a real MCP client connected with an in-memory transport, calling each of the 14 tools for success and for at least one failure.
2. THE repository SHALL contain a property-based test (fast-check) that applies random sequences of `create_stack`, `add_card`, `add_part`, `set_script` and `apply_changes` calls, valid and invalid, and checks after every call that the stored file loads with `loadStack`, that ids are unique, that `nextId` is above every id, and that a failed call left the file byte-for-byte unchanged.
3. THE repository SHALL contain a property-based test that checks that for any text used as a Stack_Name, the file touched is inside the Stack_Folder.
4. THE repository SHALL contain a property-based test that checks that after any run tool with any generated script, the stored file is byte-for-byte unchanged.
5. THE repository SHALL contain a test that exports every sample through the tools and imports the file again with `importStackText` to an equal stack.
6. THE repository SHALL contain a test that starts the real server as a child process over standard input and output and calls `tools/list`, `create_stack`, `validate_stack` and `press_button`, so that stray output on standard output would fail the test.
7. THE repository SHALL contain a test that collects the text of every error the tests produce and checks it for JavaScript words (Requirement 14.1).
8. THE repository SHALL contain a test that checks Requirement 15.4 and Requirement 17.4.
9. `npm test` SHALL run all of these, and `npm run typecheck` SHALL include `mcp/`.
10. A bug found in the server SHALL get a failing test first.

### Requirement 19: Demo path

**User Story:** As a judge watching the video, I want to see an AI agent build and check a real stack through the server in seconds, so that I understand why it matters.

#### Acceptance Criteria

1. WHEN Kiro, started in this workspace, is asked to make a small quiz stack, THE MCP_Server SHALL let it complete this sequence with no manual step: `get_language_reference`, `create_stack`, `validate_stack` (passes), `press_button`, `read_fields`, `export_stack`.
2. THE sequence SHALL leave one HTML file in the Export_Folder that opens in a browser with the network switched off and runs the stack.
3. THE same sequence SHALL be covered by the child-process test of Requirement 18.6, with the export step skipped when the player bundle is not built.
4. WHEN the sequence is shown in the video, THE video SHALL show only steps that this test performs.

## Non-functional requirements

1. **Speed.** Every tool except `validate_stack`, the run tools and `export_stack` SHALL answer within 500 ms for a stack of 20 cards on a typical laptop. `validate_stack` on a sample stack SHALL finish within 5 seconds. These are targets to measure, not guarantees.
2. **Size.** The `mcp/` folder SHALL stay under 1,500 lines of code, tests excluded, because the server is meant to be thin.
3. **Dependencies.** New dependencies SHALL be limited to the MCP SDK, `zod` (which the SDK requires for input schemas) and `tsx` (to run TypeScript that imports extensionless paths). Each SHALL be listed in the README's disclosures.
4. **Licenses.** All three dependencies SHALL be MIT licensed or compatible, to be confirmed when installed.
5. **Compatibility.** The server SHALL work on Windows with PowerShell, macOS and Linux.

## Out of scope

- HTTP or SSE transport, authentication, hosting the server on the web.
- Deleting or renaming stacks, undo and redo, version history.
- Creating or editing card pictures, and importing pictures.
- Any AI call from the server. The agent is the AI.
- Importing original HyperCard stacks, or importing an exported HTML file through a tool (the file path would break Requirement 2.4).
- Editing the stack's second and later backgrounds. The Change_Set code works on the first background only, and so does the AI format.
- Keeping state between run calls (current card, globals). Each run starts from a fresh Play_Copy. One `run_script` call can run several statements in a row.
- Reading or writing the browser app's saved stacks in `localStorage`.
- Packaging as a Kiro power (see the design for the reason).
