// Sample stacks: Welcome, Planet Flashcards and Recipe Box.

import type { Stack } from "../model/types";
import { Bitmap, stars } from "./bitmap";
import { build } from "./builder";

const next = (effect = "wipe left") => `on mouseUp\n  -- go to the next card\n  visual effect ${effect}\n  go to next card\nend mouseUp`;
const prev = (effect = "wipe right") => `on mouseUp\n  -- go to the card before this one\n  visual effect ${effect}\n  go to prev card\nend mouseUp`;

export function welcome(): Stack {
  const s = build("Welcome");
  const nav = (c: ReturnType<typeof s.card>, first = false) => {
    if (!first) c.button("Back", 20, 296, 80, 28, prev());
    return c.button("Next", 412, 296, 80, 28, next());
  };
  const art = new Bitmap();
  stars(art, 50, 3, 130).rect(0, 130, 512, 4, 3);
  for (let i = 0; i < 5; i++) art.rect(60 + i * 18, 60 - i * 6, 120, 70, 4, 0).frame(60 + i * 18, 60 - i * 6, 120, 70, 2);
  nav(s.card("Welcome").picture(art.toPicture("A stack of cards"))
    .field("Title", 150, 150, 330, 40, "Welcome to Stackyard", { style: "transparent", size: 26 })
    .field("Body", 40, 196, 432, 90, "A stack is a pile of cards. Each card can hold buttons, fields and pictures. Every button has a short script that you can read and change.\n\nPress Next, or use the arrow keys.", { style: "transparent" }), true);
  nav(s.card("Try a button")
    .field("Title", 20, 16, 470, 34, "Try a button", { style: "transparent", size: 22 })
    .field("Body", 20, 60, 470, 90, "Buttons do things when you click them. This one pops up a message. The words it uses are plain English.", { style: "transparent" })
    .button("Say hello", 190, 170, 130, 36, 'on mouseUp\n  -- say hello to the reader\n  play "chime"\n  answer "Hello! I am a button."\nend mouseUp'));
  nav(s.card("Read the script")
    .field("Title", 20, 16, 470, 34, "Read the script", { style: "transparent", size: 22 })
    .field("Body", 20, 60, 470, 130, "Hold Ctrl and Alt (Cmd and Option on a Mac) and click the button below. Its script opens. Change the word \"Hello\" to something else, save, then click the button again.\n\nYou can also choose Show scripts in the Tools menu.", { style: "transparent" })
    .button("Greeting", 190, 210, 130, 36, 'on mouseUp\n  -- greet the reader by name\n  answer "Hello, friend!"\nend mouseUp'));
  nav(s.card("Message box")
    .field("Title", 20, 16, 470, 34, "The Message box", { style: "transparent", size: 22 })
    .field("Body", 20, 60, 470, 150, "Open Message from the Tools menu and type a line of HyperTalk, then press Enter.\n\n  put 2 + 2\n  go to next card\n  put the date\n\nIt runs right away. It is the quickest way to learn.", { style: "transparent" }));
  s.card("Make your own")
    .field("Title", 20, 16, 470, 34, "Make your own", { style: "transparent", size: 22 })
    .field("Body", 20, 60, 470, 190, "Choose Author in the Tools menu to add buttons and fields yourself. Drag them where you like.\n\nOr describe an app in plain words under AI > Make a stack. The AI writes the cards and scripts in the same plain HyperTalk, and Stackyard tries every button before showing you the result.\n\nExport any stack as one file that runs offline.", { style: "transparent" })
    .button("Back", 20, 296, 80, 28, prev())
    .button("Start over", 392, 296, 100, 28, 'on mouseUp\n  -- return to the first card\n  visual effect iris close\n  go to first card\nend mouseUp');
  return s.done();
}

const QUIZ: [string, string, string, string, number, string][] = [
  ["Which planet is closest to the Sun?", "Mercury", "Venus", "Mars", 1, "Mercury is the closest and the smallest."],
  ["Which planet has the most famous rings?", "Jupiter", "Saturn", "Neptune", 2, "Saturn's rings are made of ice and rock."],
  ["Which planet is called the Red Planet?", "Mars", "Mercury", "Uranus", 1, "Mars looks red because of iron-rich dust."],
  ["Which planet is the biggest?", "Earth", "Saturn", "Jupiter", 3, "Jupiter could hold more than 1,000 Earths."],
  ["Which planet do we live on?", "Venus", "Earth", "Mars", 2, "Earth is the only planet we know has life."],
];

export function planetFlashcards(): Stack {
  const s = build("Planet Flashcards");
  s.bgField("Score", 20, 300, 160, 28, "", { style: "transparent", size: 16 });
  const sky = new Bitmap();
  stars(sky, 60, 9, 342).disc(400, 80, 40, 3).ring(400, 80, 40, 2).line(350, 95, 450, 65, 2);
  const title = s.card("Planets", 'on openCard\n  -- reset the score\n  global score\n  put 0 into score\n  put "" into field "Score"\nend openCard').picture(sky.toPicture("Stars and a ringed planet"));
  title.field("Title", 40, 60, 330, 44, "PLANET QUIZ", { style: "transparent", size: 32 })
    .field("Body", 40, 120, 300, 70, "Five questions about our neighbours in space. Pick the right answer.", { style: "transparent" })
    .button("Start", 40, 210, 120, 34, next("dissolve"));
  QUIZ.forEach(([q, a, b, c, right, fact], i) => {
    const card = s.card(`Question ${i + 1}`, 'on openCard\n  -- show the score so far\n  global score\n  put "Score: " & score into field "Score"\nend openCard');
    card.field("Question", 30, 24, 450, 70, q, { style: "transparent", size: 22 });
    [a, b, c].forEach((label, k) => {
      const good = k + 1 === right;
      card.button(label, 60, 110 + k * 54, 392, 40, good ? `on mouseUp\n  -- the answer is right, so add one point\n  global score\n  add 1 to score\n  play "chime"\n  answer "Correct! ${fact}"\n  visual effect wipe left\n  go to next card\nend mouseUp` : 'on mouseUp\n  -- the answer is wrong, so say so and stay here\n  play "boing"\n  answer "Not quite. Try again!"\nend mouseUp');
    });
  });
  s.card("Result", 'on openCard\n  -- show the final score\n  global score\n  put "You scored " & score & " out of 5!" into field "Result"\n  if score = 5 then put "Perfect! You are a space expert." into field "Comment"\n  else put "Good try. Play again to do even better." into field "Comment"\nend openCard').picture(sky.toPicture("Stars and a ringed planet"))
    .field("Result", 40, 60, 430, 50, "", { style: "transparent", size: 28 })
    .field("Comment", 40, 130, 430, 50, "", { style: "transparent", size: 18 })
    .button("Play again", 40, 210, 130, 34, 'on mouseUp\n  -- go back to the start\n  visual effect iris close\n  go to first card\nend mouseUp');
  return s.done();
}

const RECIPES: [string, string, string][] = [
  ["Moon Pancakes", "2 cups flour\n2 eggs\n1 cup milk\n1 spoon sugar\nA pinch of salt", "Mix everything until smooth.\nPour a round pancake into a hot pan.\nFlip when bubbles appear.\nServe with honey."],
  ["Ghost Toast", "2 slices of bread\n1 egg\nButter\nCinnamon", "Whisk the egg with cinnamon.\nDip the bread on both sides.\nFry in butter until golden.\nCut into ghost shapes."],
  ["Pumpkin Soup", "1 small pumpkin\n1 onion\n3 cups stock\nPepper", "Cut and roast the pumpkin.\nCook the onion until soft.\nAdd the pumpkin and stock.\nBlend until smooth."],
  ["Cauldron Cocoa", "2 cups milk\n3 spoons cocoa\n1 spoon sugar\nMarshmallows", "Warm the milk slowly.\nStir in the cocoa and sugar.\nPour into mugs.\nTop with marshmallows."],
];

export function recipeBox(): Stack {
  const s = build("Recipe Box");
  const name = s.bgField("Name", 20, 14, 472, 34, "", { style: "transparent", size: 24, locked: false });
  const ing = s.bgField("Ingredients", 20, 62, 220, 200, "", { size: 15, locked: false });
  const steps = s.bgField("Steps", 252, 62, 240, 200, "", { size: 15, locked: false });
  s.bgButton("Back", 20, 290, 70, 28, prev());
  s.bgButton("Next", 100, 290, 70, 28, next());
  s.bgButton("Find", 330, 290, 70, 28, 'on mouseUp\n  -- look for a word in all the recipes\n  ask "Find which word?"\n  if it is empty then exit mouseUp\n  find it\n  if the result is "not found" then answer "I could not find that word."\nend mouseUp');
  s.bgButton("Contents", 410, 290, 82, 28, 'on mouseUp\n  -- jump to the first recipe\n  go to first card\nend mouseUp');
  for (const [n, i, st] of RECIPES) {
    const c = s.card(n);
    c.card.fieldText[String(name)] = n;
    c.card.fieldText[String(ing)] = i;
    c.card.fieldText[String(steps)] = st;
  }
  return s.done();
}
