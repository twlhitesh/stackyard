import type { Stack } from "../model/types";
import { hauntedHouse } from "./haunted";
import { howStackyardWasBuilt } from "./howBuilt";
import { planetFlashcards, recipeBox, welcome } from "./others";

export interface Sample {
  key: string;
  name: string;
  blurb: string;
  build: () => Stack;
}

export const SAMPLES: Sample[] = [
  { key: "welcome", name: "Welcome", blurb: "a short tour. Start here.", build: welcome },
  { key: "haunted", name: "Haunted House", blurb: "a point-and-click ghost story.", build: hauntedHouse },
  { key: "planets", name: "Planet Flashcards", blurb: "a quiz with a score.", build: planetFlashcards },
  { key: "recipes", name: "Recipe Box", blurb: "recipes you can edit and search.", build: recipeBox },
  { key: "built", name: "How Stackyard Was Built", blurb: "the Kiro features behind this project, and the files that show them.", build: howStackyardWasBuilt },
];
