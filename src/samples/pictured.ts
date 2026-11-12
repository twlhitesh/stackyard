// Sample stacks with full-card pictures, in the spirit of the best 1980s stacks (Catpot, Crank Call,
// Haiku Master, Lights Out). The art was drawn by Stackyard's own AI art pipeline (scripts/sample-art.ts:
// FLUX.2 on Azure, then Atkinson dithering in our code); every script is written by hand.

import type { Picture, Rect, Stack } from "../model/types";
import { Bitmap } from "./bitmap";
import { build } from "./builder";
import graveyardArt from "./art/graveyard.json";
import doorArt from "./art/kitchen-door.json";
import feastArt from "./art/kitchen-feast.json";
import kitchenArt from "./art/kitchen.json";
import poemArt from "./art/poem.json";
import shopArt from "./art/shop.json";

interface Art {
  picture: Picture;
  boxes: Record<string, Rect>;
}
const art = (a: unknown) => a as Art;

// ---------------------------------------------------------------- Night Kitchen
export function nightKitchen(): Stack {
  const k = art(kitchenArt);
  const s = build("Night Kitchen", 'on openStack\n  -- start with an empty basket\n  global basket\n  put empty into basket\nend openStack');
  s.bgField("Basket", 372, 306, 134, 30, "Basket: empty", { style: "opaque", size: 12, shared: true });

  s.card("Doorstep").picture(art(doorArt).picture)
    .field("Title", 12, 10, 230, 36, "NIGHT KITCHEN", { style: "opaque", size: 24 })
    .field("Story", 12, 300, 350, 36, "It is midnight. Somebody in this cottage is very, very hungry.", { style: "opaque", size: 12 })
    .button("Knock", 236, 236, 80, 28, 'on mouseUp\n  -- knock, and the door creaks open\n  play "knock"\n  wait 20\n  play "creak"\n  visual effect iris open\n  go to card "Kitchen"\nend mouseUp', "shadow");

  // spots placed by eye on the drawn picture (the vision model's boxes are kept in the art file as a record)
  const hot = (name: string, _what: string, r: Rect, script: string) => {
    kitchen.button(name, r.x, r.y, r.w, r.h, script, "transparent", false);
  };
  const kitchen = s.card("Kitchen", 'on openCard\n  -- show what is in the basket\n  global basket\n  if basket is empty then\n    put "Basket: empty" into field "Basket"\n  else\n    put "Basket:" && basket into field "Basket"\n  end if\nend openCard').picture(k.picture)
    .field("Story", 12, 300, 350, 36, "The cat stares at you. Click things in the kitchen to find a midnight snack.", { style: "opaque", size: 12 });
  hot("Kettle", "the kettle on the stove", { x: 46, y: 86, w: 80, h: 64 }, 'on mouseUp\n  -- the kettle gives you tea\n  global basket\n  if basket contains "tea" then\n    answer "The kettle is empty now."\n  else\n    play "chime"\n    put "tea " after basket\n    answer "You pour a cup of hot tea."\n    send "openCard" to this card\n  end if\nend mouseUp');
  hot("Jar", "the jar of pickles", { x: 410, y: 34, w: 46, h: 128 }, 'on mouseUp\n  -- the jar is stuck until you have tea\n  global basket\n  if basket contains "pickle" then\n    answer "Only pickle juice left."\n  else if basket contains "tea" then\n    play "click"\n    put "pickle " after basket\n    answer "Warm hands open the stuck lid. A pickle!"\n    send "openCard" to this card\n  else\n    play "thud"\n    answer "The lid is stuck. Your hands are too cold."\n  end if\nend mouseUp');
  hot("Window", "the window with the moon", { x: 196, y: 4, w: 108, h: 94 }, 'on mouseUp\n  -- the moon says something\n  answer "The moon whispers: the cupboard is not locked."\nend mouseUp');
  hot("Cupboard", "the cupboard", { x: 372, y: 166, w: 120, h: 120 }, 'on mouseUp\n  -- the cupboard has bread\n  global basket\n  if basket contains "bread" then\n    answer "Just crumbs."\n  else\n    play "creak"\n    put "bread " after basket\n    answer "Half a loaf of bread. Perfect."\n    send "openCard" to this card\n  end if\nend mouseUp');
  hot("Cat", "the cat", { x: 244, y: 112, w: 58, h: 62 }, 'on mouseUp\n  -- the cat is waiting for a snack\n  global basket\n  if basket contains "bread" and basket contains "pickle" and basket contains "tea" then\n    play "chime"\n    visual effect dissolve slow\n    go to card "Feast"\n  else\n    play "boing"\n    answer "Mrrow. (The cat wants bread, a pickle and tea.)"\n  end if\nend mouseUp');

  s.card("Feast").picture(art(feastArt).picture)
    .field("Story", 12, 300, 350, 36, "A pickle sandwich and a cup of tea at midnight. The cat purrs.", { style: "opaque", size: 12 })
    .button("Again", 12, 12, 90, 28, 'on mouseUp\n  -- empty the basket and start again\n  global basket\n  put empty into basket\n  visual effect wipe left\n  go to card "Doorstep"\nend mouseUp', "shadow");
  return s.done();
}

// ---------------------------------------------------------------- Ghost Flip (a cartoon made of cards)
/** The graveyard with a little ghost drawn on it, so each card is one frame of the cartoon. */
function ghostFrame(bg: Picture, x: number, y: number, wave: number): Picture {
  const b = new Bitmap();
  const row = Math.ceil(512 / 8);
  const bytes = Uint8Array.from(atob(bg.data), (c) => c.charCodeAt(0));
  for (let j = 0; j < 342; j++) for (let i = 0; i < 512; i++) b.bits[j * 512 + i] = bytes[j * row + (i >> 3)]! & (0x80 >> (i & 7)) ? 1 : 0;
  // a white sheet with a black outline, wavy hem, two eyes and an open mouth
  b.disc(x, y, 26, 4, 1).disc(x, y, 24, 4, 0).rect(x - 26, y, 53, 34, 4, 1).rect(x - 24, y, 49, 34, 4, 0);
  for (let i = 0; i < 5; i++) b.disc(x - 20 + i * 10, y + 34 + ((i + wave) % 2) * 4, 5, 4, 0);
  b.disc(x - 9, y - 4, 4).disc(x + 9, y - 4, 4).disc(x, y + 10, 5);
  return b.toPicture(`A little ghost floating over the graveyard (frame at ${x},${y})`);
}

export function ghostFlip(): Stack {
  const bg = art(graveyardArt).picture;
  const s = build("Ghost Flip", 'on openStack\n  -- start on the title card\n  go to card "Title"\nend openStack');
  s.card("Title").picture(bg)
    .field("Title", 140, 40, 232, 40, "GHOST FLIP", { style: "opaque", size: 28 })
    .field("Hint", 108, 90, 296, 46, "A cartoon made of cards. Open the Play script and change the wait to make it faster.", { style: "opaque", size: 12 })
    .button("Play", 206, 146, 100, 30, 'on mouseUp\n  -- play the cartoon: show each frame card, then wait\n  repeat with frame = 1 to 10\n    go to card ("Frame" && frame)\n    wait 6\n  end repeat\n  play "ghost"\n  visual effect dissolve\n  go to card "Title"\nend mouseUp', "shadow");
  for (let i = 1; i <= 10; i++) {
    const x = 40 + i * 40;
    const y = 120 - Math.round(Math.sin(i / 1.6) * 40);
    s.card(`Frame ${i}`).picture(ghostFrame(bg, x, y, i));
  }
  return s.done();
}

// ---------------------------------------------------------------- Poem Machine
export function poemMachine(): Stack {
  const s = build("Poem Machine");
  const p = s.card("Machine").picture(art(poemArt).picture);
  p.field("Title", 12, 10, 200, 32, "POEM MACHINE", { style: "opaque", size: 20 })
    .field("Poem", 228, 10, 272, 82, "The old moon\nwaits by the door\nwith a small hello.", { style: "shadow", size: 13 })
    .button("Make a poem", 12, 50, 120, 28, 'on mouseUp\n  -- pick one line from each word list, out of sight\n  lock screen\n  go to card "Word lists"\n  put any line of field "Starts" into a\n  put any line of field "Middles" into b\n  put any line of field "Ends" into c\n  go to card "Machine"\n  put a & return & b & return & c into field "Poem"\n  unlock screen\n  play "click"\nend mouseUp', "shadow")
    .button("Keep it", 12, 84, 120, 28, 'on mouseUp\n  -- copy the poem into the notebook, out of sight\n  put field "Poem" into poem\n  lock screen\n  go to card "Notebook"\n  put poem & return & return after field "Saved"\n  go to card "Machine"\n  unlock screen\n  play "chime"\nend mouseUp', "roundRect")
    .button("Notebook", 412, 306, 88, 28, 'on mouseUp\n  -- read the kept poems\n  visual effect scroll left\n  go to card "Notebook"\nend mouseUp', "roundRect")
    .field("Help", 12, 306, 390, 30, "Add your own lines on the Word lists card. One idea per line.", { style: "opaque", size: 11 })
    .button("Word lists", 12, 120, 120, 28, 'on mouseUp\n  -- change the words the machine uses\n  visual effect scroll left\n  go to card "Word lists"\nend mouseUp', "roundRect");
  s.card("Word lists")
    .field("Title", 12, 10, 488, 30, "WORD LISTS (type your own lines)", { style: "transparent", size: 18 })
    .field("Starts", 12, 46, 156, 250, "The old moon\nA paper boat\nMy grandmother\nThe sleepy cat\nOne green pickle\nA lost umbrella\nThe kettle", { style: "scrolling", size: 12, locked: false })
    .field("Middles", 178, 46, 156, 250, "hums in the dark\nwaits by the door\nforgets its name\nsails to the sink\ncounts all the stars\nlistens for rain\ndreams about toast", { style: "scrolling", size: 12, locked: false })
    .field("Ends", 344, 46, 156, 250, "and nobody knows.\nuntil the sun.\nwith a small hello.\nand then it snows.\nlike yesterday.\nbut not today.\nall on its own.", { style: "scrolling", size: 12, locked: false })
    .button("Back", 12, 306, 80, 28, 'on mouseUp\n  -- back to the machine\n  visual effect scroll right\n  go to card "Machine"\nend mouseUp');
  s.card("Notebook")
    .field("Title", 12, 10, 488, 30, "NOTEBOOK", { style: "transparent", size: 18 })
    .field("Saved", 12, 46, 488, 250, "", { style: "scrolling", size: 12, locked: false })
    .button("Back", 12, 306, 80, 28, 'on mouseUp\n  -- back to the machine\n  visual effect scroll right\n  go to card "Machine"\nend mouseUp');
  return s.done();
}

// ---------------------------------------------------------------- Lights Out
export function lightsOut(): Stack {
  const s = build("Lights Out", [
    "on flip n",
    "  -- turn one light over, if it is on the board",
    "  if n >= 1 and n <= 25 then",
    '    set the hilite of button ("L" & n) to not the hilite of button ("L" & n)',
    "  end if",
    "end flip",
    "",
    "on press n",
    "  -- a light flips itself and its four neighbours",
    "  flip n",
    "  flip n - 5",
    "  flip n + 5",
    "  if n mod 5 <> 1 then flip n - 1",
    "  if n mod 5 <> 0 then flip n + 1",
    "  play \"click\"",
    "  global moves",
    "  add 1 to moves",
    '  put "Moves:" && moves into field "Moves"',
    "  checkWin",
    "end press",
    "",
    "on checkWin",
    "  -- you win when every light is off",
    "  repeat with i = 1 to 25",
    '    if the hilite of button ("L" & i) then exit checkWin',
    "  end repeat",
    "  play \"chime\"",
    '  answer "All the lights are out!"',
    "end checkWin",
  ].join("\n"));
  const board = new Bitmap();
  for (let y = 0; y < 342; y++) for (let x = 0; x < 512; x++) if ((x + y) % 4 === 0) board.set(x, y);
  board.rect(116, 36, 280, 280, 4, 0).frame(116, 36, 280, 280, 3);
  const c = s.card("Board", 'on openCard\n  -- start a new puzzle\n  send "mouseUp" to button "New puzzle"\nend openCard').picture(board.toPicture("A checked background with a framed square board"));
  c.field("Title", 12, 8, 488, 26, "LIGHTS OUT: turn every light off", { style: "opaque", size: 16 });
  for (let i = 1; i <= 25; i++) {
    const col = (i - 1) % 5, row = Math.floor((i - 1) / 5);
    c.button(`L${i}`, 126 + col * 52, 46 + row * 52, 48, 48, `on mouseUp\n  -- press this light\n  press ${i}\nend mouseUp`, "rectangle", false);
  }
  c.field("Moves", 408, 46, 96, 26, "Moves: 0", { style: "opaque", size: 13 })
    .button("New puzzle", 408, 80, 96, 28, 'on mouseUp\n  -- switch every light off, then press some at random\n  repeat with i = 1 to 25\n    set the hilite of button ("L" & i) to false\n  end repeat\n  repeat 6 times\n    put random(25) into n\n    flip n\n    flip n - 5\n    flip n + 5\n    if n mod 5 <> 1 then flip n - 1\n    if n mod 5 <> 0 then flip n + 1\n  end repeat\n  global moves\n  put 0 into moves\n  put "Moves: 0" into field "Moves"\nend mouseUp', "shadow");
  return s.done();
}

// ---------------------------------------------------------------- Corner Shop Till
export function cornerShop(): Stack {
  const s = build("Corner Shop Till");
  const items: [string, number][] = [["Bread", 1.2], ["Milk", 0.9], ["Eggs", 2.1], ["Apples", 1.5], ["Tea", 2.8], ["Sweets", 0.5]];
  const c = s.card("Till", 'on openCard\n  -- start a new sale\n  global total\n  put 0 into total\n  put empty into field "Receipt"\n  put "Total: 0" into field "Total"\nend openCard').picture(art(shopArt).picture);
  c.field("Title", 12, 8, 188, 28, "CORNER SHOP", { style: "opaque", size: 18 })
    .field("Prices", 12, 40, 188, 30, "Change a price in its button script.", { style: "opaque", size: 10 });
  items.forEach(([name, price], i) => {
    c.button(name, 12 + (i % 2) * 96, 76 + Math.floor(i / 2) * 36, 90, 30, `on mouseUp\n  -- add ${name.toLowerCase()} to the sale\n  global total\n  add ${price.toFixed(2)} to total\n  put "${name}  ${price.toFixed(2)}" & return after field "Receipt"\n  put "Total:" && round(total * 100) / 100 into field "Total"\n  play "click"\nend mouseUp`, "shadow");
  });
  c.field("Receipt", 312, 8, 188, 210, "", { style: "shadow", size: 12 })
    .field("Total", 312, 224, 188, 30, "Total: 0", { style: "opaque", size: 16 })
    .button("Pay", 312, 262, 90, 30, 'on mouseUp\n  -- take the money and work out the change\n  global total\n  ask "How much did the customer give?" with "10"\n  if it is empty then exit mouseUp\n  if it < total then\n    play "thud"\n    answer "That is not enough."\n  else\n    play "chime"\n    answer "Change:" && round((it - total) * 100) / 100\n    send "openCard" to this card\n  end if\nend mouseUp', "shadow")
    .button("Clear", 410, 262, 90, 30, 'on mouseUp\n  -- start again\n  send "openCard" to this card\nend mouseUp', "roundRect");
  return s.done();
}

// ---------------------------------------------------------------- Lantern Hunt
// A one-card arcade game, the kind HyperCard people made: the arrow keys steer Pip (arrowKey), the ghost drifts by
// itself (idle) and is caught when its middle is inside Pip's lantern light (is within). Every rule is a short handler.
export function lanternHunt(): Stack {
  const s = build("Lantern Hunt", [
    "on openStack",
    "  -- nothing moves until Start is pressed",
    "  global caught, dx, dy, playing",
    "  put 0 into caught",
    "  put 4 into dx",
    "  put 3 into dy",
    "  put false into playing",
    "end openStack",
    "",
    "on checkCatch",
    "  -- caught when the middle of the ghost is inside Pip's lantern light",
    "  global caught, playing",
    "  if playing is not true then exit checkCatch",
    '  if the loc of button "Ghost" is not within the rect of button "Light" then exit checkCatch',
    "  add 1 to caught",
    '  put "Caught:" && caught && "of 5" into field "Score"',
    '  play "chime"',
    "  -- the ghost flies off to the other side of the sky from Pip",
    '  if the left of button "Pip" < 256 then put 420 into x else put 60 into x',
    '  set the loc of button "Ghost" to x, 60 + random(200)',
    "  if caught >= 5 then",
    "    put false into playing",
    '    play "ghost"',
    '    answer "You caught all five ghosts!" with "Hooray"',
    "  end if",
    "end checkCatch",
  ].join("\n"));

  // a starry night over a hill, drawn in code
  const sky = new Bitmap();
  for (let i = 0; i < 140; i++) sky.set((i * 97) % 512, 40 + ((i * 53) % 190));
  sky.disc(440, 72, 22).disc(450, 66, 20, 4, 0);
  const hill: [number, number][] = [[0, 342], [0, 300], [90, 284], [200, 292], [320, 278], [430, 288], [512, 282], [512, 342]];
  sky.poly(hill, 1);
  for (let x = 0; x < 512; x += 2) sky.set(x, 300 - Math.round(10 * Math.sin(x / 40)));

  const c = s.card("Night", [
    "on arrowKey theKey",
    "  -- steer Pip with the arrow keys",
    "  global playing",
    "  if playing is not true then pass arrowKey",
    '  if theKey is "left" then set the left of button "Pip" to max(0, the left of button "Pip" - 14)',
    '  if theKey is "right" then set the left of button "Pip" to min(452, the left of button "Pip" + 14)',
    '  if theKey is "up" then set the top of button "Pip" to max(40, the top of button "Pip" - 14)',
    '  if theKey is "down" then set the top of button "Pip" to min(282, the top of button "Pip" + 14)',
    '  set the loc of button "Light" to the loc of button "Pip"',
    "  walk",
    "  checkCatch",
    "end arrowKey",
    "",
    "on walk",
    "  -- swap Pip's picture, so the legs move",
    '  if the icon of button "Pip" is "pip-walk1" then',
    '    set the icon of button "Pip" to "pip-walk2"',
    "  else",
    '    set the icon of button "Pip" to "pip-walk1"',
    "  end if",
    "end walk",
    "",
    "on idle",
    "  -- the ghost drifts, and bounces off the edges of the sky",
    "  global dx, dy, playing",
    "  if playing is not true then exit idle",
    '  put the left of button "Ghost" + dx into x',
    '  put the top of button "Ghost" + dy into y',
    "  if x < 0 or x > 472 then put 0 - dx into dx",
    "  if y < 40 or y > 280 then put 0 - dy into dy",
    '  set the left of button "Ghost" to the left of button "Ghost" + dx',
    '  set the top of button "Ghost" to the top of button "Ghost" + dy',
    "  checkCatch",
    "end idle",
  ].join("\n")).picture(sky.toPicture("A starry night sky with a crescent moon over a low hill"));

  c.field("Title", 12, 8, 220, 26, "LANTERN HUNT", { style: "opaque", size: 18 })
    .field("Score", 240, 8, 130, 26, "Caught: 0 of 5", { style: "opaque", size: 13 })
    .button("Start", 380, 8, 120, 26, [
      "on mouseUp",
      "  -- start a new hunt",
      "  global caught, playing",
      "  put 0 into caught",
      "  put true into playing",
      '  put "Caught: 0 of 5" into field "Score"',
      '  set the loc of button "Pip" to 80, 260',
      '  set the loc of button "Light" to 80, 260',
      '  set the loc of button "Ghost" to 400, 120',
      '  put "Arrow keys move Pip. Catch the ghost in the light!" into field "Help"',
      "end mouseUp",
    ].join("\n"), "shadow")
    .field("Help", 12, 312, 488, 24, "Press Start, then use the arrow keys.", { style: "opaque", size: 12 })
    // the lantern's light: an invisible square around Pip that the ghost has to drift into
    .button("Light", 46, 226, 68, 68, "", "transparent", false)
    .button("Pip", 60, 240, 40, 40, "", "transparent", false)
    .button("Ghost", 380, 100, 40, 40, 'on mouseUp\n  -- a ghost only says boo when you click it\n  play "ghost"\nend mouseUp', "transparent", false);
  const icon = (name: string, i: string) => {
    const p = c.card.parts.find((x) => x.name === name);
    if (p && p.kind === "button") p.icon = i;
  };
  icon("Pip", "pip-walk1");
  icon("Ghost", "ghost");
  return s.done();
}
