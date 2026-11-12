import type { Stack } from "../model/types";
import { SAMPLE_META, type SampleMeta } from "./catalog";
import { howStackyardWasBuilt } from "./howBuilt";
import { cornerShop, ghostFlip, lanternHunt, lightsOut, nightKitchen, poemMachine } from "./pictured";
import { tourStack } from "./tour";

export interface Sample extends SampleMeta {
  build: () => Stack;
}

const BUILDERS: Record<string, () => Stack> = {
  tour: tourStack,
  kitchen: nightKitchen,
  ghost: ghostFlip,
  poem: poemMachine,
  lights: lightsOut,
  hunt: lanternHunt,
  shop: cornerShop,
  built: howStackyardWasBuilt,
};

export const SAMPLES: Sample[] = SAMPLE_META.map((m) => ({ ...m, build: BUILDERS[m.key]! }));
