/** @central The colours of a meadow, for whatever planet has one. The ground is painted from a shade to a sunny tone in patches and turns to straw where it dries; a blade takes the colour of its ground and shifts it by its tuft and from root to tip, and glows with the sun behind it. Its `shades`, where it has them, are a second and wider noise that lets one green pass into others: cool and deep where it falls, warm and light where it rises. A `Turf` says how full the grass must stay underfoot: `leastShare` of its blades always stand, however far the picture has to save, and those left grow from `wide` towards `widest` to close the gaps. Where such grass grows the floor always has its colour: dry ground turns to straw and never to sand, no blade stands before the ground is grass by the share `rootsIn` names, and a path shows its earth only where it is trodden so bare, by `keepsPaths`, that no blade is left on it. A recipe names its own paint, and may lay another `GroundTone` under each of its biomes. SUNNY_MEADOW is the paint of the first planet. */
import type { Reading } from './planet-recipe.ts';

export type Paint = readonly [number, number, number];

export interface BladePaint {
  readonly root: Paint;
  readonly tip: Paint;
  readonly deepClump: Paint;
  readonly sunnyClump: Paint;
  readonly glow: Paint;
}

export interface MeadowShades {
  readonly metres: number;
  readonly finer: number;
  readonly deep: Paint;
  readonly light: Paint;
}

export interface GroundTone {
  readonly where: Reading;
  readonly shade: Paint;
  readonly sunny: Paint;
}

export interface Turf {
  readonly leastShare: number;
  readonly wide: number;
  readonly widest: number;
  readonly rootsIn: readonly [number, number];
  readonly keepsPaths: readonly [number, number];
}

export const sandWhenDry = (turf: Turf | undefined): number => (turf ? 0 : 1);

export interface MeadowPaint {
  readonly shade: Paint;
  readonly sunny: Paint;
  readonly straw: Paint;
  readonly blades: BladePaint;
  readonly shades?: MeadowShades;
}

export const SUNNY_MEADOW = {
  shade: [0.12, 0.185, 0.04],
  sunny: [0.27, 0.275, 0.06],
  straw: [0.47, 0.41, 0.17],
  blades: {
    root: [0.5, 0.6, 0.5],
    tip: [1.22, 1.12, 0.9],
    deepClump: [0.72, 0.86, 0.9],
    sunnyClump: [1.2, 1.08, 0.95],
    glow: [1.0, 0.92, 0.34],
  },
} as const satisfies MeadowPaint;
