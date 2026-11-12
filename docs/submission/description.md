# Devpost project story

Paste each section into the matching Devpost field. Text in `[[double brackets]]` is yours to write or fill in; everything
else is drawn from the repository and can be checked there. Numbers are as of Nov 11, 2026; rerun the named command
before you submit and update them.

---

**Tagline (Devpost "elevator pitch", 200 characters max)**

> Describe an app in plain words. An AI builds it as HyperCard-style cards with HyperTalk scripts you can read, change and keep, and every script is run before you see it.

---

## Summary for judges

Stackyard brings back HyperCard's idea for the age of AI app builders: software that the person who asked for it can
read. You describe a small app, such as a spelling quiz, a chore chart or a price list. An AI builds it as a stack of
black-and-white cards whose every script is HyperTalk, the 1987 language that reads like English. Stackyard's own
interpreter then runs it: every script parsed, every name looked up, every button pressed on a hidden copy. Anything
that fails goes back to the AI in plain English, so you only ever receive a stack that ran.

The result is small enough to read. Open any button, change one word, and the app changes with it. Export it as one
HTML file that runs offline, with no account and no AI inside, and give it to a class.

Try it in a minute: open [[LIVE URL]]/stackyard. Pip, the guide, walks you around. Open Lantern Hunt and steer with the
arrow keys, then turn on Reveal scripts and read the seven short handlers that make the game. The AI builds a stack in about a minute (tick the 18+ box first).

Built in Kiro from two specs (the product and an MCP server). An MCP server lets Kiro or any agent build, run and
check stacks with the same interpreter, and Kiro has done so during the build. 42 adversarial MCP cases, the example
stacks and the language checks run with one command; the AI is measured separately (11 of 12 test requests built a
working stack).

---

## Inspiration

[[YOUR WORDS. Why HyperCard, why now, and the moment you decided to build this. The facts below are true and yours to
use or drop.]]

- HyperCard (1987) let teachers, kids and shop owners build their own software from cards, buttons and HyperTalk, a
  language that reads like English. Its creator, Bill Atkinson, died in June 2025.
- Today's AI app builders produce hundreds of lines of React. The person who asked for the app can't read it, so when
  something is wrong they can only ask the AI again.
- The bet: if the AI has to write a language people can read, and its work is checked by running it, people get software
  they can own.

## What it does

**Make an app by describing it.** On the desk, write what you want on the slate ("a times-table quiz for my class
that keeps score") and press Enter. The AI writes the cards, the buttons and the HyperTalk. Stackyard checks the work by
running it, sends any problem back with a plain-English explanation of how to fix it, and allows three attempts. When
the stack arrives, a line says exactly what was checked: how many cards were opened and buttons pressed. It never says
"every button" unless every button was pressed. An image model then draws each card, and Stackyard's own code turns the
picture into 1-bit black and white and places invisible buttons on the objects in it.

**Read every line.** Turn on Reveal scripts and every part with a script is outlined; click one to read it. The script
panel beside the card shows the script of whatever you point at. A typical button:

```
on mouseUp
  -- check this answer
  checkAnswer "12"
end mouseUp
```

The shared `checkAnswer` handler lives once in the stack script, the way HyperCard authors wrote it: a message a button
doesn't handle travels on to its card, its background and the stack.

**Change it.** Edit a word and click again; the change applies at once. Author mode outlines every object (invisible
hotspots over a picture included), shows the selected object's script, and adds buttons, fields, shapes, pictures and
cards. The AI can also change a stack, explain a script in plain words, or fix a script that fails.

**Keep it.** Export saves one HTML file that runs offline in any browser. It blocks all network access and contains no
AI, so it is safe to give to students. A play link carries a small stack inside the link itself.

**Learn it.** On a first visit, Pip walks you around the desk and the stack screen, one real control at a time, and
moves on as you try each one. A five-minute tour stack teaches reading, changing and building a script, and ticks
off tasks as you do them. Eight example stacks show what the language can do: a point-and-click kitchen, an arcade game
steered with the arrow keys, a cartoon, a poem machine, a puzzle, a shop till, the tour, and a stack about how Stackyard
was built.

**Use it from an AI agent.** The Stackyard MCP server gives Kiro, or any agent, 14 tools to list, create, edit, check,
run and export stacks, behind the same interpreter and checker as the app.

## How we built it

**A HyperTalk interpreter, written for this project.** Lexer, parser, and an evaluator that walks the syntax tree.
Script text never becomes JavaScript, and every side effect goes through one small Host interface, so the same code runs
in the browser, in a serverless function, in the exported player and in the MCP server. It follows HyperTalk 2.2 where
it matters to authors: chunk expressions (`the first word of the third line of field "Notes"`), the message path,
objects by name, number and ordinal, `arrowKey` and `idle` for games, `sort`, `delete`, `there is a`, `push card`, visual
effects, sounds, `answer` and `ask`. Every command, function, property and message it knows is in one list with a
working example for each (91 entries). The help window, the checker and the AI's instructions are all made from that
list, so the AI is never told about something the interpreter can't do.

**A checker that runs the stack.** It parses every script, looks up every command and every card, field and button name,
opens every card, and presses every visible button on a throwaway copy: once on its own, then all of them in order, twice,
so state carries over. Cards with `idle` or `arrowKey` handlers get those messages too. Then the AI's own small tests
run ("press Right, the Score field should say 1"). The app, the AI function and the MCP server share this one checker.

**An AI loop measured, not guessed.** A script sends 12 fixed requests (a times-table quiz, a recipe box, a bake sale
price list, a guess-the-number game and others) through the real function and records the pass rate, attempts and
coverage. The first measurement found the writer model's reasoning set too low: on the same four requests, the low
setting passed 1 of 4 and the next one up passed 4 of 4. It also found the model writing 27-line handlers and repeating
the mistake after "the limit is 25"; the feedback now explains how to fix it with HyperTalk's message path, and the
system prompt teaches it up front. Result: 11 of 12 requests built a stack that passed every check.

**Models, chosen by test.** The writer is gpt-5-mini on Azure AI Foundry, with Groq's gpt-oss-120b as the backup. The
illustrator is FLUX.2 on Azure, and gpt-4.1-mini finds the objects in each picture. gpt-oss-120b was tried as the writer
and returned broken JSON on long stacks, so it became the backup. Pictures are dithered to 1 bit by Stackyard's own
Atkinson-dithering code, and a stack works without them.

**The app.** React 19 and Vite. The cards are 512 by 342 pixels and strictly black and white; the warm frame around them
is original pixel art, with Pip as the guide. Every script error a person can see is plain English.

**Spend and safety fences.** The AI key lives only in the server function. Text requests have per-visitor and daily
limits; pictures have a daily and a lifetime dollar cap, so the student credit can't run out during judging. Nothing a
person types is stored: the server keeps counters only, and a visitor is a salted hash.

**Kiro.** Specs first, then steering, hooks, a skill, MCP servers, and parallel workflow tracks. The details are in the
Kiro write-up.

## Challenges we ran into

- **The AI kept failing on one rule.** The checker said "the handler is 27 lines, the limit is 25" and the model sent
  back the same 27 lines, three times. Telling it what was wrong was not enough; telling it how to fix it in HyperTalk's
  own terms (move the shared steps to the stack script) was.
- **A model that names its variable `target`.** `target` is a HyperTalk built-in, and the error the model got ("I can
  only put things into a variable") gave it nothing to act on. The error now names the word and suggests another.
- **The language's own example failed.** `put the first word of the third line of field "hello"` is the sentence every
  HyperTalk introduction quotes, and it did not parse at first: `the` before an ordinal was not understood.
- **Agents are careless users.** An adversarial suite throws path-escaping names, endless loops, runaway text, nonsense
  change sets and 12 simultaneous writes at the MCP server. Reading every answer by hand showed two tests passing for the
  wrong reason, and fixing them exposed a real gap (`repeat 40` without `times`).
- **A layout bug that only showed on smaller laptops.** One CSS rule pulled the script drawer back into the grid on every
  screen up to 1240 pixels wide, squeezing the card's row to 12 pixels. It was found by walking the whole app at the
  builder's own window size.

## Accomplishments that we're proud of

- An AI that has to write a language a child can read, and is checked by running what it wrote.
- A HyperTalk interpreter that runs the language's best-known sentence, and an arcade game in seven short handlers.
- One checker shared by the app, the AI function and the MCP server, so all three agree on what "works" means.
- An MCP server that held up to 42 hostile cases without a crash, a lost write, or a file written outside its folder.
- Pip's walkthrough, which teaches the screen with the real controls instead of screenshots.

## What we learned

- Feedback to a model has to say how to fix a problem, in the terms of the language it is writing.
- The checker is the product. Every improvement to the AI's success rate came from a sharper check or a clearer error.
- Measure before tuning. One evaluation run overturned a setting chosen for speed.
- A test that passes for the wrong reason is worse than no test; read the output.

## What's next for Stackyard

- Fewer AI retries: 4 of 12 requests pass on the first attempt today, and every retry costs about 25 seconds.
- The rest of HyperTalk that authors use: `mark` and `find` across cards, and pointer actions in the checker so
  click-and-drag games are tested the way arrow-key games are.
- Tracing every build in Langfuse, then running prompt changes as experiments against the 12-request set.
- A shared gallery of stacks made by teachers, each one a single file anyone can open and read.

---

## Built with (Devpost tags)

typescript, react, vite, hypertalk, model-context-protocol, azure-ai-foundry, groq, flux, vercel, upstash-redis, langfuse, kiro
