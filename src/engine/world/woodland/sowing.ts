/** @central Where the plants of a wood would like to stand. A recipe is a list of species, each with its rules for placement-rules.ts and a list of small functions, its likings, that say from 0 to 1 how well a spot pleases it: near the trail, in the light, in drifts of its own kind. The likings only propose spots; whether a spot is free is decided by placement-rules.ts alone. */
import { gradientNoise3 } from '../noise.ts';
import type { BiomeRules, Candidate, ElementRule } from '../placement-rules.ts';
import { type Dice, diceOf } from '../sanctuary-plan.ts';
import { smoothstep } from '../../math/smoothstep.ts';

export interface Site {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly toTrail: number;
  readonly toTrunk: number;
  readonly light: number;
  readonly wet: number;
  readonly slope: number;
}

export type Liking = (site: Site) => number;

export interface Species extends ElementRule {
  readonly sizes: readonly [number, number];
  readonly perSquare: number;
  readonly likes: readonly Liking[];
}

export type Recipe<Name extends string> = Readonly<Record<Name, Species>>;

export interface Ground {
  readonly squareMetres: number;
  readonly spot: (dice: Dice) => readonly [x: number, z: number];
  readonly siteAt: (x: number, z: number) => Site;
}

export const near = (what: 'toTrail' | 'toTrunk', full: number, none: number, elsewhere = 0): Liking => (site) => 1 - (1 - elsewhere) * smoothstep(full, none, site[what]);
export const awayFrom = (what: 'toTrail' | 'toTrunk', none: number, full: number): Liking => (site) => smoothstep(none, full, site[what]);
export const likes = (what: 'light' | 'wet', best: number, tolerates: number): Liking => (site) => Math.exp(-(((site[what] - best) / tolerates) ** 2));
export const inDrifts = (metres: number, share: number, seed: number): Liking => ({ x, y = metres / 2, z }) => smoothstep(0.16 - share * 0.4, 0.3 - share * 0.4, gradientNoise3(x / metres, y / metres, z / metres, seed));

export const pleases = (likings: readonly Liking[], site: Site): number => likings.reduce((share, liking) => (share > 0 ? share * liking(site) : 0), 1);

export const rulesOf = <Name extends string>(recipe: Recipe<Name>, borders: readonly string[] = []): BiomeRules => ({ borders, elements: recipe });

export function proposedBy<Name extends string>(recipe: Recipe<Name>, { squareMetres, spot, siteAt }: Ground, seed: number): (kind: string) => Generator<Candidate> {
  const names = Object.keys(recipe);
  return function* (kind) {
    const { sizes: [least, most], perSquare, likes: likings } = recipe[kind as Name];
    const dice = diceOf(seed, 40 + names.indexOf(kind));
    for (let turn = 0; turn < squareMetres * perSquare; turn++) {
      const site = siteAt(...spot(dice));
      const share = pleases(likings, site);
      const size = least + (most - least) * dice() * (0.6 + 0.4 * share);
      if (dice() < share) yield { spot: [site.x, 0, site.z], ground: site, size };
    }
  };
}
