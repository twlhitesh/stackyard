// The Language_Reference: every supported command, function, property and message.
// The app's help window and the AI prompt both read this list, and tests run every example.

import { BUILTIN_NAMES } from "./builtins.js";
import { SOUND_NAMES } from "./host.js";
import { ICON_NAMES } from "../model/icons.js";
import { EFFECTS, SPEEDS } from "./runner.js";

export type RefKind = "command" | "function" | "property" | "message" | "keyword";

export interface RefEntry {
  name: string;
  kind: RefKind;
  syntax: string;
  text: string;
  /** Statements that work inside a handler on a card with field "Notes", button "OK", and cards "Start", "Next", "End". */
  example: string;
}

const e = (name: string, kind: RefKind, syntax: string, text: string, example: string): RefEntry => ({
  name,
  kind,
  syntax,
  text,
  example: kind === "message" ? `${syntax}\n  ${example}\nend ${name}` : example,
});

export const REFERENCE: RefEntry[] = [
  e("put", "command", "put <value> [into|before|after <container>]", "Puts a value into a variable, a field or the message box. Without a place, the value shows in the message box.", 'put "Hello" into field "Notes"'),
  e("get", "command", "get <expression>", "Works out a value and keeps it in the variable `it`.", 'get 2 + 3\nput it into field "Notes"'),
  e("set", "command", "set [the] <property> [of <object>] to <value>", "Changes a property, such as whether a button is visible.", 'set the visible of button "OK" to false'),
  e("go", "command", "go [to] next|prev|first|last card | card <number or name> | back", "Moves to another card.", "go to next card"),
  e("find", "command", "find <text>", "Looks for text in fields, goes to the card that has it, and sets the result to `not found` if there is none.", 'find "hello"'),
  e("show", "command", "show <button|field>", "Makes a button or field visible.", 'show button "OK"'),
  e("hide", "command", "hide <button|field>", "Hides a button or field.", 'hide button "OK"'),
  e("answer", "command", "answer <text> [with <button> [or <button> [or <button>]]]", "Shows a message with up to three buttons. The button the person clicks goes into `it`.", 'answer "Ready?" with "Yes" or "No"\nput it into field "Notes"'),
  e("ask", "command", "ask <question> [with <starting answer>]", "Asks a question. The answer goes into `it`. If the person cancels, `it` is empty and the result is `Cancel`.", 'ask "Your name?" with "Sam"\nput it into field "Notes"'),
  e("beep", "command", "beep [<times>]", "Plays the beep sound.", "beep 2"),
  e("play", "command", `play <sound name>   (${SOUND_NAMES.join(", ")})`, "Plays one of the built-in sounds.", 'play "chime"'),
  e("visual effect", "command", `visual effect <effect> [<speed>]   effects: ${EFFECTS.join(", ")}; speeds: ${SPEEDS.join(", ")}`, "Chooses the transition for the next `go`.", "visual effect dissolve fast\ngo to next card"),
  e("wait", "command", "wait <number> [seconds|ticks] | wait until|while <condition>", "Pauses the script. A tick is 1/60 of a second.", "wait 1 second"),
  e("add", "command", "add <number> to <container>", "Adds to a number kept in a variable or field.", 'put 1 into n\nadd 2 to n\nput n into field "Notes"'),
  e("subtract", "command", "subtract <number> from <container>", "Subtracts from a number kept in a variable or field.", "put 5 into n\nsubtract 2 from n"),
  e("delete", "command", "delete <chunk> of <container>", "Removes part of some text, with its comma or line break, so no gap is left. Good for crossing things off a list.", 'put "milk" & return & "eggs" & return & "tea" into list\ndelete line 2 of list'),
  e("sort", "command", "sort [lines|items of] <container> [ascending|descending] [numeric]", "Puts the lines (or items) of a field or variable in order: by letters, or by number with numeric. Good for scores and lists.", 'put "pear" & return & "apple" into list\nsort lines of list\nput "3,10,2" into scores\nsort items of scores descending numeric'),
  e("push card", "command", "push card   |   pop card", "push card remembers the card you are on; pop card goes back to it later. Good for a Help card that can be opened from anywhere.", 'push card\npop card'),
  e("multiply", "command", "multiply <container> by <number>", "Multiplies a number kept in a variable or field.", "put 5 into n\nmultiply n by 3"),
  e("divide", "command", "divide <container> by <number>", "Divides a number kept in a variable or field.", "put 6 into n\ndivide n by 3"),
  e("send", "command", "send <message> to <object>", "Sends a message, such as mouseUp, to another object so its handler runs.", 'send "openCard" to this card'),
  e("pass", "command", "pass <message>", "Ends this handler and lets the next object up the chain handle the message too.", "pass mouseUp"),
  e("exit", "command", "exit repeat | exit <handler name>", "Leaves a loop, or leaves the handler.", "repeat forever\n  exit repeat\nend repeat"),
  e("global", "command", "global <name>[, <name>...]", "Lets a variable keep its value across handlers. Every handler that names it shares one value.", "global score\nput 0 into score"),
  e("return", "command", "return <value>", "Ends a function and hands back its value.", "return 1"),
  e("lock screen", "command", "lock screen", "Stops the card from redrawing until `unlock screen`.", "lock screen\ngo to next card\nunlock screen"),
  e("unlock screen", "command", "unlock screen [with visual effect <effect>]", "Redraws the card, optionally with a transition.", "lock screen\nunlock screen with visual effect dissolve"),
  e("if", "keyword", "if <condition> then <command> [else <command>]   or   if <condition> then ... [else if ...] [else ...] end if", "Runs commands only when something is true.", 'put 3 into n\nif n > 2 then\n  put "big" into field "Notes"\nelse\n  put "small" into field "Notes"\nend if'),
  e("repeat", "keyword", "repeat <n> times | while <cond> | until <cond> | with <var> = <a> to|down to <b> | forever ... end repeat", "Runs commands again and again.", "repeat with i = 1 to 3\n  put i into last\nend repeat"),
  e("next repeat", "keyword", "next repeat", "Skips to the next turn of the loop.", "repeat 3 times\n  next repeat\nend repeat"),
  e("on", "keyword", "on <message> [<parameters>] ... end <message>", "Starts a handler, the commands that run when a message arrives.", "on mouseUp\n  go to next card\nend mouseUp"),
  e("function", "keyword", "function <name> [<parameters>] ... return <value> ... end <name>", "Starts a function you can call as <name>(<values>).", "function double n\n  return n * 2\nend double"),
  e("random", "function", "random(<n>)", "A random whole number from 1 to n.", "put random(6) into n"),
  e("round", "function", "round(<number>)", "Rounds to the nearest whole number.", "put round(2.6) into n"),
  e("trunc", "function", "trunc(<number>)", "Drops the part after the decimal point.", "put trunc(2.9) into n"),
  e("abs", "function", "abs(<number>)", "The number without its minus sign.", "put abs(-4) into n"),
  e("min", "function", "min(<a>, <b>, ...)", "The smallest of the numbers.", "put min(3, 1, 2) into n"),
  e("max", "function", "max(<a>, <b>, ...)", "The biggest of the numbers.", "put max(3, 1, 2) into n"),
  e("average", "function", "average(<a>, <b>, ...)", "The average of the numbers.", "put average(1, 2, 3) into n"),
  e("sum", "function", "sum(<a>, <b>, ...)", "The total of the numbers.", "put sum(1, 2, 3) into n"),
  e("sqrt", "function", "sqrt(<number>)", "The square root.", "put sqrt(16) into n"),
  e("exp", "function", "exp(<number>)", "e raised to the power of the number.", "put exp(1) into n"),
  e("ln", "function", "ln(<number>)", "The natural logarithm.", "put ln(10) into n"),
  e("sin", "function", "sin(<radians>)", "The sine of an angle.", "put sin(0) into n"),
  e("cos", "function", "cos(<radians>)", "The cosine of an angle.", "put cos(0) into n"),
  e("tan", "function", "tan(<radians>)", "The tangent of an angle.", "put tan(0) into n"),
  e("atan", "function", "atan(<number>)", "The angle whose tangent is the number.", "put atan(1) into n"),
  e("length", "function", "length(<text>)  or  the length of <text>", "How many characters the text has.", 'put length("hello") into n'),
  e("offset", "function", "offset(<small text>, <big text>)", "Where the small text starts inside the big text, or 0 if it is not there.", 'put offset("lo", "hello") into n'),
  e("trim", "function", "trim(<text>)", "The text without spaces at the start and end.", 'put trim("  hi  ") into t'),
  e("lowercase", "function", "lowercase(<text>)", "The text in small letters. (Comparing text already ignores capitals, so you rarely need this.)", 'put lowercase("Hello") into t'),
  e("uppercase", "function", "uppercase(<text>)", "The text in capital letters.", 'put uppercase("Hello") into t'),
  e("format", "function", "format(<number>, <places>)", "The number with exactly this many digits after the point, so prices look right: format(2.1, 2) is 2.10.", 'put format(2.1, 2) into price'),
  e("the date", "function", "the date", "Today's date, such as 11/7/26.", 'put the date into field "Notes"'),
  e("the time", "function", "the time", "The time of day, such as 10:58 AM.", 'put the time into field "Notes"'),
  e("the seconds", "function", "the seconds", "Seconds since 1970. Subtract two of them to time something.", "put the seconds into t"),
  e("the ticks", "function", "the ticks", "Sixtieths of a second since the stack opened.", "put the ticks into t"),
  e("the result", "function", "the result", "Says how the last `go` or `find` turned out. It is empty if all went well.", 'go to card "nowhere"\nput the result into field "Notes"'),
  e("the target", "function", "the target", "The object that first got the message.", 'put the target into field "Notes"'),
  e("there is a", "function", "there is a <object>   |   there is no <object>", "true if that card, button or field exists, so a script can check before it goes there.", 'if there is a card "Help" then go to card "Help"'),
  e("the mouseLoc", "function", "the mouseLoc   |   the mouseH   |   the mouseV   |   the mouse", "Where the pointer is over the card, as x,y in card pixels (mouseH is x, mouseV is y). the mouse is down while the button is held.", "put the mouseH into x\nput the mouseLoc into where"),
  e("the clickLoc", "function", "the clickLoc   |   the clickH   |   the clickV", "Where the last click was, as x,y in card pixels. With is within, one transparent button over a picture can tell which part was clicked.", "put the clickH into x\nput the clickLoc into spot"),
  e("is within", "keyword", "<point> is within <rectangle>   |   <point> is not within <rectangle>", "true if a point (x,y) is inside a rectangle (left,top,right,bottom), such as the rect of a button.", 'if the clickLoc is within "0,0,256,342" then put "left half" into side'),
  e("me", "function", "me", "The object whose script is running.", 'put the name of me into field "Notes"'),
  e("the number of", "function", "the number of cards|buttons|fields|chars|words|items|lines [of <text>]", "Counts things.", 'put the number of cards into field "Notes"'),
  e("chunks", "function", "char|word|item|line <n> [to <m>] of <text>   also first, last, middle, any", "Picks part of some text. Items are separated by commas.", 'put "red,green,blue" into c\nput item 2 of c into field "Notes"'),
  e("operators", "function", "+ - * / div mod ^ & && = <> < > <= >= and or not contains is in", "Math and comparisons. `&` joins text, `&&` joins with a space.", 'put "a" & "b" && "c" into t\nput 7 mod 3 into n'),
  e("itemDelimiter", "property", "the itemDelimiter", "The character that separates items. It starts as a comma.", 'set the itemDelimiter to ";"\nput item 2 of "a;b" into t'),
  e("name", "property", "the name of <object>", "The object's name, such as button \"OK\".", 'put the name of button "OK" into field "Notes"'),
  e("visible", "property", "the visible of <part>", "true or false. Whether you can see the part.", 'set the visible of field "Notes" to true'),
  e("enabled", "property", "the enabled of <button>", "true or false. A button that is not enabled ignores clicks.", 'set the enabled of button "OK" to true'),
  e("hilite", "property", "the hilite of <button>", "true or false. Whether a check box or radio button is on.", 'set the hilite of button "OK" to false'),
  e("icon", "property", `the icon of <button>   (${ICON_NAMES.join(", ")}, or empty)`, "The small black-and-white picture a button shows. Change it quickly to make a character move.", 'set the icon of button "OK" to "pip-wave"'),
  e("textSize", "property", "the textSize of <part>", "The size of the text, from 6 to 48.", 'set the textSize of field "Notes" to 12'),
  e("position", "property", "the left, top, width, height, loc or rect of <part>   (loc is the centre as x, y; rect is left, top, right, bottom)", "Where a part is and how big it is. Change the loc a little at a time, with a wait between, to make something move.", 'set the left of button "OK" to 20\nset the loc of button "OK" to 100, 80\nset the rect of button "OK" to 10, 10, 90, 40'),
  e("mouseUp", "message", "on mouseUp", "Sent when a click finishes on a button, a locked field or a card.", "put 1 into n"),
  e("mouseDown", "message", "on mouseDown", "Sent when the mouse button goes down on a button, a locked field or a card.", "put 1 into n"),
  e("mouseEnter", "message", "on mouseEnter", "Sent when the pointer moves onto a part. Not sent on touch screens.", "put 1 into n"),
  e("mouseLeave", "message", "on mouseLeave", "Sent when the pointer leaves a part. Not sent on touch screens.", "put 1 into n"),
  e("openStack", "message", "on openStack", "Sent when the stack opens.", "put 1 into n"),
  e("closeStack", "message", "on closeStack", "Sent when the stack closes.", "put 1 into n"),
  e("openCard", "message", "on openCard", "Sent when a card appears.", "put 1 into n"),
  e("closeCard", "message", "on closeCard", "Sent when a card is about to go away.", "put 1 into n"),
  e("openBackground", "message", "on openBackground", "Sent when a card of a different background appears.", "put 1 into n"),
  e("closeBackground", "message", "on closeBackground", "Sent when leaving a card for one with a different background.", "put 1 into n"),
  e("keyDown", "message", "on keyDown theKey", "Sent when a key is pressed and no field is being typed in.", "put 1 into n"),
  e("arrowKey", "message", "on arrowKey theKey", "Sent when an arrow key is pressed; theKey is left, right, up or down. If no script handles it, left and right go to the previous and next card. Use it to steer something.", 'put "left" into theKey\nif theKey is "left" then put 1 into n'),
  e("idle", "message", "on idle", "Sent to the card about ten times a second while nothing else is running. Use it to move something a little at a time. Keep it very short.", "put 1 into n"),
  e("openField", "message", "on openField", "Sent when a person starts typing in a field.", "put 1 into n"),
  e("closeField", "message", "on closeField", "Sent when a person finishes typing in a field.", "put 1 into n"),
  e("returnInField", "message", "on returnInField", "Sent when Return is pressed inside a field.", "put 1 into n"),
];

/** Names of built-in functions the Evaluator has but the reference forgot (checked by tests). */
export function missingFunctionEntries(): string[] {
  const names = new Set(REFERENCE.map((r) => r.name.toLowerCase()));
  return BUILTIN_NAMES.filter((n) => !n.startsWith("$") && !names.has(n));
}

/** The Language_Reference as plain text, for the AI prompt. */
export function referenceText(): string {
  return REFERENCE.map((r) => `${r.kind.toUpperCase()} ${r.name}: ${r.syntax}\n  ${r.text}\n  Example:\n${r.example.split("\n").map((l) => "    " + l).join("\n")}`).join("\n");
}
