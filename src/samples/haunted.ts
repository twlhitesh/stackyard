// "Haunted House": a small point-and-click adventure. All art is drawn in code with the Bitmap kit.

import type { Stack } from "../model/types";
import { Bitmap, rng, stars } from "./bitmap";
import { build } from "./builder";

const FLOOR = 262;

function moon(b: Bitmap, x: number, y: number, r: number): void {
  b.disc(x, y, r).disc(x - r * 0.35, y - r * 0.25, r * 0.18, 4, 0).disc(x + r * 0.3, y + r * 0.2, r * 0.12, 4, 0).disc(x - r * 0.1, y + r * 0.4, r * 0.1, 4, 0);
}
function house(b: Bitmap, x: number, y: number, w: number, h: number): void {
  b.rect(x, y, w, h).poly([[x - 12, y], [x + w / 2, y - 60], [x + w + 12, y]]);
  b.rect(x + w - 40, y - 70, 14, 40);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) b.rect(x + 22 + i * ((w - 60) / 3 + 8), y + 18 + j * 52, 22, 28, 4, 0).rect(x + 32 + i * ((w - 60) / 3 + 8), y + 18 + j * 52, 2, 28);
  b.rect(x + w / 2 - 14, y + h - 50, 28, 50, 4, 0);
}
function bars(b: Bitmap): void {
  for (let x = 20; x < 500; x += 22) b.rect(x, 190, 4, 72).poly([[x - 3, 190], [x + 2, 178], [x + 7, 190]]);
  b.rect(10, 214, 492, 4).rect(10, 240, 492, 4);
}
function room(b: Bitmap): Bitmap {
  b.rect(0, 0, 512, FLOOR, 1).rect(0, FLOOR, 512, 80, 3).rect(0, FLOOR - 4, 512, 4);
  for (let x = 0; x < 512; x += 64) b.line(x, FLOOR, x - 40 + (x > 256 ? 80 : 0) * 0, 342);
  return b;
}
function door(b: Bitmap, x: number, y: number, w: number, h: number): void {
  b.rect(x, y, w, h).rect(x + 5, y + 5, w - 10, h - 10, 4, 0).rect(x + w / 2 - 1, y + 5, 2, h - 10).disc(x + w - 14, y + h / 2, 3);
}
function tomb(b: Bitmap, x: number, y: number, w: number, h: number): void {
  b.rect(x, y + w / 2, w, h).disc(x + w / 2, y + w / 2, w / 2).rect(x + 6, y + w / 2 + 6, w - 12, 2, 4, 0).rect(x + 6, y + w / 2 + 14, w - 12, 2, 4, 0);
}
function ghost(b: Bitmap, x: number, y: number): void {
  b.disc(x, y, 34, 2).rect(x - 34, y, 68, 60, 2).disc(x - 12, y - 6, 6, 4, 0).disc(x + 12, y - 6, 6, 4, 0).disc(x, y + 14, 5, 4, 0);
  for (let i = 0; i < 4; i++) b.disc(x - 26 + i * 17, y + 62, 9, 4, 0);
  b.ring(x, y, 34, 2);
}

export function hauntedHouse(): Stack {
  const s = build("Haunted House", 'on openStack\n  -- start the game with an empty bag\n  put empty into field "Inventory"\nend openStack');
  s.bgField("Bag", 372, 268, 132, 20, "In your bag:", { style: "transparent", size: 13, shared: true });
  s.bgField("Inventory", 372, 288, 132, 48, "", { shared: true, size: 13 });

  const gate = new Bitmap();
  stars(gate, 70, 7);
  moon(gate, 410, 70, 42);
  gate.poly([[0, 262], [90, 170], [330, 150], [512, 230], [512, 262]], 3);
  house(gate, 150, 130, 190, 100);
  bars(gate);
  s.card("Gate").picture(gate.toPicture("A dark house on a hill behind an iron gate under a full moon"))
    .field("Title", 120, 14, 270, 40, "HAUNTED HOUSE", { style: "transparent", size: 28 })
    .field("Story", 10, 288, 350, 48, "A lonely house stands at the end of the road. A light flickers in the attic window.")
    .button("Enter", 210, 232, 90, 28, 'on mouseUp\n  -- open the gate and walk in\n  play "creak"\n  visual effect iris open\n  go to card "Hall"\nend mouseUp');

  const hall = room(new Bitmap());
  door(hall, 40, 110, 70, 152); door(hall, 402, 110, 70, 152);
  hall.poly([[200, 262], [312, 262], [290, 130], [222, 130]], 2).line(222, 130, 290, 130, 2);
  for (let i = 0; i < 6; i++) hall.rect(205 + i * 2, 250 - i * 20, 102 - i * 4, 4);
  hall.line(256, 0, 256, 50).disc(256, 58, 12, 2).disc(236, 70, 5).disc(276, 70, 5);
  hall.rect(130, 264, 112, 20, 4).rect(133, 267, 106, 14, 4, 0).disc(186, 274, 3);
  s.card("Hall").picture(hall.toPicture("A hall with a door on each side, a staircase, a chandelier and a trapdoor in the floor"))
    .field("Story", 10, 288, 350, 48, "The hall is cold. Doors lead left and right, stairs climb into the dark, and a trapdoor lies in the floor.")
    .button("Kitchen", 38, 262, 74, 22, 'on mouseUp\n  -- go through the left door\n  visual effect wipe left\n  go to card "Kitchen"\nend mouseUp')
    .button("Library", 400, 262, 74, 22, 'on mouseUp\n  -- go through the right door\n  visual effect wipe right\n  go to card "Library"\nend mouseUp')
    .button("Stairs", 214, 128, 84, 26, 'on mouseUp\n  -- the attic door is locked until you find the key\n  if field "Inventory" contains "key" then\n    play "creak"\n    visual effect barn door open\n    go to card "Attic"\n  else\n    play "thud"\n    answer "The attic door is locked."\n  end if\nend mouseUp')
    .button("Trapdoor", 130, 264, 112, 20, 'on mouseUp\n  -- climb down into the cellar\n  play "knock"\n  visual effect venetian blinds\n  go to card "Cellar"\nend mouseUp')
    .button("Garden", 262, 264, 80, 20, 'on mouseUp\n  -- step outside\n  visual effect dissolve\n  go to card "Garden"\nend mouseUp');

  const kit = room(new Bitmap());
  kit.rect(300, 40, 110, 90, 4, 0).frame(300, 40, 110, 90, 4).rect(354, 40, 3, 90); moon(kit, 330, 70, 14);
  kit.rect(60, 190, 190, 14).rect(80, 204, 10, 58).rect(220, 204, 10, 58).disc(310, 215, 26, 3).rect(284, 215, 52, 47, 3).rect(290, 190, 40, 8);
  for (let i = 0; i < 4; i++) kit.line(60 + i * 40, 30, 60 + i * 40, 60).disc(60 + i * 40, 78, 14, 2).ring(60 + i * 40, 78, 14, 2);
  kit.rect(440, 150, 50, 112, 3).frame(440, 150, 50, 112, 3);
  s.card("Kitchen").picture(kit.toPicture("A kitchen with a table, hanging pans and an old stove"))
    .field("Story", 10, 288, 350, 48, "Pots hang from the ceiling. On the stove, a small lantern still glows.")
    .button("Lantern", 292, 190, 56, 22, 'on mouseUp\n  -- put the lantern in your bag\n  if field "Inventory" contains "lantern" then\n    answer "You already have the lantern."\n  else\n    put "lantern" & return after field "Inventory"\n    play "click"\n    answer "You take the lantern. It is warm."\n  end if\nend mouseUp')
    .button("Back to hall", 400, 262, 100, 22, 'on mouseUp\n  -- return to the hall\n  visual effect wipe right\n  go to card "Hall"\nend mouseUp');

  const lib = room(new Bitmap());
  for (let sx = 20; sx < 500; sx += 150) { lib.rect(sx, 40, 120, 190, 3).frame(sx, 40, 120, 190, 3); for (let r = 0; r < 4; r++) { lib.rect(sx, 80 + r * 46, 120, 3); for (let k = 0; k < 9; k++) lib.rect(sx + 6 + k * 12, 50 + r * 46, 8, 28 - (k % 3) * 4, 4); } }
  lib.rect(150, 230, 200, 12).rect(170, 242, 10, 20).rect(320, 242, 10, 20).rect(230, 214, 40, 16, 4, 0).frame(230, 214, 40, 16, 2).line(250, 214, 250, 230);
  s.card("Library").picture(lib.toPicture("A library with tall shelves and an open book on a desk"))
    .field("Story", 10, 288, 350, 48, "Dusty shelves reach the ceiling. An old book lies open on the desk: the ghost's own story.")
    .button("Old book", 222, 208, 56, 22, 'on mouseUp\n  -- take the old book\n  if field "Inventory" contains "book" then\n    answer "You already have the book."\n  else\n    put "book" & return after field "Inventory"\n    play "click"\n    answer "You take the book. Its last page is blank, waiting for an ending."\n  end if\nend mouseUp')
    .button("Back to hall", 10, 262, 100, 22, 'on mouseUp\n  -- return to the hall\n  visual effect wipe left\n  go to card "Hall"\nend mouseUp');

  const cel = new Bitmap().rect(0, 0, 512, 342, 3);
  for (let x = 40; x < 512; x += 160) { cel.rect(x, 80, 100, 182, 4, 0); cel.disc(x + 50, 80, 50, 4, 0).ring(x + 50, 80, 50, 4).rect(x, 80, 4, 182).rect(x + 96, 80, 4, 182); }
  cel.disc(130, 240, 22, 2).frame(110, 218, 40, 44, 2).disc(380, 240, 22, 2).frame(360, 218, 40, 44, 2).rect(0, 262, 512, 80, 4);
  s.card("Cellar", 'on openCard\n  -- it is too dark down here without the lantern\n  if field "Inventory" contains "lantern" then\n    play "creak"\n  else\n    answer "It is far too dark to see. You climb back up."\n    go to card "Hall"\n  end if\nend openCard').picture(cel.toPicture("A dark cellar with stone arches and barrels"))
    .field("Story", 10, 288, 350, 48, "Your lantern shows barrels and cold stone. Something small and shiny rests in the corner.")
    .button("Rusty key", 220, 232, 80, 22, 'on mouseUp\n  -- take the rusty key\n  if field "Inventory" contains "key" then\n    answer "You already have the key."\n  else\n    put "key" & return after field "Inventory"\n    play "chime"\n    answer "You take a rusty key. It fits a small, high door."\n  end if\nend mouseUp')
    .button("Up", 440, 262, 60, 22, 'on mouseUp\n  -- climb back to the hall\n  visual effect venetian blinds\n  go to card "Hall"\nend mouseUp');

  const gar = new Bitmap(); stars(gar, 80, 11); moon(gar, 90, 70, 34); gar.rect(0, 250, 512, 92, 3);
  const r = rng(5);
  [70, 180, 300, 420].forEach((x, i) => tomb(gar, x, 150 + i * 6, 48, 74));
  for (let i = 0; i < 6; i++) gar.line(380 + r() * 100, 40 + r() * 40, 400 + r() * 100, 50 + r() * 40, 2);
  s.card("Garden").picture(gar.toPicture("A graveyard with four tombstones under the moon"))
    .field("Story", 10, 288, 350, 48, "Four old stones lean in the grass. Maybe one of them has something to say.")
    .button("Stone 1", 68, 160, 52, 70, 'on mouseUp\n  -- read the first stone\n  play "knock"\n  answer "HERE LIES EDGAR. HE NEVER FINISHED HIS STORY."\nend mouseUp', "transparent", false)
    .button("Stone 2", 178, 166, 52, 70, 'on mouseUp\n  -- read the second stone\n  play "ghost"\n  answer "Only words can set me free."\nend mouseUp', "transparent", false)
    .button("Stone 3", 298, 172, 52, 70, 'on mouseUp\n  -- read the third stone\n  play "thud"\n  answer "Nothing is written here."\nend mouseUp', "transparent", false)
    .button("Stone 4", 418, 178, 52, 70, 'on mouseUp\n  -- read the fourth stone\n  play "knock"\n  answer "THE LIBRARY KEEPS HIS BOOK."\nend mouseUp', "transparent", false)
    .button("Back to hall", 400, 262, 100, 22, 'on mouseUp\n  -- go back inside\n  visual effect dissolve\n  go to card "Hall"\nend mouseUp');

  const att = new Bitmap().rect(0, 0, 512, 262, 2).rect(0, 262, 512, 80, 3);
  att.poly([[0, 0], [256, 0], [0, 200]], 4, 0).poly([[512, 0], [256, 0], [512, 200]], 4, 0).line(0, 0, 256, 0, 3);
  att.rect(380, 70, 80, 90, 4, 0).frame(380, 70, 80, 90, 4); moon(att, 420, 110, 22);
  ghost(att, 190, 150);
  s.card("Attic").picture(att.toPicture("An attic with a ghost floating beside a window"))
    .field("Story", 10, 288, 350, 48, "A pale ghost drifts here, whispering half a sentence over and over.")
    .button("Read the book aloud", 130, 232, 160, 26, 'on mouseUp\n  -- finish the ghost\'s story with the book\n  if field "Inventory" contains "book" then\n    play "ghost"\n    visual effect dissolve very slow\n    go to card "Freedom"\n  else\n    play "ghost"\n    answer "You have nothing to read from."\n  end if\nend mouseUp')
    .button("Down", 440, 262, 60, 22, 'on mouseUp\n  -- go back downstairs\n  visual effect barn door close\n  go to card "Hall"\nend mouseUp');

  const fr = new Bitmap(); fr.rect(0, 0, 512, 200, 1); fr.disc(256, 200, 110, 3).rect(0, 200, 512, 142, 4);
  for (let i = 0; i < 16; i++) { const a = (Math.PI * i) / 15; fr.line(256 + Math.cos(Math.PI + a) * 125, 200 + Math.sin(Math.PI + a) * 125, 256 + Math.cos(Math.PI + a) * 190, 200 + Math.sin(Math.PI + a) * 190, 2); }
  ghost(fr, 256, 90);
  s.card("Freedom").picture(fr.toPicture("The ghost rises into the morning sun"))
    .field("Title", 120, 214, 270, 36, "THE END", { style: "transparent", size: 26 })
    .field("Story", 10, 288, 350, 48, "You read Edgar's story to the end. The ghost smiles, and the first light of morning takes him home.")
    .button("Play again", 200, 256, 112, 26, 'on mouseUp\n  -- empty the bag and start over\n  put empty into field "Inventory"\n  visual effect iris close\n  go to card "Gate"\nend mouseUp');
  return s.done();
}
