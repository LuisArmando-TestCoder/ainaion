/** @central The colours of a meadow, for whatever planet has one. The ground is painted from a shade to a sunny tone in patches and turns to straw where it dries; a blade takes the colour of its ground and shifts it by its tuft and from root to tip, and glows with the sun behind it. Its `shades`, where it has them, are a second and wider noise that lets one green pass into others: cool and deep where it falls, warm and light where it rises. A meadow that `smooths` lets the tresses and tufts of its far grass settle early, between two distances from the `lens` in metres, until only `tuftsLeft` of the tufts remain, so its hills are smooth from afar while the grass close by keeps all it has; any of its tones may name what it turns to `afar`, by that same measure, so far hills can be calm and near blades keep their depth. TURF is the one turf of every planet, and says how full the grass must stay underfoot: `leastShare` of its blades always stand, however far the picture has to save, and those left grow from `wide` towards `widest` to close the gaps, while the single blades draw in to `leastReach` of their distance and the clumps, which cover the same ground with far fewer points, begin that much nearer, and blades on ground that faces the eye grow longer by up to `fillsFaced`. No blade stands before the ground is grass by the share `rootsIn` names, so the floor under it always has its colour. A recipe whose `driesToStraw` is set never turns dry ground to sand, and one with `keepsPaths` shows the earth of a path only where it is trodden so bare that no blade is left on it. A recipe names its own paint, and may lay another `GroundTone` under each of its biomes. SUNNY_MEADOW is the paint of the first planet. */
import type { LandGrowth } from '../techniques/land-growth.wgsl.ts';
import type { Reading } from './planet-recipe.ts';

export type Paint = readonly [number, number, number];

export const TRODDEN_EARTH: Paint = [1, 0.68, 0.42];

export interface BladePaint {
  readonly root: Paint;
  readonly tip: Paint;
  readonly deepClump: Paint;
  readonly sunnyClump: Paint;
  readonly glow: Paint;
}

export interface Tone {
  readonly shade: Paint;
  readonly sunny: Paint;
}

export interface MeadowShades {
  readonly metres: number;
  readonly finer: number;
  readonly deep: Paint;
  readonly light: Paint;
  readonly afar?: { readonly deep: Paint; readonly light: Paint };
}

export interface SwardSmooths {
  readonly lens: readonly [number, number];
  readonly tuftsLeft: number;
}

export interface GroundTone extends Tone {
  readonly where: Reading;
  readonly afar?: Tone;
  readonly isBare?: true;
}

export interface Turf {
  readonly leastShare: number;
  readonly leastReach: number;
  readonly fillsFaced: number;
  readonly wide: number;
  readonly widest: number;
  readonly rootsIn: readonly [number, number];
}

export const TURF = { leastShare: 0.72, wide: 1.35, widest: 2.2, rootsIn: [0.55, 0.85], leastReach: 0.5, fillsFaced: 1.7 } as const satisfies Turf;

export interface MeadowPaint extends Tone {
  readonly afar?: Tone;
  readonly straw: Paint;
  readonly blades: BladePaint;
  readonly shades?: MeadowShades;
  readonly grows?: LandGrowth;
  readonly smooths?: SwardSmooths;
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
