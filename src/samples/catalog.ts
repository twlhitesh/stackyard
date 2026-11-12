// What the website needs to list the samples, without pulling in the code that draws them.
// The builders live in ./index.ts; the home page loads those only when a preview is shown.

export interface SampleMeta {
  key: string;
  name: string;
  blurb: string;
}

export const TOUR_NAME = "The Stackyard Tour";

export const SAMPLE_META: SampleMeta[] = [
  { key: "tour", name: TOUR_NAME, blurb: "learn by doing: click, read, change a word, meet the AI." },
  { key: "kitchen", name: "Night Kitchen", blurb: "click things in a midnight kitchen to feed the cat." },
  { key: "ghost", name: "Ghost Flip", blurb: "a cartoon made of cards. Change one wait to change the speed." },
  { key: "poem", name: "Poem Machine", blurb: "makes poems from word lists you can rewrite." },
  { key: "lights", name: "Lights Out", blurb: "a 25-light puzzle run by one short handler." },
  { key: "hunt", name: "Lantern Hunt", blurb: "an arcade game: steer Pip with the arrow keys and catch the drifting ghost." },
  { key: "shop", name: "Corner Shop Till", blurb: "a till that adds up a sale and works out the change." },
  { key: "built", name: "How Stackyard Was Built", blurb: "the Kiro features behind this project, and the files that show them." },
];