// The Stackyard tour: a real stack. Every animation in it is a few lines of HyperTalk you can open.
// The tour coach (src/app/Tour.tsx) walks beside it and checks each task.

import { TOUR_NAME } from "./catalog";
import type { CardApi } from "./builder";
import { build } from "./builder";
import { Bitmap, stars } from "./bitmap";
import type { Picture } from "../model/types";
import deskArt from "./art/tour-desk.json";
import gardenArt from "./art/tour-garden.json";
import meadowArt from "./art/tour-meadow.json";
import stageArt from "./art/tour-stage.json";

// engraved pictures drawn by Stackyard's own art pipeline (scripts/sample-art.ts); the top half is left empty for text
const art = (a: unknown) => (a as { picture: Picture }).picture;
const GARDEN = art(gardenArt), DESK = art(deskArt), MEADOW = art(meadowArt), STAGE = art(stageArt);

const lines = (...l: string[]) => l.join("\n");

/** A transparent button that shows only an icon: how characters live on cards. */
function sprite(c: CardApi, name: string, icon: string, x: number, y: number, size: number, script = ""): CardApi {
  c.button(name, x, y, size, size, script, "transparent", false);
  const b = c.card.parts[c.card.parts.length - 1]!;
  if (b.kind === "button") b.icon = icon;
  return c;
}

/** The tour's night yard: stars, a crescent moon, a fence and a lantern on a dotted lawn. */
function stage(seed: number, ground = 238, o: { fence?: boolean; lantern?: boolean } = {}): ReturnType<Bitmap["toPicture"]> {
  const b = new Bitmap();
  stars(b, 34, seed, ground - 60);
  // crescent moon in the top right corner
  b.disc(478, 30, 15).disc(485, 24, 13, 4, 0);
  // the lawn: a solid edge, then sparse dots that thin out
  b.rect(0, ground, 512, 2).rect(0, ground + 2, 512, 342 - ground - 2, 1);
  // tufts of grass
  for (let x = 6; x < 512; x += 23) {
    b.set(x, ground - 1);
    b.set(x + 2, ground - 2);
    b.set(x + 4, ground - 1);
  }
  if (o.fence !== false) {
    for (let x = 8; x <= 92; x += 14) b.rect(x, ground - 30, 4, 30).poly([[x - 1, ground - 30], [x + 2, ground - 35], [x + 5, ground - 30]]);
    b.rect(4, ground - 22, 96, 3).rect(4, ground - 10, 96, 3);
  }
  if (o.lantern) {
    b.rect(478, ground - 70, 4, 70).rect(468, ground - 84, 24, 3).frame(470, ground - 82, 20, 18, 2).rect(473, ground - 79, 14, 12, 2);
  }
  return b.toPicture("A night yard with stars, a crescent moon, a fence and a dotted lawn");
}

const title = (c: CardApi, text: string) => c.field("Title", 24, 18, 464, 34, text, { style: "transparent", size: 24 });
const body = (c: CardApi, text: string, y = 58, h = 60, w = 464) => c.field("Body", 24, y, w, h, text, { style: "transparent", size: 14 });

export { TOUR_NAME };

export function tourStack() {
  const s = build(TOUR_NAME);

  const hello = s.card("Hello").picture(GARDEN);
  title(hello, "Hi, I'm Pip.");
  body(hello, "I live in stacks of cards. Every card is a screen with buttons and text. Click the button and I'll say hello.", 58, 80, 320);
  sprite(hello, "Pip", "pip", 208, 128, 96, lines("on mouseUp", "  -- Pip giggles when you poke him", '  play "boing"', "end mouseUp"));
  hello.button("Say hello", 196, 236, 120, 30, lines("on mouseUp", "  -- wave, then say hello", '  set the icon of button "Pip" to "pip-wave"', '  answer "Hello! I\'m a button, and this is my script talking."', '  set the icon of button "Pip" to "pip"', "end mouseUp"));

  const read = s.card("Read it").picture(DESK);
  title(read, "Every button has a script");
  body(read, "A script is a few lines of HyperTalk, which reads like English. Point at Greet me and its script appears in the Script panel. Press Edit script to open it.");
  sprite(read, "Pip", "pip", 60, 148, 88);
  read.button("Greet me", 236, 176, 140, 34, lines("on mouseUp", "  -- say hello to whoever clicks", '  answer "Hello there!"', "end mouseUp"));

  const change = s.card("Change it").picture(DESK);
  title(change, "Change one word");
  body(change, "Open the script of Greet me, change the words inside the quotes, press Save, and click it again.");
  sprite(change, "Pip", "pip-wave", 60, 148, 88);
  change.button("Greet me", 236, 176, 140, 34, lines("on mouseUp", "  -- say hello to whoever clicks", '  answer "Hello there!"', "end mouseUp"));

  const loops = s.card("Make it move").picture(MEADOW);
  title(loops, "Scripts can move things");
  body(loops, "These buttons animate Pip with a loop: change the picture, move a little, wait, again.", 58, 40);
  sprite(loops, "Pip", "pip", 60, 172, 64);
  loops.button("Jump", 300, 120, 90, 30, lines("on mouseUp", "  -- make Pip jump three times", "  repeat 3 times", '    set the icon of button "Pip" to "pip-cheer"', '    set the top of button "Pip" to 112', "    wait 5 ticks", '    set the icon of button "Pip" to "pip"', '    set the top of button "Pip" to 172', "    wait 5 ticks", "  end repeat", "end mouseUp"));
  loops.button("Walk", 400, 120, 90, 30, lines("on mouseUp", "  -- walk Pip across the card and back", "  repeat with step = 1 to 12", '    if step mod 2 = 0 then set the icon of button "Pip" to "pip-walk1"', '    else set the icon of button "Pip" to "pip-walk2"', '    set the left of button "Pip" to 60 + step * 28', "    wait 3 ticks", "  end repeat", '  set the icon of button "Pip" to "pip"', '  set the left of button "Pip" to 60', "end mouseUp"));

  const fx = s.card("Effects").picture(STAGE);
  title(fx, "Cards and transitions");
  body(fx, "A stack is a pile of cards, and visual effect picks how the next one appears. Try two of them.");
  const effect = (label: string, words: string, x: number) =>
    fx.button(label, x, 150, 100, 30, lines("on mouseUp", `  -- show the next card with ${words}`, `  visual effect ${words}`, "  go to next card", "end mouseUp"));
  effect("Dissolve", "dissolve slow", 30);
  effect("Iris", "iris open", 142);
  effect("Wipe", "wipe left", 254);
  effect("Push", "scroll left", 366);

  const arrived = s.card("Arrived").picture(GARDEN);
  title(arrived, "You arrived on a new card");
  body(arrived, "Go back with a different effect, and try another one.", 58, 60, 320);
  sprite(arrived, "Star", "star", 232, 128, 48);
  arrived.button("Go back", 196, 200, 120, 30, lines("on mouseUp", "  -- go back with a closing effect", "  visual effect iris close", "  go back", "end mouseUp"));

  const fields = s.card("Remember").picture(stage(19, 262, { fence: false, lantern: true }));
  title(fields, "Fields hold text, and scripts read it");
  body(fields, "Type your name in the box, then press Greet me by name.", 58, 30);
  fields.field("Name", 24, 104, 220, 32, "", { locked: false, size: 16 });
  fields.button("Greet me by name", 260, 104, 180, 32, lines("on mouseUp", "  -- greet the person by the name they typed", '  put field "Name" into who', '  if who is empty then put "friend" into who', '  answer "Nice to meet you, " & who & "!"', "end mouseUp"));
  fields.field("Clicks", 24, 176, 80, 40, "0", { size: 24 });
  fields.button("Add one", 120, 180, 100, 30, lines("on mouseUp", "  -- add one to the number in the Clicks field", '  add 1 to field "Clicks"', "end mouseUp"));

  const look = s.card("Look closer").picture(GARDEN);
  title(look, "Pictures can be clicked");
  body(look, "Many stacks hide buttons inside the picture. Try the lantern and the stepping stones. Then turn on Reveal scripts to see where the buttons are.", 58, 90, 320);
  look.button("Lantern", 372, 8, 96, 112, lines("on mouseUp", "  -- the lantern flickers and tells you a secret", '  play "chime"', '  answer "The lantern flickers. It says: every picture can hide a button."', "end mouseUp"), "transparent", false);
  look.button("Stones", 196, 270, 146, 64, lines("on mouseUp", "  -- hop along the stepping stones", '  play "boing"', '  answer "Hop, hop, hop. You found the second hidden button."', "end mouseUp"), "transparent", false);

  const ai = s.card("AI").picture(STAGE);
  title(ai, "Meet the AI co-author");
  body(ai, "Describe an app in plain words. The AI writes the cards and the HyperTalk, draws a picture for every card, and Stackyard presses every button before you see the result.", 58, 60);
  sprite(ai, "Pip", "pip-wave", 60, 144, 88);
  sprite(ai, "Idea", "star", 156, 124, 40);
  ai.button("What can it make?", 260, 170, 170, 30, lines("on mouseUp", "  -- a few ideas to try", '  answer "A haunted lighthouse to explore. A times-table game. A shop till. A treasure map full of riddles."', "end mouseUp"));

  const make = s.card("Build").picture(stage(29, 270, { fence: false }));
  title(make, "Make your own");
  body(make, "Switch to Author mode, pick Button, and click inside the dotted box.", 58, 30);
  make.graphic("roundRect", 120, 110, 272, 130);
  make.field("Here", 150, 160, 212, 30, "Your button goes here", { style: "transparent", size: 14 });

  const keep = s.card("Keep it").picture(DESK);
  title(keep, "Keep it forever");
  body(keep, "Every stack exports as one HTML file. It runs offline, with no account, and anyone can open its scripts.");
  sprite(keep, "Book", "book", 230, 140, 48);
  keep.button("How?", 206, 210, 100, 30, lines("on mouseUp", "  -- explain how to keep a stack", '  answer "Use Export in the top bar, or File, then Export as one file. Double-click the file to open it, even with no internet."', "end mouseUp"));

  const end = s.card("Explore").picture(MEADOW);
  title(end, "That's the tour!");
  body(end, "Open an example, or describe your own app to the AI.");
  sprite(end, "Pip", "pip-cheer", 208, 124, 96);
  end.button("Start over", 196, 246, 120, 30, lines("on mouseUp", "  -- go back to the first card", "  visual effect dissolve", "  go to first card", "end mouseUp"));
  return s.done();
}
