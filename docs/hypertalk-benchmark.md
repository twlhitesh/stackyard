# Stackyard against HyperTalk

The benchmark is Kyle Wheeler's *HyperTalk: The Language for the Rest of Us* (2004), whose appendix reproduces the
HyperTalk 2.2 grammar from *HyperTalk 2.2: The Book* (Winkler, Kamins and DeVoto, 1994). Measured on 2026-11-11.

## What HyperTalk got right, and where Stackyard stands

| HyperTalk idea (from the paper) | Stackyard | Evidence |
| --- | --- | --- |
| Reads like English: `put the first word of the third line of field "hello" into field "goodbye"` | Yes. This exact sentence failed before today (`the` before an ordinal was not understood); it now parses and runs | `scripts/check-language.ts`, `scripts/check-mcp.mjs` |
| Untyped values: `ask "...?"` then `put it * it into field "Answer"` | Yes | `check-language.ts` |
| Message passing: a message an object doesn't handle travels to its card, background and stack | Yes, and now taught to the AI as the way to keep handlers short (one shared `checkAnswer` in the stack script) | `check-mcp.mjs` presses a button whose handler lives in the stack script |
| Five object kinds (button, field, card, background, stack), each with a script | Yes | `src/model/types.ts` |
| Objects addressed by name, number, id and ordinal (`the second button`, `the last card`) | Yes | `check-language.ts` |
| Chunks: char, word, item, line, with ranges (`word 2 to 4 of x`) | Yes | `check-language.ts` |
| Visual effects between cards (dissolve, wipe, iris, barn door, ...) | Yes | `reference.ts` |
| Moving objects (`set the loc of button "Ball" to 100,50`), the basis of HyperCard games | Yes, with `arrowKey`, `idle` and `is within`; see the Lantern Hunt sample | `check-mcp.mjs` moves a button and reads it back |
| A large built-in vocabulary | Partly: 91 reference entries (commands, functions, properties, messages), every one with a working example | `reference.ts` |
| Readable by non-programmers, made by them | The product's premise: the AI writes, the person reads and edits | `docs/eval/` |

## The gap, measured

43 phrases from the paper's grammar were run through the parser. "Parses" is not "supported": an unknown command such
as `delete` parses as a call to a handler of that name, and the checker then refuses it. `reference.ts` is the list of
what really works (it is also what the AI is told it may use).

Added on 2026-11-11, each with a `reference.ts` entry (so the AI may use it), a phrase in `check-language.ts`, and a
runtime assertion in `check-mcp.mjs`:

| For | Added | Proof |
| --- | --- | --- |
| Inventories, checklists, high scores | `delete <chunk>` (takes its comma or line break too), `sort [lines\|items] of <container> [ascending\|descending] [numeric]` | `delete line 2` of milk/eggs/tea gives milk/tea; `sort items descending numeric` of 3,10,2,x gives 10,3,2,x |
| Games and toys | `arrowKey` and `idle` messages (sent by the app; the checker sends them too), `the mouseLoc`/`mouseH`/`mouseV`/`mouse`, `the clickLoc`/`clickH`/`clickV`, `is [not] within`, `set the loc`/`rect` to a bare list | A handler steers a part 20 pixels with two arrow presses; a broken `idle` handler is caught by `validate_stack`; the new sample **Lantern Hunt** was played to the end in a browser |
| Safer navigation | `there is a`/`there is no`, `push card`/`pop card` | `there is a card "Done"` is true, `there is a button "Nope"` is false; `push`, go elsewhere, `pop` comes back |
| The grammar's own forms | `repeat 3` and `repeat for 3 times` (`times` was required), `the number of lines in x` | `check-language.ts` |

Still missing:

| For | Missing | Value |
| --- | --- | --- |
| Lists of cards | `mark` / `unmark`, `find ... in field`, `show all cards` | Medium |
| Text input | `ask password`, `convert` dates | Low |
| Painting and automation | `choose tool`, `drag`, `click at`, `play` with notes | Low for authors; `click at` and `drag` would let the checker test pointer games |

Left out on purpose: `do` and `value()` (they run text as script, which is hard to keep readable and safe), files,
menus and XCMDs (a stack runs sandboxed, with no access to the page, the network or storage).

## Next

1. `click at` and `drag` in the checker, so pointer games are tested the way arrow-key games now are.
2. `mark` and `find ... in field`, for card-list stacks (a class register, a recipe index).

Each new word reaches the AI automatically, because the prompt's language reference is generated from the same list
the interpreter and the checker use.
