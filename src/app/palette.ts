// The Stackyard palette, for the app around the cards only. Cards, and everything a stack's
// scripts can draw, stay pure black and white (Requirement 28.1). This is the one TypeScript file
// allowed to name colors; the CSS files repeat them as variables.

export const PALETTE = {
  ink: "#1e1914", // warm near-black: text, outlines, the top bar, code panels
  paper: "#fbf6ec", // warm cream: surfaces
  paperDeep: "#efe4cf", // a darker cream for wells and dividers
  desk: "#271f3d", // night plum: the yard behind everything
  deskDot: "#3a2f58", // the dots in the desk pattern, hills
  night: "#1b1530", // the deepest sky
  dusk: "#4a3d6e", // borders and lines on dark surfaces
  pumpkin: "#f2832e", // the main accent: primary actions, keywords
  lantern: "#f6c453", // light, stars, strings in code
  moss: "#8fc9a2", // "it worked", comments in code
  rose: "#ee7d8c", // "something went wrong", numbers in code
  muted: "#6b5f57", // secondary text on cream (5.7:1)
  fog: "#b8aa9c", // secondary text on ink (7.7:1)
  card: "#ffffff", // card paper: pure white
  cardInk: "#000000", // card ink: pure black
  shade: "#0a0618", // soft shadows (used with transparency)
  scrim: "#1a122c", // behind dialogs (used with transparency)
  track: "#3a3330", // tracks and wells on ink
} as const;

export type PaletteKey = keyof typeof PALETTE;
