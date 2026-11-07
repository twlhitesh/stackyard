# Requirements Document: stackyard-core

## Introduction

Stackyard brings back HyperCard (Apple, 1987 to 2004) with an AI co-author. An author describes a small app in plain words, and the AI builds it as a stack of black-and-white cards whose scripts are all written in HyperTalk, a scripting language that reads like English. Stackyard's own interpreter runs the stack in the browser, so anyone can open a button, read its script, change a word, and keep using the stack.

This spec covers the playable core: the HyperTalk interpreter, the card runtime and editor, AI generation, single-file export and import, sample stacks, and the 1-bit look. It does not cover the MCP server (a later spec), importing original HyperCard stack files, or accounts, cloud storage and multi-user editing.

People who use Stackyard:
- **Authors** build and edit stacks. The AI co-author is for adult authors: teachers, parents, hobbyists and small shop owners (see decision D1).
- **Players** use finished stacks. Players can be any age, including the students and children the stacks are made for. Every path built for players works without AI.
- **Judges** of Kiroween 2026 use the live app with an access code during the judging period.

### Demo path
The 3-minute demo video depends on Requirements 1, 3, 4, 5, 6, 7, 10, 11, 14, 15, 18, 19, 20, 21, 25, 27, 28 and 31. Task planning builds these first and keeps them working at every step.

### Open decisions
- **D1. Who may use the AI.** The Gemini API Additional Terms (effective March 23, 2026) require API users to be 18 or older and forbid using the API in an app that is "directed towards or is likely to be accessed by individuals under the age of 18". This draft makes the AI co-author adults-only (Requirement 22), keeps the live app aimed at adult authors, and gives children stacks through exported files and play links that contain no AI (Requirements 25 and 32). The alternative is an AI provider whose terms allow use by minors; no provider has been checked for that yet.
- **D2. Paid AI during judging.** The same terms allow only paid services for users in the EEA, Switzerland and the UK. In Free_Tier_Mode, Requirement 22 blocks AI for those users, which could include judges. Switching to a paid Gemini project with a spending cap before December 16, 2026 removes that block and the daily quota limit.
- **D3. Hosting provider.** Chosen in the design, based on free-tier function time limits, a key-value store for rate limits, and a location header for Requirement 22.
- **D4. Optional requirements.** Requirements 32 to 34 are optional. Keep or cut each one.

## Glossary

- **Stackyard**: the web app as a whole, made of the client and the AI_Function.
- **Stack**: a document made of a stack script, one or more backgrounds and one or more cards. It is the unit authors save, export and share.
- **Card**: one 512x342-pixel screen of a stack.
- **Background**: a layer shared by a group of cards, with its own parts, picture and script.
- **Part**: a button, field or graphic on a card or background.
- **Object**: a part, card, background or stack. Every object can have a script.
- **Script**: HyperTalk source text attached to an object.
- **Handler**: a block in a script that starts with `on <name>` or `function <name>` and ends with `end <name>`.
- **Message**: a named event, such as `mouseUp` or `openCard`, sent to an object.
- **Message_Path**: the order in which objects receive a message they don't handle: part, card, background, stack, then Stackyard's built-in behavior.
- **Run**: everything that happens from one message Stackyard sends (such as a click) until the last handler it triggers finishes.
- **Interpreter**: Stackyard's HyperTalk engine, made of the Parser, Formatter, Validator and Evaluator.
- **Parser**: turns script text into a syntax tree or a list of syntax errors.
- **Formatter**: turns a syntax tree back into script text with standard indentation.
- **Evaluator**: runs handlers in response to messages.
- **Validator**: checks a whole stack before an author sees it (Requirement 20).
- **Language_Reference**: the list of every supported command, function, property and message, generated from the Interpreter's own definitions.
- **Browse_Mode**: the mode in which stacks run and respond to clicks and keys.
- **Author_Mode**: the mode in which authors add, change and arrange parts, cards and backgrounds.
- **Script_Editor**: the window for reading and editing one object's script.
- **Message_Box**: a one-line window where a person types HyperTalk and runs it at once.
- **Stack_Library**: the list of stacks saved in the browser.
- **Stack_File**: one self-contained HTML file, exported from Stackyard, that holds a stack and the Stack_Player.
- **Stack_Player**: the runtime inside a Stack_File and behind play links. It runs stacks and shows scripts read-only, with no editing tools and no AI.
- **AI_Function**: the one serverless function that holds the AI provider's API key and handles every AI request.
- **AI_Provider**: the interface inside the AI_Function behind which one model vendor sits. The first implementation uses the Gemini API.
- **Generation**: one author request to create or change a stack with AI, including every attempt.
- **Change_Set**: the objects a Generation adds, changes or removes in an existing stack.
- **Judge_Code**: an access code shared only in the private Devpost submission form.
- **Visitor**: anyone who uses the live app without a valid Judge_Code.
- **Free_Tier_Mode**: the AI_Function setting used while the AI provider account is on an unpaid tier.

## Requirements

### Requirement 1: Parse scripts and report syntax errors

**User Story:** As an author, I want mistakes in a script explained in plain words, so that I can fix them without knowing programming jargon.

#### Acceptance Criteria

1. WHEN script text is given to the Parser, THE Parser SHALL return either one syntax tree or a list of one or more syntax errors.
2. THE Parser SHALL treat keywords, command names, variable names and object names without regard to letter case.
3. WHEN the Parser finds a syntax error, THE Parser SHALL report the line, the column and a plain-English message of at most two sentences that says what it expected, such as "Line 3: I expected `end mouseUp` to finish `on mouseUp`."
4. THE Parser SHALL accept comments that start with `--` and lines continued with the `¬` character.
5. IF script text is longer than 30,000 characters, THEN THE Parser SHALL reject it with a message that states the limit.
6. FOR ALL strings of up to 30,000 characters, THE Parser SHALL return a result within 1 second without throwing an exception.

### Requirement 2: Format scripts

**User Story:** As an author, I want scripts indented the way the original tool did it, so that the structure of a script is easy to see.

#### Acceptance Criteria

1. THE Formatter SHALL indent each statement inside a handler, `if` block or `repeat` block by two spaces per level.
2. THE Formatter SHALL keep the author's words, spelling, letter case and comments, changing only the spaces at the start and end of each line.
3. FOR ALL syntax trees the Parser produces, formatting the tree and parsing the result SHALL produce an equivalent syntax tree.
4. FOR ALL scripts that parse without errors, formatting the script twice SHALL produce the same text as formatting it once.
5. WHEN an author runs the Format command on a script that has syntax errors, THE Script_Editor SHALL leave the text unchanged and show the errors.

### Requirement 3: Run handlers, commands and control structures

**User Story:** As an author, I want common HyperTalk to work the way it did in the original, so that the many HyperTalk examples and tutorials from that era still apply.

#### Acceptance Criteria

1. THE Evaluator SHALL run message handlers written as `on <name> [parameters]` ... `end <name>`, and function handlers written as `function <name> [parameters]` ... `end <name>`, where `return` gives a function's result.
2. THE Evaluator SHALL support at least these commands: `put`, `get`, `set`, `go`, `find`, `show`, `hide`, `answer`, `ask`, `beep`, `play`, `visual effect`, `wait`, `add`, `subtract`, `multiply`, `divide`, `send`, `pass`, `exit`, `global`, `return`, `lock screen` and `unlock screen`.
3. THE Evaluator SHALL support `if ... then ... else` in its one-line and block forms, including `else if` chains.
4. THE Evaluator SHALL support `repeat <n> times`, `repeat while <condition>`, `repeat until <condition>`, `repeat with <variable> = <start> to <end>`, `repeat with <variable> = <start> down to <end>` and `repeat forever`, together with `next repeat` and `exit repeat`.
5. THE Evaluator SHALL make each variable local to the handler that uses it, unless the handler declares it with `global`, in which case every handler that declares the same name shares one value while the stack is open.
6. WHEN `get`, `ask` or `answer` finishes, THE Evaluator SHALL put its result into the variable `it`.
7. WHEN a handler calls a command or function defined by an object on the Message_Path, THE Evaluator SHALL run it with the given parameters and SHALL treat parameters that were not passed as empty.
8. IF a statement uses a command that is neither built in nor handled by any object on the Message_Path, THEN THE Evaluator SHALL stop the Run and report "I don't know how to `<command>`" with the object, handler and line.

### Requirement 4: Values, operators and built-in functions

**User Story:** As an author, I want numbers, text and true/false values to behave the way HyperTalk taught people to expect, so that simple math and text checks just work.

#### Acceptance Criteria

1. THE Evaluator SHALL store every value as text and SHALL convert text to a number when an operator or command needs one.
2. THE Evaluator SHALL support the operators `+`, `-`, `*`, `/`, `div`, `mod`, `^`, `&`, `&&`, `=`, `is`, `is not`, `<>`, `<`, `>`, `<=`, `>=`, `and`, `or`, `not`, `contains`, `is in` and `is not in`, with HyperTalk's order of precedence.
3. IF an arithmetic operator or command receives a value that is not a number, THEN THE Evaluator SHALL stop the Run and name the value, such as "I can't do math with `apple` because it isn't a number."
4. IF a script divides by zero, THEN THE Evaluator SHALL stop the Run and report "I can't divide by zero."
5. THE Evaluator SHALL compare text without regard to letter case and SHALL compare two values as numbers when both are numbers.
6. THE Evaluator SHALL support at least these functions and properties: `random`, `round`, `trunc`, `abs`, `min`, `max`, `average`, `length`, `offset`, `the date`, `the time`, `the seconds`, `the ticks`, `the number of <chunks> of <value>`, `the number of cards`, `the number of buttons`, `the number of fields`, `the number of this card`, `the name of <object>`, `the target`, `me` and `the result`.
7. THE Evaluator SHALL show whole numbers without a decimal point and other numbers with at most six digits after the decimal point and no trailing zeros, as HyperTalk's default number format does.

### Requirement 5: Chunk expressions and containers

**User Story:** As an author, I want to read and change parts of text, such as the third word of a field, so that quizzes, lists and inventories are easy to script.

#### Acceptance Criteria

1. THE Evaluator SHALL support the chunk types `char`, `word`, `item` and `line`, chosen by number (`word 3`), range (`char 2 to 5`), ordinal (`first` to `tenth`, `middle`, `last`) or `any`, and nested to any depth, such as `word 2 of line 3 of field "Notes"`.
2. THE Evaluator SHALL treat these as containers: variables, `it`, fields named or numbered on the card or background, and the Message_Box.
3. WHEN `put <value> into|before|after <chunk> of <container>` runs, THE Evaluator SHALL change only that chunk of the container.
4. WHEN a script reads a chunk past the end of a container's text, THE Evaluator SHALL return empty text without an error.
5. THE Evaluator SHALL use a comma as the item delimiter until a script sets `the itemDelimiter` to another single character.
6. FOR ALL texts t and chunk numbers n from 1 to the number of chunks of that type in t, putting a value v that is a single chunk of that type (one character for `char`, no spaces for `word`, no item delimiter for `item`, no line break for `line`) into chunk n and then reading chunk n SHALL return v.
7. FOR ALL texts t, joining items 1 to `the number of items of t` with the item delimiter SHALL return t, except that one trailing delimiter in t may be missing.

### Requirement 6: Message passing

**User Story:** As an author, I want messages to travel from a button up to its card, background and stack, so that one handler can serve many buttons, as in the original.

#### Acceptance Criteria

1. WHEN an object receives a message and has no handler for it, THE Evaluator SHALL send the message to the next object on the Message_Path.
2. WHEN a handler runs `pass <message>`, THE Evaluator SHALL end that handler and send the message on to the next object on the Message_Path.
3. WHEN a message reaches the end of the Message_Path without a handler, THE Evaluator SHALL do nothing more and report no error.
4. THE Stackyard SHALL send `openStack` and `closeStack` when a stack opens and closes; `openBackground` and `closeBackground` when the background changes; `openCard` and `closeCard` when the card changes; `mouseDown`, `mouseUp`, `mouseEnter` and `mouseLeave` for pointer actions on buttons, locked fields and cards; `openField`, `closeField` and `returnInField` while a person edits an unlocked field; and `keyDown`, with the key as a parameter, when a key is pressed outside a field.
5. WHEN `send "<message>" to <object>` runs, THE Evaluator SHALL deliver the message to that object and then along the Message_Path from that object.
6. WHILE a handler runs, THE Evaluator SHALL return the object that first received the message for `the target` and the object whose script is running for `me`.

### Requirement 7: Navigation, find, visual effects, dialogs and sound

**User Story:** As an author, I want the classic ways to move between cards, show transitions, ask questions and make sounds, so that stacks feel alive.

#### Acceptance Criteria

1. THE Evaluator SHALL support `go [to]` with `next card`, `prev card`, `previous card`, `first card`, `last card`, `card <number>`, `card "<name>"` and `card id <id>`, and `go back`, which returns to the card shown before the current one.
2. WHEN `go next card` runs on the last card, THE Evaluator SHALL go to the first card, and WHEN `go prev card` runs on the first card, THE Evaluator SHALL go to the last card.
3. IF `go` names a card that does not exist, THEN THE Evaluator SHALL stay on the current card, set `the result` to "No such card." and continue the Run.
4. WHEN `visual effect <effect> [<speed>]` runs, THE Evaluator SHALL use that effect for the next card change in the same Run, with the effects `dissolve`, `wipe left|right|up|down`, `scroll left|right|up|down`, `barn door open|close`, `iris open|close`, `checkerboard`, `venetian blinds`, `zoom open|close` and `plain`, and the speeds `very fast`, `fast`, `slow` and `very slow`.
5. WHEN `find "<text>"` runs, THE Evaluator SHALL search field text from the current card onward, wrapping to the first card, go to the first card with a match and draw a box around the match; a repeated `find` for the same text SHALL continue after the last match; IF nothing matches, THEN THE Evaluator SHALL set `the result` to "not found".
6. WHEN `answer "<text>" [with "<A>" [or "<B>" [or "<C>"]]]` runs, THE Stackyard SHALL show a dialog with the text and one to three buttons (`OK` by default) and SHALL put the label of the clicked button into `it`.
7. WHEN `ask "<question>" [with "<default>"]` runs, THE Stackyard SHALL show a dialog with a text box and `OK` and `Cancel` buttons; after `OK` it SHALL put the entered text into `it`, and after `Cancel` it SHALL put empty into `it` and "Cancel" into `the result`.
8. WHEN `beep [<n>]` or `play "<sound>"` runs, THE Stackyard SHALL play the beep n times or the named sound from Stackyard's own built-in sounds; IF the sound name is unknown, THEN THE Evaluator SHALL stop the Run and list the available sound names.
9. WHEN `wait <n> [seconds|ticks]` runs, THE Evaluator SHALL pause the Run for that time, where a tick is 1/60 of a second, without freezing the page.
10. WHILE the screen is locked by `lock screen`, THE Stackyard SHALL not redraw the card until `unlock screen [with visual effect <effect>]` runs or the Run ends.

### Requirement 8: Sandbox and runtime limits

**User Story:** As a player, I want any stack, including one written by an AI or sent by a stranger, to be unable to harm my computer or data, so that opening a stack is always safe.

#### Acceptance Criteria

1. THE Evaluator SHALL give scripts access only to the objects of the open stack, the commands and functions in the Language_Reference, the Message_Box, and Stackyard's dialogs and sounds.
2. THE Interpreter SHALL run scripts by evaluating syntax trees and SHALL NOT turn script text into JavaScript, HTML or CSS that the browser executes.
3. THE Language_Reference SHALL contain no command or function that opens web addresses, makes network requests, reads or writes files, or reads other stacks.
4. WHEN text from a script appears in a field, a dialog or the Message_Box, THE Stackyard SHALL display it as plain text, never as HTML.
5. IF one Run executes more than 1,000,000 statements, THEN THE Evaluator SHALL stop the Run and report "This script ran too long, so I stopped it."
6. IF handler calls are nested more than 256 levels deep, THEN THE Evaluator SHALL stop the Run and report "Too much recursion."
7. IF a script tries to create a value longer than 1,000,000 characters, THEN THE Evaluator SHALL stop the Run and state the limit.
8. WHEN a person presses Ctrl+Period or Cmd+Period, or chooses Stop, while a Run is active, THE Evaluator SHALL stop the Run within 250 milliseconds, including while the Run is in a `repeat forever` loop, a `wait` or a dialog.
9. WHILE a Run has been active for more than 500 milliseconds, THE Stackyard SHALL show a busy indicator and SHALL stay responsive to Stop.

### Requirement 9: Language reference

**User Story:** As an author, I want a complete list of what Stackyard understands, with examples, so that I can learn HyperTalk and trust that the AI uses only what works.

#### Acceptance Criteria

1. THE Stackyard SHALL generate the Language_Reference from the same definitions the Parser and Evaluator use for each command, function, property and message.
2. THE Language_Reference SHALL give each entry's name, syntax, a one-sentence plain-English description and at least one example script.
3. FOR ALL entries in the Language_Reference, every example script SHALL parse without errors and run without runtime errors in a test stack.
4. THE Stackyard SHALL show the Language_Reference in the app, searchable by name, and SHALL open the matching entry when an author asks for help on a word in the Script_Editor.
5. THE AI_Function SHALL give the AI_Provider the Language_Reference with every Generation request.
6. IF the copy of the Language_Reference used by the AI_Function differs from the one generated from the current Interpreter definitions, THEN the automated tests SHALL fail.

### Requirement 10: Stack model, saving and the Stack_Library

**User Story:** As an author, I want my stacks saved automatically in my browser, so that I never lose work and never need an account.

#### Acceptance Criteria

1. THE Stackyard SHALL represent a stack as a name and a script; one or more backgrounds, each with a name, script, picture and parts; and one or more cards, each belonging to exactly one background and having a name, script, picture and parts.
2. THE Stackyard SHALL support buttons in the styles transparent, opaque, rectangle, round rectangle, shadow, checkbox and radio button; fields in the styles transparent, opaque, rectangle, shadow and scrolling; and graphics shaped as line, rectangle, round rectangle and oval, with a fill pattern.
3. THE Stackyard SHALL give every object an ID that is unique within its stack and never reused, and SHALL give every part a number that reflects its layer order.
4. THE Stackyard SHALL store separate text on each card for a background field, unless the field's `sharedText` property is true, in which case every card of that background shows the same text.
5. WHEN a stack changes, including text typed into a field in Browse_Mode, THE Stackyard SHALL save it in browser storage within 2 seconds.
6. WHEN the app reloads, THE Stackyard SHALL reopen the last open stack on the card where it was left.
7. THE Stack_Library SHALL list all saved stacks and let an author open, rename, duplicate and delete a stack, asking for confirmation before a delete.
8. IF browser storage is full or unavailable, THEN THE Stackyard SHALL keep the stack in memory, tell the author it is not being saved and offer to export it.
9. THE Stackyard SHALL save stacks in a documented JSON format that includes a format version number, and FOR ALL valid stacks, saving and then loading SHALL produce an equal stack.
10. IF saved stack data fails schema validation or has a newer format version than the app supports, THEN THE Stackyard SHALL refuse to open it, explain why and leave the saved data unchanged.
11. IF a change would make a saved stack larger than 5 MB, THEN THE Stackyard SHALL refuse the change and state the limit.

### Requirement 11: Browse mode

**User Story:** As a player, I want to click, type and move through cards the way stacks always worked, so that a stack feels like a small app.

#### Acceptance Criteria

1. THE Browse_Mode SHALL draw the current card at 512x342 logical pixels, with the background's picture and parts below the card's picture and parts, each layer in part-number order.
2. WHEN a player presses and releases the pointer on a visible, enabled button, THE Browse_Mode SHALL send `mouseDown` on the press and SHALL send `mouseUp` on the release only if the pointer is still over the button.
3. WHEN a player clicks a checkbox or radio button whose `autoHilite` is true, THE Browse_Mode SHALL toggle its `hilite`, and for a radio button SHALL turn off the other radio buttons with the same `family` number.
4. THE Browse_Mode SHALL let players type into unlocked fields and SHALL send click messages for locked fields instead.
5. WHEN no field has keyboard focus and a player presses the left or right arrow key, THE Browse_Mode SHALL go to the previous or next card, unless a `keyDown` handler handles the key.
6. THE Browse_Mode SHALL move keyboard focus through visible buttons and unlocked fields with Tab and Shift+Tab in part-number order, and SHALL activate the focused button with Enter or Space.

### Requirement 12: Message box

**User Story:** As someone learning HyperTalk, I want to type one line and see it run at once, so that I can try things without writing a handler.

#### Acceptance Criteria

1. WHEN a person opens the Message_Box from the menu or its keyboard shortcut (Ctrl+M or Cmd+M where the browser allows it), THE Stackyard SHALL show a one-line text box.
2. WHEN a person presses Enter in the Message_Box, THE Evaluator SHALL run the line as a statement sent from the current card, or, if the line is an expression, SHALL show its value in the Message_Box, such as `4` for `2 + 2`.
3. WHEN `put <value>` runs without `into`, `before` or `after`, THE Evaluator SHALL show the value in the Message_Box.
4. IF the line has a syntax or runtime error, THEN THE Message_Box SHALL show the error in the same plain-English form as Requirements 1 and 16.
5. WHEN a person presses the up or down arrow key in the Message_Box, THE Message_Box SHALL show the previous or next line from a history of the last 50 lines.

### Requirement 13: Author mode for parts, cards and backgrounds

**User Story:** As an author, I want to lay out buttons, fields and shapes and manage cards by hand, so that I can build or adjust a stack without AI.

#### Acceptance Criteria

1. THE Stackyard SHALL switch between Browse_Mode and Author_Mode from the menu bar, the tool palette or a keyboard shortcut.
2. WHILE in Author_Mode, THE Author_Mode SHALL let an author create, select, move, resize, duplicate and delete buttons, fields and graphics, and change their layer order.
3. WHILE a part is selected, THE Author_Mode SHALL move it 1 pixel per arrow-key press, or 8 pixels with Shift held, and SHALL offer keyboard resizing, so that every layout change is possible without a mouse.
4. WHEN an author opens a part's info dialog, THE Author_Mode SHALL let the author edit, where they apply to that part type, its name, style, visibility, enabled state, `autoHilite`, `family`, `showName`, icon, text font, size and style, `lockText` and `sharedText`.
5. THE Author_Mode SHALL let an author add a card that uses the current background, add a card with a new background, and duplicate, rename, delete and reorder cards in a card overview.
6. IF an author tries to delete the only card of a stack, THEN THE Author_Mode SHALL refuse and explain that a stack needs at least one card.
7. WHILE an author edits the background layer, THE Author_Mode SHALL hide the card's parts and picture and show a visible marker that the background is being edited.
8. THE Author_Mode SHALL offer button icons from Stackyard's own set of original 1-bit icons.

### Requirement 14: Card pictures with Atkinson dithering

**User Story:** As an author, I want to put my own photo or drawing on a card in crisp black and white, so that lessons, recipes and adventures can have pictures.

#### Acceptance Criteria

1. WHEN an author imports a PNG, JPEG, GIF or WebP image onto a card or background, THE Stackyard SHALL convert it to a 1-bit picture of at most 512x342 pixels using Atkinson dithering, the error-diffusion method Bill Atkinson designed at Apple in the 1980s.
2. THE Stackyard SHALL show a preview with brightness and contrast controls before the author places the picture.
3. THE Stackyard SHALL convert and store pictures only in the browser and SHALL NOT send pictures to the AI_Function.
4. THE Stackyard SHALL let an author give each picture a text description, which screen readers announce.
5. IF an image file is larger than 10 MB or cannot be decoded, THEN THE Stackyard SHALL reject it and explain why.

### Requirement 15: Script editor and opening scripts in one step

**User Story:** As an author or player, I want to open any object's script in one step, read it and change a word, so that every stack can be understood and changed.

#### Acceptance Criteria

1. WHEN a person Ctrl+Alt+clicks a part in Browse_Mode, or Cmd+Option+clicks on a Mac, THE Stackyard SHALL open that part's script.
2. WHEN a person turns on "Show scripts" from the menu, THE Stackyard SHALL outline every part that has a script, and clicking an outlined part SHALL open its script.
3. THE Author_Mode SHALL let an author open the script of any part, card, background or stack from its info dialog or the menu.
4. THE Script_Editor SHALL show line numbers and SHALL indent the next line automatically when an author presses Enter after a line that opens a block.
5. WHEN an author stops typing for 1 second, THE Script_Editor SHALL mark each syntax error at its location and show its message.
6. WHEN an author saves a script that has syntax errors, THE Script_Editor SHALL save it, warn that the broken handlers will not run, and mark the object as having an error.
7. IF an author closes the Script_Editor with unsaved changes, THEN THE Script_Editor SHALL ask whether to save, discard or keep editing.
8. THE Script_Editor SHALL insert indentation when Tab is pressed and SHALL let keyboard users leave the editor with Esc.
9. WHEN an author saves a script, THE Stackyard SHALL use the new script for the next message the object receives.

### Requirement 16: Script error dialogs

**User Story:** As an author, I want a runtime error to tell me in plain words what went wrong and take me to the line, so that fixing it takes one click.

#### Acceptance Criteria

1. WHEN a runtime error stops a Run, THE Stackyard SHALL show a dialog with a plain-English message, the object (such as `button "Next"`), the handler name and the line number where the error happened.
2. THE error dialog SHALL offer a `Script` button that opens the Script_Editor with the failing line selected, and a `Cancel` button that closes the dialog.
3. FOR ALL error messages the Interpreter can produce, the message SHALL NOT contain "undefined", "null", "NaN", "exception", "stack trace", "TypeError" or other JavaScript terms.

### Requirement 17: Undo and redo

**User Story:** As an author, I want to undo mistakes, including a whole AI change, so that trying things is never risky.

#### Acceptance Criteria

1. THE Stackyard SHALL undo and redo at least the last 50 authoring actions: creating, moving, resizing, deleting and changing parts; adding, deleting, reordering and renaming cards and backgrounds; saving scripts; placing pictures; and applying a Change_Set.
2. THE Stackyard SHALL undo with Ctrl+Z or Cmd+Z, redo with Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y, and offer both in the Edit menu.
3. FOR ALL sequences of authoring actions, undoing every action SHALL return the stack to a state equal to the one before the first action.
4. THE Stackyard SHALL NOT include changes made by running scripts in the undo history.

### Requirement 18: AI creates a stack from a description

**User Story:** As an adult author, I want to describe a small app in plain words and get a working stack, so that I start from something that runs instead of a blank card.

#### Acceptance Criteria

1. WHEN an author submits a description of 10 to 2,000 characters, THE Stackyard SHALL send it to the AI_Function and, once the Validator accepts the result, save it as a new stack and open it in Browse_Mode.
2. THE Stackyard SHALL never overwrite an existing stack with a generated one.
3. WHILE a Generation runs, THE Stackyard SHALL show its current stage, such as "Writing cards", "Checking scripts" or "Pressing every button (attempt 2 of 3)", and a Cancel button.
4. WHEN an author cancels a Generation, THE Stackyard SHALL discard any result and leave every stack unchanged.
5. THE AI_Function SHALL instruct the AI_Provider to write short, plain HyperTalk that a 10-year-old can read, using only the Language_Reference.
6. THE Validator SHALL accept a generated stack only if it has at most 20 cards, at most 25 parts per card, at most 60 lines per script, at most 25 lines per handler and at most 3 levels of nested blocks, and if the first line of every handler is a comment that says in plain words what the handler does.

### Requirement 19: AI changes an open stack

**User Story:** As an adult author, I want to ask for a change in plain words, such as "add a score counter", and see exactly what changed, so that I stay in control of my stack.

#### Acceptance Criteria

1. WHEN an author submits an instruction of 3 to 2,000 characters for the open stack, THE Stackyard SHALL send the instruction and the stack, without its pictures, to the AI_Function and receive a Change_Set.
2. WHEN the Validator accepts the stack with the Change_Set applied, THE Stackyard SHALL apply the Change_Set as one undoable step.
3. WHEN a Change_Set is applied, THE Stackyard SHALL outline the added and changed parts on the current card and list every added, changed and removed object, and selecting a changed script SHALL show the old and new text side by side.
4. FOR ALL stacks and Change_Sets, applying the Change_Set SHALL leave every object it does not name equal to its earlier state.
5. FOR ALL stacks and Change_Sets, applying the Change_Set and then undoing it SHALL produce a stack equal to the original.
6. THE AI_Function SHALL instruct the AI_Provider to keep the text in fields unless the instruction asks to change it, and THE Stackyard SHALL list every field whose text a Change_Set changes.
7. IF the stack without pictures is larger than 200 KB, THEN THE Stackyard SHALL not send it and SHALL suggest a smaller change or editing by hand.

### Requirement 20: AI output is validated before the author sees it

**User Story:** As an author, I want every AI-written script checked and tried before I see it, so that what the AI gives me always runs.

#### Acceptance Criteria

1. THE Validator SHALL check every generated stack, and every stack with a Change_Set applied, before any part of it is shown to the author.
2. THE Validator SHALL reject a stack if any script has a syntax error, if any script uses a command, function or property that is neither in the Language_Reference nor defined by a handler in the stack, or if any literal reference to a card, background, button or field by name, number or ID points to an object that does not exist.
3. THE Validator SHALL test the stack on copies without showing them: it SHALL open the stack, visit every card, and send `mouseUp` to every visible button, each on a fresh copy starting from that button's card, answering dialogs with their first button or default text, skipping waits and applying the limits of Requirement 8; and it SHALL reject the stack if any runtime error occurs.
4. IF the Validator rejects an attempt, THEN THE AI_Function SHALL send the plain-English errors back to the AI_Provider and ask for a corrected result, with at most 3 attempts per Generation.
5. IF the AI_Provider's response is not valid JSON in the expected structure, or is larger than 200 KB, THEN THE AI_Function SHALL count the attempt as failed and describe the problem in the next attempt's request.
6. IF every attempt fails, THEN THE Stackyard SHALL change nothing and tell the author that the AI could not produce a working result, offering to try again or rephrase.
7. THE Validator SHALL run without a browser, so that the AI_Function, the app and the automated tests use the same code and reach the same verdict on the same stack.

### Requirement 21: AI function, provider and configuration

**User Story:** As the builder, I want the AI behind one small server function with its settings in configuration, so that I can change models, tiers or providers without changing code.

#### Acceptance Criteria

1. THE AI_Function SHALL be the only component that holds the AI provider's API key, and SHALL read the key from the host's secret settings.
2. THE AI_Function SHALL call the model vendor only through the AI_Provider interface, and the first AI_Provider implementation SHALL use the Gemini API.
3. THE AI_Function SHALL read the primary and fallback model names from configuration, with the defaults `gemini-3.8-flash` and `gemini-3.5-flash-lite`.
4. WHEN the primary model returns a quota or rate-limit error, THE AI_Function SHALL retry the same attempt once with the fallback model.
5. THE AI_Function SHALL switch between Free_Tier_Mode and paid mode through one configuration setting and the API key, with no code change.
6. THE AI_Function SHALL use the provider's safety filters at their default level or stricter, and WHEN a request or response is blocked, THE Stackyard SHALL show "The AI helper can't help with that. Try describing your stack another way."
7. IF the AI provider does not answer within 60 seconds, THEN THE AI_Function SHALL count the attempt as failed, and THE Stackyard SHALL end every Generation with a result or a clear failure message within 3 minutes.
8. THE AI_Function SHALL reject requests that do not match its input schema, exceed the size limits of Requirements 18 and 19, or come from an origin other than the app's own.
9. THE AI_Function SHALL return only plain-English error messages to the client, without API keys, provider error bodies or other internal details.

### Requirement 22: AI access for adult authors, regions, rate limits and the judge code

**User Story:** As the builder, I want AI use to follow the provider's terms and stay available to judges, so that the entry is compliant and judges are never blocked.

#### Acceptance Criteria

1. THE Stackyard SHALL present the AI co-author as a tool for adult authors and, before the first Generation in a browser, SHALL ask the person to confirm that they are 18 or older.
2. IF the person does not confirm that they are 18 or older, THEN THE Stackyard SHALL hide the AI features in that browser and keep every other feature working.
3. WHERE the AI_Function runs in Free_Tier_Mode, THE Stackyard SHALL tell authors before their first Generation that the AI service may use prompts to improve its products and that they should not enter private information.
4. WHERE the AI_Function runs in Free_Tier_Mode, THE AI_Function SHALL refuse AI requests from the EEA, Switzerland and the UK, based on the host's location data, with a message that explains why and says the rest of Stackyard works.
5. THE AI_Function SHALL limit each Visitor to a configurable number of Generations per day, 10 by default.
6. THE AI_Function SHALL reserve a configurable share of the daily AI budget, 30% by default, for requests with a valid Judge_Code, and SHALL stop serving Visitors when only the reserve is left.
7. WHEN a request includes a valid Judge_Code, THE AI_Function SHALL skip the per-Visitor limit.
8. THE Stackyard SHALL let a person enter a Judge_Code in an "I have an access code" dialog and SHALL keep it for the browser session.
9. THE AI_Function SHALL store only a salted hash of the Judge_Code, compare codes in constant time and accept at most 5 wrong codes per Visitor per hour.
10. WHEN a Visitor reaches a limit, THE Stackyard SHALL say when AI becomes available again and that every other feature keeps working.

### Requirement 23: Privacy and aggregate statistics

**User Story:** As an author, I want my prompts and stacks kept out of storage and logs, so that using the AI helper doesn't cost me my privacy.

#### Acceptance Criteria

1. THE AI_Function SHALL NOT store or log prompt text, instructions, stack content, IP addresses or other personal data.
2. THE AI_Function SHALL identify Visitors for rate limits by a salted one-way hash and SHALL delete each hash within 48 hours.
3. THE AI_Function SHALL keep only daily aggregate counts: Generations started, completed and failed; attempts per Generation; validation failures by type; fallback model uses; safety blocks; and limit refusals.
4. THE Stackyard SHALL show these counts on a public statistics page, including the share of Generations that passed validation on the first attempt.
5. THE Stackyard SHALL load no third-party scripts, trackers, analytics or fonts from other origins.

### Requirement 24: Working without AI

**User Story:** As any user, I want everything except AI generation to work when the AI is unavailable, so that Stackyard is never broken by a quota or an outage.

#### Acceptance Criteria

1. THE Stackyard SHALL keep the Stack_Library, sample stacks, Browse_Mode, Author_Mode, the Script_Editor, the Message_Box, export and import working when the AI_Function is unreachable, out of quota, turned off in configuration or refusing a request under Requirement 22.
2. WHEN AI is unavailable, THE Stackyard SHALL show the reason in place of the AI commands, such as "The AI helper is resting until tomorrow. Everything else works."
3. THE Stackyard SHALL run locally from the repository with no AI key, with the AI features turned off.

### Requirement 25: Export to one HTML file

**User Story:** As an author, I want to export a stack as one file that runs anywhere offline, so that I own it and can give it to anyone, including students, without an account.

#### Acceptance Criteria

1. WHEN an author exports a stack, THE Stackyard SHALL create one HTML file that contains the stack, the Stack_Player, fonts, icons and sounds, named after the stack with characters that are unsafe in file names removed.
2. WHEN the Stack_File is opened from disk in a supported browser with no network connection, THE Stack_Player SHALL run the stack in Browse_Mode with the same behavior as in Stackyard.
3. THE Stack_File SHALL make no network requests and SHALL include a Content-Security-Policy that blocks them.
4. THE Stack_Player SHALL contain no AI features and no address of the AI_Function.
5. THE Stack_Player SHALL let players open any script read-only as in Requirement 15, criteria 1 and 2, and stop a Run as in Requirement 8.
6. WHEN a player chooses "Save a copy", THE Stack_Player SHALL download a new Stack_File that includes the current text of every field.
7. THE Stack_File SHALL include the license notices required by the fonts and other assets it contains.
8. THE Stack_File for a stack of 20 cards without pictures SHALL be smaller than 1 MB.

### Requirement 26: Import

**User Story:** As an author, I want to import a Stack_File back into Stackyard, so that I can keep editing a stack someone gave me.

#### Acceptance Criteria

1. WHEN an author imports a Stack_File, THE Stackyard SHALL read the stack data from the file as text, without running any code or markup in the file.
2. IF the file is larger than 10 MB, contains no stack data, fails schema validation or exceeds the limits of Requirement 10, THEN THE Stackyard SHALL reject it, explain why and change nothing.
3. WHEN an import succeeds, THE Stackyard SHALL save the stack as a new stack in the Stack_Library, adding " copy" to its name if the name is taken.
4. FOR ALL valid stacks, exporting a Stack_File and importing it SHALL produce a stack equal to the original.

### Requirement 27: Sample stacks

**User Story:** As a first-time visitor, I want ready-made stacks to play with and look inside, so that I see what Stackyard can do before I build anything.

#### Acceptance Criteria

1. THE Stackyard SHALL ship at least these sample stacks: "Haunted House", a Kiroween point-and-click adventure of at least 8 cards that uses an inventory, visual effects and sounds; "Planet Flashcards", a quiz with a score counter; "Recipe Box", which uses background fields and `find`; and "Welcome", a short tour that teaches Stackyard and HyperTalk.
2. WHEN a visitor opens a sample stack, THE Stackyard SHALL open the visitor's own copy, so that edits never change the original, and SHALL offer to restore the original.
3. FOR ALL sample stacks, the Validator SHALL accept the stack in the automated tests.
4. THE sample stacks SHALL use only original text, pictures and sounds, and SHALL NOT use the names or content of existing games, such as Myst.
5. THE sample stacks SHALL work on the first visit with no AI and no account.

### Requirement 28: Look and feel

**User Story:** As a visitor, I want Stackyard to look like late-1980s desktop software in crisp black and white, so that the revival feels real and the interface stays calm and readable.

#### Acceptance Criteria

1. THE Stackyard SHALL draw every card, and everything a stack's scripts can show on a card, using only black (#000000) and white (#FFFFFF), with dither patterns for shades of gray, apart from text anti-aliasing added by the browser. The app frame around the cards (menu bar, windows, dialogs, the desk, the status capsule and Pip) MAY use the Stackyard palette defined in `src/app/palette.ts`, and its text SHALL meet WCAG 2.2 AA contrast. (Revised Nov 7, 2026 at the builder's request: a warmer, more premium frame, while the cards stay 1-bit.)
2. THE Stackyard SHALL style its interface after desktop software of the late 1980s: a menu bar, a tool palette, a pattern palette, windows with striped title bars and dialogs with double borders.
3. WHEN the window is large enough, THE Stackyard SHALL scale the card by a whole number (1x, 2x or 3x) with nearest-neighbor scaling, so that pixels stay crisp.
4. THE Stackyard SHALL use only fonts, icons, cursors and sounds that are original to the project or have licenses that allow redistribution and embedding, and the README SHALL list each one with its license.
5. THE Stackyard SHALL NOT use Apple trademarks or assets, including HyperCard or Macintosh as product or feature names, the Apple logo, Apple fonts, Apple icons and the startup chime; it MAY say that it is inspired by HyperCard.

### Requirement 29: Platforms and touch

**User Story:** As a player, I want stacks to work on a phone or tablet, so that students can use them on whatever device they have.

#### Acceptance Criteria

1. THE Stackyard SHALL support the current and previous major versions of Chrome, Edge, Firefox and Safari on desktop.
2. THE Browse_Mode and the Stack_Player SHALL work on current iOS Safari and Android Chrome, scaling the card to fit the screen and treating a tap as a click.
3. WHEN Author_Mode is opened on a touch-only device, THE Stackyard SHALL say that editing works best with a keyboard and mouse, and SHALL still allow editing.
4. THE Language_Reference SHALL note that `mouseEnter` and `mouseLeave` are not sent on touch-only devices.

### Requirement 30: Accessibility

**User Story:** As a person who uses a keyboard, a screen reader or reduced motion, I want to build and play stacks fully, so that Stackyard works for me too.

#### Acceptance Criteria

1. THE Stackyard's own interface SHALL meet WCAG 2.2 level AA, and automated accessibility checks of its main screens SHALL report no serious or critical issues.
2. THE Stackyard SHALL make every feature of Browse_Mode and Author_Mode usable with a keyboard alone.
3. THE Browse_Mode SHALL expose buttons and fields to screen readers with their role and name, and pictures with their text description.
4. WHEN the current card changes, THE Browse_Mode SHALL announce the card's name and number to screen readers.
5. WHERE a person has turned off visual effects in settings, or the system requests reduced motion, THE Stackyard SHALL change cards without visual effects.
6. WHEN a dialog opens, THE Stackyard SHALL move focus into it, keep focus inside it until it closes, and then return focus to where it was.
7. THE Stackyard SHALL show a visible keyboard focus indicator on every focusable element.
8. WHERE a person has turned off sound in settings, THE Stackyard SHALL play no sounds, and scripts SHALL continue as if the sounds had played.

### Requirement 31: Deployment, secrets and availability through judging

**User Story:** As the builder, I want the live app deployed from the public repository and kept running until judging ends, so that judges can always test what the video shows.

#### Acceptance Criteria

1. THE Stackyard SHALL deploy as a static site plus the AI_Function on a free hosting tier, built from the main branch of the public GitHub repository.
2. THE live app SHALL work without installation, sign-up or payment, and the private Devpost form SHALL contain the Judge_Code and short testing steps.
3. THE AI_Function SHALL offer a status check that reports whether AI is available, out of quota or turned off, without revealing secrets, and THE Stackyard SHALL show that status in its AI menu.
4. THE live app and the AI_Function SHALL stay available until at least January 29, 2027, 1:00 PM Pacific Time, and an automated daily check SHALL alert the builder when either one is down.
5. THE automated checks SHALL fail if a secret, such as an API key or the Judge_Code, appears in the repository or in the built client files.
6. THE README SHALL give setup steps that work on Windows, macOS and Linux with the current Node.js LTS release.

### Requirement 32 (optional): Play links

**User Story:** As an author, I want to share a small stack as a link, so that students can open it with one click and no file.

#### Acceptance Criteria

1. WHEN an author creates a play link for a stack whose compressed data fits in 8,000 characters, THE Stackyard SHALL create a link that carries the stack after the `#` in the address, which browsers do not send to the server.
2. WHEN a person opens a play link, THE Stackyard SHALL run the checks of Requirement 26 and then open the stack in the Stack_Player, with no AI features.
3. IF a stack is too large for a play link, THEN THE Stackyard SHALL suggest exporting a Stack_File instead.

### Requirement 33 (optional): Explain this script and Fix it

**User Story:** As an author, I want the AI to explain a script or repair a broken one, so that I learn HyperTalk while I build.

#### Acceptance Criteria

1. WHEN an author chooses "Explain this script" in the Script_Editor, THE Stackyard SHALL show an AI explanation of the script in at most five plain sentences.
2. WHEN an author chooses "Fix it" in a script error dialog, THE Stackyard SHALL request a corrected script from the AI_Function, show it beside the current script only after the Validator accepts the stack with it, and apply it only if the author accepts.
3. THE AI_Function SHALL count these requests against the limits of Requirement 22.

### Requirement 34 (optional): The Kiro write-up as a stack

**User Story:** As a judge, I want to click through how Stackyard was built, inside Stackyard itself, so that the Kiro write-up is easy to follow and shows the product at work.

#### Acceptance Criteria

1. THE Stackyard SHALL ship a sample stack, "How Stackyard Was Built", with one card for each Kiro feature used in the project, summarizing what the feature did and naming the repository files that show it.
2. THE Validator SHALL accept this stack in the automated tests, as for the other sample stacks.

### Requirement 35: Status capsule

**User Story:** As a person using Stackyard, I want one calm place that tells me what is happening right now, so that I always know whether a script is running, the AI is working or my stack is saved.

#### Acceptance Criteria

1. THE Stackyard SHALL show a status capsule that hangs from the middle of the menu bar and never covers the card or the menus.
2. WHILE nothing is happening, THE status capsule SHALL stay small and show the stack name, the card number and the number of cards, and whether the stack is saved.
3. WHILE an AI request runs, THE status capsule SHALL grow and show the request's current step.
4. WHILE a Run has been active for more than 500 milliseconds, THE status capsule SHALL grow and offer a Stop button that stops the Run as in Requirement 8.8.
5. WHEN the card changes, a sound plays, `find` ends, an undo or redo happens, the mode changes, or a script error stops a Run, THE status capsule SHALL show a short message for about 1 to 3 seconds and then return to its small state.
6. WHILE the stack cannot be saved in the browser, THE status capsule SHALL keep a warning visible.
7. THE status capsule SHALL announce AI steps, a running script, errors and save warnings to screen readers, and SHALL NOT repeat card changes, which the card view already announces.
8. WHEN a person activates the small capsule, THE Stackyard SHALL open the card overview.
9. THE status capsule SHALL NOT be named "Dynamic Island" or use any other Apple name, in the app, the code or the documentation.

### Requirement 36: Pip and the illustrations

**User Story:** As a first-time visitor, I want a friendly, polished welcome, so that Stackyard feels like a finished product made with care.

#### Acceptance Criteria

1. THE Stackyard SHALL use Pip, an original pixel-art character (an index card with a face), on the first screen, in the status capsule, while the AI works and in the script error dialog, with moods that match the moment.
2. THE first screen SHALL show an original illustration and one tile per sample stack that opens it in one click.
3. THE Stackyard SHALL draw all characters, icons and illustrations from code or text grids in the repository, with no images from other sources.
4. WHERE the system requests reduced motion, THE Stackyard SHALL not animate Pip, the illustration or the capsule.
