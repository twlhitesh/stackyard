// /about: the whole project on one page, for a judge, a reviewer, or the builder coming back to it after a while.
// What it is for, how each part works and connects, how Kiro was used, and what is proven and what is not.
// Numbers here are dated and come from commands that can be run again (named next to them).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { navigate, preloadApp } from "./route";
import { Pip } from "./Sprite";

const SECTIONS: [id: string, title: string][] = [
  ["idea", "The idea"],
  ["who", "Who it is for"],
  ["use", "What you can do"],
  ["hypertalk", "HyperTalk, the language"],
  ["ai", "How the AI builds a stack"],
  ["parts", "The parts, and how they connect"],
  ["mcp", "Stackyard for AI agents (MCP)"],
  ["kiro", "Built with Kiro"],
  ["proof", "How we know it works"],
  ["safety", "Privacy and safety"],
  ["status", "Where it stands"],
];

function Code({ children }: { children: string }) {
  return <pre className="about-code" tabIndex={0}>{children}</pre>;
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="about-sec" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      {children}
    </section>
  );
}

export default function About() {
  const main = useRef<HTMLElement>(null);
  const [on, setOn] = useState("idea");

  // the contents list follows what is being read
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const io = new IntersectionObserver((es) => {
      const seen = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (seen) setOn(seen.target.id);
    }, { root, rootMargin: "0px 0px -65% 0px" });
    root.querySelectorAll(".about-sec").forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  const go = (id: string) => main.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

  return (
    <>
      <nav className="sitebar" aria-label="Site">
        <div className="sitebar-links">
          <button className="sitelink" onClick={() => navigate("/")}>
            <span aria-hidden="true">←</span> Home
          </button>
        </div>
        <button className="site-cta" onClick={() => navigate("/stackyard")} onPointerEnter={preloadApp} onFocus={preloadApp}>
          <span className="cta-long">Enter Stackyard</span>
          <span className="cta-short" aria-hidden="true">Enter</span>
        </button>
      </nav>
      <main className="about" ref={main} aria-labelledby="about-title">
        <div className="about-grid">
          <aside className="about-toc" aria-label="On this page">
            <p className="about-toc-head">On this page</p>
            <ol>
              {SECTIONS.map(([id, title]) => (
                <li key={id}>
                  <button className={on === id ? "on" : ""} aria-current={on === id ? "location" : undefined} onClick={() => go(id)}>{title}</button>
                </li>
              ))}
            </ol>
          </aside>

          <article className="about-body">
            <header className="about-head">
              <p className="about-kicker">How Stackyard works</p>
              <h1 id="about-title">The whole project, on one page</h1>
              <p className="about-lede">
                What Stackyard is for, how each part works, how the parts talk to each other, and what has been proven so far.
                Written for a judge with five minutes, a reviewer reading the code, and the builder coming back to it after a week away.
              </p>
              <div className="about-short">
                <Pip mood="wave" scale={3} />
                <p>
                  <strong>In one breath:</strong> you describe a small app in plain words. An AI builds it as a stack of black-and-white cards, and every
                  script is HyperTalk, a language from 1987 that reads like English. Before you see it, Stackyard's own interpreter runs every script and
                  presses every button. So you get an app you can read, change one word of, and keep as a single file.
                </p>
              </div>
            </header>

            <Section id="idea" title="The idea">
              <p>
                In 1987 HyperCard showed something the software world forgot: people who don't program will build their own software if the language is
                one they can read. Teachers made quizzes. Shop owners made price lists. Kids made games. The scripts looked like this:
              </p>
              <Code>{'on mouseUp\n  -- add one to the score\n  add 1 to score\n  put "Score:" && score into field "Score"\nend mouseUp'}</Code>
              <p>
                Today's AI app builders make the opposite trade. They hand you hundreds of lines of React that only a developer can fix. When something is
                wrong, you are stuck asking the AI again and hoping.
              </p>
              <p>
                Stackyard puts the two ideas together. The AI does the writing, but it has to write HyperTalk, and only the parts of HyperTalk that
                Stackyard's interpreter really runs. Then Stackyard checks its work by running it. The result is small enough to read, and it belongs to you.
              </p>
              <p className="about-note">
                HyperCard's creator, Bill Atkinson, died in June 2025. Stackyard is made in that spirit. It is inspired by HyperCard and is not connected to Apple.
              </p>
            </Section>

            <Section id="who" title="Who it is for">
              <ul className="about-list">
                <li><strong>Authors are adults:</strong> teachers, parents, hobbyists and small shop owners who want software they can read, change and keep. A spelling quiz for Friday. A chore chart. A recipe box. A price list.</li>
                <li><strong>Players can be any age:</strong> the students and children the stacks are made for. They get a stack as one file or a play link, and neither contains any AI.</li>
              </ul>
            </Section>

            <Section id="use" title="What you can do">
              <ul className="about-list">
                <li><strong>The desk.</strong> Every stack is a disc. Put one in the drive (drag it, or click it) and its cards appear. On a first visit, Pip walks you around the desk and the stack screen.</li>
                <li><strong>Play.</strong> Click buttons, go from card to card, type into fields. Eight example stacks come with it: a guided tour, a midnight kitchen to explore, an arcade game, a cartoon, a poem machine, a puzzle, a shop till, and the story of how Stackyard was built.</li>
                <li><strong>Read.</strong> Turn on Reveal scripts and click anything to read its script. The script panel beside the card shows the script of whatever you point at.</li>
                <li><strong>Change.</strong> Edit a word in a script and click again. It applies at once. Author mode adds buttons, fields, shapes, pictures and cards, outlines every object (even invisible ones over a picture), and shows the selected object's script.</li>
                <li><strong>Make one with the AI.</strong> Write what you want on the slate and press Enter. You can also ask the AI to change a stack, explain a script, or fix one that fails.</li>
                <li><strong>Keep it.</strong> Export makes one HTML file that runs offline in any browser, with no account and no AI. A play link carries a small stack inside the link itself.</li>
              </ul>
            </Section>

            <Section id="hypertalk" title="HyperTalk, the language">
              <p>
                Stackyard has its own HyperTalk interpreter, written for this project. Scripts are parsed into a tree and the tree is walked. Script text is
                never turned into JavaScript, so a script can only do what the language allows. There are limits on time, depth and size, and Stop works.
              </p>
              <p>What HyperTalk is known for, and Stackyard does:</p>
              <ul className="about-list">
                <li><strong>English-like chunks:</strong> <code>put the first word of the third line of field "Notes" into x</code></li>
                <li><strong>The message path:</strong> a click a button does not handle goes on to its card, its background, then the stack. One handler in the stack script can serve every card.</li>
                <li><strong>Objects by name, number or order:</strong> <code>the second button</code>, <code>the last card</code>, <code>button "Next"</code></li>
                <li><strong>Things that move:</strong> <code>on arrowKey</code>, <code>on idle</code>, <code>set the loc of button "Ball" to 100, 50</code>, <code>if the clickLoc is within the rect of button "Door"</code></li>
                <li><strong>Lists:</strong> <code>sort lines of field "Scores" descending numeric</code>, <code>delete line 2 of field "List"</code></li>
                <li><strong>Cards, sounds and transitions:</strong> <code>visual effect dissolve</code>, <code>play "chime"</code>, <code>push card</code> and <code>pop card</code>, <code>answer</code> and <code>ask</code></li>
              </ul>
              <p>
                Every command, function, property and message Stackyard knows is in one list, the Language_Reference, with a working example for each
                (91 entries on Nov 11, 2026). The help window, the checker and the AI's instructions are all made from that same list, so the AI is never told
                about anything the interpreter can't do. What is still missing compared with HyperTalk 2.2 is written down in the repository
                (docs/hypertalk-benchmark.md).
              </p>
            </Section>

            <Section id="ai" title="How the AI builds a stack">
              <ol className="about-steps">
                <li><strong>You describe it.</strong> The request goes to Stackyard's server function. The AI key lives there and nowhere else.</li>
                <li><strong>The writer drafts it.</strong> A language model (gpt-5-mini on Azure AI Foundry, with Groq as a backup) writes the stack as JSON: cards, buttons, fields and HyperTalk scripts, plus one or two small tests of its own.</li>
                <li><strong>Small slips are mended.</strong> A missing comment line or a list of globals without commas is fixed in code, without asking the model again.</li>
                <li><strong>Stackyard checks it by running it.</strong> Every script is parsed, every command and name is looked up, every card is opened, and every visible button is pressed on a hidden copy: on its own, then all in order, twice. Arrow keys and idle time are sent to cards that use them. Then the AI's own tests run.</li>
                <li><strong>Problems go back in plain English,</strong> with how to fix them, and the model tries again, up to three attempts.</li>
                <li><strong>You get a stack that ran,</strong> with a line saying exactly how much was checked. It never says "every button" unless every button was pressed.</li>
                <li><strong>Pictures come after.</strong> An image model (FLUX.2 on Azure) draws each card. Stackyard's own code turns the picture into 1-bit black and white (Atkinson dithering), and a vision model finds where the clickable objects are, so invisible buttons can be moved onto them. Pictures never change a script, and a stack works without them.</li>
              </ol>
              <p>
                <strong>How well it works, measured on Nov 11, 2026</strong> with 12 fixed requests through the real function (the command <code>npm run eval:ai</code>):
                11 of 12 built a stack that passed every check, with every button pressed. Only 4 of 12 passed on the first attempt, and a build took about
                a minute on average. Raising the first-attempt rate is the main open job on the AI.
              </p>
            </Section>

            <Section id="parts" title="The parts, and how they connect">
              <div className="about-arch" role="img" aria-label="The browser app, exported files and the MCP server all use the same interpreter and checker. Only the AI function talks to the AI models.">
                <div className="arch-row">
                  <div className="arch-box"><b>The app</b><span>website, desk, stack screen, editor</span></div>
                  <div className="arch-box"><b>Exported file</b><span>read-only player, no network</span></div>
                  <div className="arch-box"><b>MCP server</b><span>for AI agents such as Kiro</span></div>
                </div>
                <div className="arch-join" aria-hidden="true">all three use</div>
                <div className="arch-row">
                  <div className="arch-box core"><b>Interpreter</b><span>reads and runs HyperTalk</span></div>
                  <div className="arch-box core"><b>Checker</b><span>parses, looks up, presses every button</span></div>
                  <div className="arch-box core"><b>Stack model</b><span>cards, parts, pictures, schema</span></div>
                </div>
                <div className="arch-join" aria-hidden="true">the app asks</div>
                <div className="arch-row">
                  <div className="arch-box"><b>AI function</b><span>limits, retries, the same checker</span></div>
                  <div className="arch-box ext"><b>AI models</b><span>writer, illustrator, eye</span></div>
                </div>
              </div>
              <ul className="about-list about-files">
                <li><code>src/interpreter/</code> the HyperTalk lexer, parser and evaluator. No DOM: anything with side effects goes through one small Host interface, so the same code runs in a browser, a server function and an MCP server.</li>
                <li><code>src/validator/</code> the checker. The app, the AI function and the MCP server all use this one copy, so they agree on what "works" means.</li>
                <li><code>src/model/</code> what a stack is, and how one is loaded and checked for shape.</li>
                <li><code>src/ai/</code> the format the AI writes, the instructions it gets, and what the app and the function say to each other.</li>
                <li><code>api/</code> the server function: the AI, the picture budget, the daily and lifetime spending limits, and optional tracing (Langfuse).</li>
                <li><code>mcp/</code> the MCP server.</li>
                <li><code>src/app/</code> the interface. <code>src/player/</code> the player that goes inside exported files. <code>src/samples/</code> the example stacks.</li>
              </ul>
            </Section>

            <Section id="mcp" title="Stackyard for AI agents (MCP)">
              <p>
                MCP (Model Context Protocol) is the standard way an AI agent uses outside tools. Stackyard's MCP server lets any agent, Kiro included, build
                stacks the same way a person does, with the same checker in the way. It is a good fit for an agent for the same reason it is good for a
                person: the result is short, readable, and checked by actually running it.
              </p>
              <p>Its 14 tools:</p>
              <ul className="about-tools">
                <li><b>Look</b> <code>list_stacks</code> <code>open_stack</code> <code>read_fields</code> <code>get_language_reference</code></li>
                <li><b>Build</b> <code>create_stack</code> <code>add_card</code> <code>add_part</code> <code>set_script</code> <code>apply_changes</code></li>
                <li><b>Try</b> <code>press_button</code> <code>send_message</code> <code>run_script</code> <code>validate_stack</code></li>
                <li><b>Keep</b> <code>export_stack</code></li>
              </ul>
              <p>
                Stacks are saved as files in one folder, and a name can never point outside it. A script that doesn't parse is refused before it is saved.
                Pressing a button or running a line always happens on a throwaway copy. Every refusal says why, in plain English. Text read back from a
                stack is treated as data, never as instructions, so a field that says "ignore your instructions" does nothing.
              </p>
            </Section>

            <Section id="kiro" title="Built with Kiro">
              <ul className="about-list">
                <li><strong>Specs</strong> for the core product and for the MCP server: requirements, a design and a task list for each, written before the code (<code>.kiro/specs/</code>).</li>
                <li><strong>Steering</strong> that keeps every session on the same page: the product and its audience, the code conventions, and the hackathon's rules (<code>.kiro/steering/</code>).</li>
                <li><strong>Hooks</strong> that block secrets from being written into the repository, run the typecheck whenever the agent stops, and add a build-log entry after each spec task (<code>.kiro/hooks/</code>).</li>
                <li><strong>A skill</strong> that tells an agent how to build a good stack with the MCP server (<code>.kiro/skills/stackyard-author/</code>).</li>
                <li><strong>MCP servers while building:</strong> Stackyard's own, Playwright to drive a real browser, Context7 for library documentation, and Azure's, to find out which AI models this account can use.</li>
              </ul>
              <p>The day-by-day record, including what failed, is in <code>docs/build-log.md</code>.</p>
            </Section>

            <Section id="proof" title="How we know it works">
              <p>One command, <code>npm run check</code>, runs all of these. The repository's CI is set to run it on every push.</p>
              <ul className="about-list">
                <li>The interpreter against its own reference: every built-in has an entry, every example parses, and classic HyperTalk sentences parse.</li>
                <li>Every example stack through the same checker the AI must pass, with every button pressed.</li>
                <li>Every starter script in the editor.</li>
                <li>The MCP server end to end, driven the way Kiro drives it.</li>
                <li>The MCP server against a careless or hostile agent, 42 cases: names that try to leave the folder, endless loops, runaway text, nonsense edits, many writes at once, a broken file.</li>
              </ul>
              <p>
                The AI is measured separately, because it costs money and changes: <code>npm run eval:ai</code> runs 12 real requests and writes the
                result to <code>docs/eval/</code>.
              </p>
            </Section>

            <Section id="safety" title="Privacy and safety">
              <ul className="about-list">
                <li><strong>Scripts are sandboxed.</strong> They can't reach the page, the network or your files, only the stack's own cards and fields.</li>
                <li><strong>Nothing you type to the AI is stored.</strong> The server keeps daily counters only. A visitor is a salted hash, never an address.</li>
                <li><strong>The AI is for adults.</strong> Both AI vendors require users to be 18 or older, so the AI asks first, and nothing made for players contains AI.</li>
                <li><strong>Exported files are closed.</strong> They block all network access, so a shared stack can't call home.</li>
                <li><strong>Spending has a fence.</strong> Pictures have a daily and a lifetime dollar limit, so the AI credit can't run out by surprise.</li>
              </ul>
            </Section>

            <Section id="status" title="Where it stands">
              <p className="about-dated">As of Nov 11, 2026.</p>
              <ul className="about-list">
                <li><strong>Works and checked:</strong> the interpreter, the checker, the example stacks, editing, export, the MCP server, and the AI (11 of 12 test requests).</li>
                <li><strong>Not yet done:</strong> a live public copy, the demo video, tracing connected to a real Langfuse project, testing on real phones and with a screen reader.</li>
                <li><strong>Next:</strong> fewer AI retries, and the HyperTalk commands still missing (<code>mark</code>, <code>find in field</code>, pointer actions in the checker).</li>
              </ul>
              <p>Built for Kiroween 2026, in the Resurrection category. Open source under the MIT licence.</p>
              <div className="about-ctas">
                <button className="push default" onClick={() => navigate("/stackyard")}>Enter Stackyard</button>
                <button className="push" onClick={() => navigate("/stackyard?tour=1")}>Take the guided tour</button>
              </div>
            </Section>
          </article>
        </div>
      </main>
    </>
  );
}
