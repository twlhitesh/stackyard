// The Stackyard palette, for the app around the cards only. Cards, and everything a stack's
// scripts can draw, stay pure black and white (Requirement 28.1). This is the one TypeScript file
// allowed to name colors; styles.css repeats them as CSS variables.

export const PALETTE = {
  ink: "#1e1914", // warm near-black: text and outlines in the app frame
  paper: "#fbf6ec", // warm cream: windows and menus
  paperDeep: "#efe4cf", // a darker cream for wells and stripes
  desk: "#271f3d", // the night-plum desk the cards sit on
  deskDot: "#3a2f58", // the dots in the desk pattern
  pumpkin: "#f2832e", // the main accent
  lantern: "#f6c453", // light, stars, the moon
  moss: "#8fc9a2", // "it worked"
  rose: "#ee7d8c", // "something went wrong"
  shade: "#0a0618", // soft shadows (used with transparency)
  scrim: "#1a122c", // behind dialogs (used with transparency)
  track: "#3a3330", // the dark track inside the status capsule
  card: "#ffffff", // card paper: pure white
  cardInk: "#000000", // card ink: pure black
} as const;

export type PaletteKey = keyof typeof PALETTE;
