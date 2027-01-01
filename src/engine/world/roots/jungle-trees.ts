/** @central What the giants of the jungle are, before any bark or leaf: how tall, where the first limbs leave the trunk, and where the buttresses stand, how far they reach and how they bend. The mesh grows its skin over these plans and the feet are stopped by the same ones, so nobody walks through a root that is drawn. Every kind has several forms, so that no two neighbours need be twins. `skin` says how softly its parts grow into one another (what the wood itself is shaped like is a layered geometry, which every giant wears), and `dwellers` what lives on it, near and farther off; both belong to the recipe, so any tree can be as smooth and as overgrown as it should be. `sinks` is how many times its reach a buttress runs on under the foot of the tree before it plunges, for one that stands on a mound; feet are stopped by it wherever its crest stands higher over the ground than a step. Metres are those of a tree of size one. */
import { heardFrom, PLACELESS, type Place } from '../../mappings/places/index.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { TREE_LIVES } from '../tree-lives.ts';

export type GiantKind = 'umbrella' | 'spire' | 'gnarled';
type Range = readonly [least: number, most: number];

export interface WoodSkin {
  readonly joins: number;
  readonly from: number;
}

type Many = readonly [near: number, farther: number];

export interface Dwellers {
  readonly bromeliads: Many;
  readonly nests: Many;
  readonly ferns: Many;
  readonly orchids: Many;
  readonly climbers: Many;
  readonly fringe: Many;
  readonly tufts: Many;
  readonly lianas: Many;
  readonly stranglers: Many;
  readonly tuft: { readonly blades: number; readonly long: Range; readonly spread: number; readonly settles: number };
  readonly tuftsUpTo: number;
  readonly from: number;
}

export interface TreeRecipe {
  readonly skin: WoodSkin;
  readonly dwellers: Dwellers;
  readonly forms: number;
  readonly tall: number;
  readonly forks: number;
  readonly girth: number;
  readonly leans: number;
  readonly wanders: number;
  readonly chaos: number;
  readonly buttresses: { readonly count: Range; readonly tall: Range; readonly reach: Range; readonly bends: number; readonly sinks: number };
  readonly limbs: { readonly count: number; readonly from: number; readonly long: Range; readonly rises: Range; readonly levels: number; readonly twists: number; readonly thick: Range; readonly tapers: number };
  readonly leaves: { readonly long: number; readonly per: number };
}

export const PLAIN_SKIN: WoodSkin = { joins: 0, from: Infinity };
export const JUNGLE_DWELLERS: Dwellers = { bromeliads: [46, 22], nests: [18, 10], ferns: [34, 6], orchids: [16, 0], climbers: [6, 5], fringe: [1200, 260], tufts: [11000, 0], lianas: [0, 0], stranglers: [11, 6], tuft: { blades: 1, long: [0.08, 0.24], spread: 0, settles: 0.3 }, tuftsUpTo: 11, from: 4 };

export const JUNGLE_TREES: Readonly<Record<GiantKind, TreeRecipe>> = {
  umbrella: {
    skin: PLAIN_SKIN, dwellers: JUNGLE_DWELLERS,
    forms: 3, tall: 85, forks: 50, girth: 2.5, leans: 5, wanders: 2.6, chaos: 1,
    buttresses: { count: [6, 8], tall: [8, 14], reach: [5, 8.5], bends: 0.7, sinks: 1.32 },
    limbs: { count: 35, from: 0.6, long: [13, 31], rises: [0.3, 1.5], levels: 0.24, twists: 0.24, thick: [0.18, 0.5], tapers: 0.1 },
    leaves: { long: 1.3, per: 1 },
  },
  spire: {
    skin: PLAIN_SKIN, dwellers: JUNGLE_DWELLERS,
    forms: 2, tall: 120, forks: 94, girth: 2.2, leans: 6, wanders: 3, chaos: 0.85,
    buttresses: { count: [5, 7], tall: [9, 16], reach: [4.5, 7.5], bends: 0.6, sinks: 1.32 },
    limbs: { count: 60, from: 0.4, long: [9, 22], rises: [0.05, 0.7], levels: 0.06, twists: 0.2, thick: [0.12, 0.34], tapers: 0.5 },
    leaves: { long: 1.25, per: 1.1 },
  },
  gnarled: {
    skin: PLAIN_SKIN, dwellers: JUNGLE_DWELLERS,
    forms: 2, tall: 38, forks: 24, girth: 2.1, leans: 8, wanders: 4.2, chaos: 1.5,
    buttresses: { count: [5, 7], tall: [3.5, 7], reach: [4.5, 7.5], bends: 1.1, sinks: 1.32 },
    limbs: { count: 30, from: 0.68, long: [8, 22], rises: [0, 1.2], levels: 0.16, twists: 0.4, thick: [0.18, 0.5], tapers: 0 },
    leaves: { long: 1.05, per: 0.8 },
  },
};

export const isGiant = (kind: string): kind is GiantKind => kind in JUNGLE_TREES;

export interface Buttress {
  readonly turn: number;
  readonly tall: number;
  readonly reach: number;
  readonly bends: number;
  readonly thick: number;
  readonly sinks: number;
}

export interface Burl {
  readonly turn: number;
  readonly y: number;
  readonly wide: number;
  readonly swells: number;
}

export interface TreePlan {
  readonly recipe: TreeRecipe;
  readonly place: Place;
  readonly seed: number;
  readonly leanTurn: number;
  readonly buttresses: readonly Buttress[];
  readonly phases: readonly number[];
  readonly burls: readonly Burl[];
}

const PHASES = 9;
const BURLS = 11;
const SEEDS: Readonly<Record<GiantKind, number>> = { umbrella: 1009, spire: 2003, gnarled: 3001 };

const LIVED: readonly Place[] = ['old', 'sheltered', 'windblown'].map((life) => TREE_LIVES.find(({ name }) => name === life)!.place);

export const planTree = (kind: GiantKind, form: number): TreePlan => planFrom(JUNGLE_TREES[kind], SEEDS[kind] + form * 101, LIVED[form % LIVED.length]);

export const GIANT_HEARS = { burls: { aged: 0.7 }, reach: { aged: 0.08, damp: 0.1, shaded: -0.05 }, bends: { aged: 0.4 } } as const;

export function planFrom(recipe: TreeRecipe, seed: number, place: Place = PLACELESS): TreePlan {
  const dice = diceOf(seed, 1);
  const between = ([least, most]: Range): number => least + (most - least) * dice();
  const { count, tall, reach, bends, sinks } = recipe.buttresses;
  const many = Math.round(between(count));
  const buttresses = Array.from({ length: many }, (_, index): Buttress => ({
    turn: ((index + 0.42 * (dice() - 0.5)) / many) * 2 * Math.PI,
    tall: between(tall),
    reach: between(reach) * heardFrom(GIANT_HEARS.reach, place),
    bends: bends * 2 * (dice() - 0.5) * heardFrom(GIANT_HEARS.bends, place),
    thick: recipe.girth * (0.13 + 0.09 * dice()),
    sinks,
  }));
  const leanTurn = dice() * 2 * Math.PI;
  const phases = Array.from({ length: PHASES }, () => dice() * 2 * Math.PI);
  const burls = Array.from({ length: Math.round(BURLS * recipe.chaos * heardFrom(GIANT_HEARS.burls, place)) }, (): Burl => ({ turn: dice() * 2 * Math.PI, y: recipe.forks * (0.12 + 0.85 * dice()), wide: recipe.girth * (0.35 + 0.6 * dice()), swells: 0.12 + 0.3 * dice() }));
  return { recipe, place, seed, leanTurn, buttresses, phases, burls };
}

const PROFILE = 2.1;

const softly = (share: number, most: number): number => (share <= 1 ? share : 1 + (most - 1) * (1 - Math.exp((1 - share) / (most - 1))));
const unsoftened = (share: number, most: number): number => (share <= 1 ? share : 1 - (most - 1) * Math.log(1 - (share - 1) / (most - 1)));

export const buttressAt = ({ tall, reach, sinks }: Buttress, y: number): number => reach * softly(Math.max(0, 1 - y / tall) ** PROFILE, sinks);
export const crestAt = ({ tall, sinks }: Buttress, share: number): number => (share < sinks ? tall * (1 - unsoftened(share, sinks) ** (1 / PROFILE)) : -Infinity);

export const buttressTurnAt = ({ turn, bends, reach }: Buttress, metresOut: number): number => turn + bends * (Math.max(0, metresOut) / reach) ** 1.5 * 0.5;

export const FOOT_FLARES = 0.22;
const POSTS = { from: 0.15, every: 0.2, stepped: 0.42, girth: 0.48, past: 0.15 } as const;

export type Post = readonly [x: number, z: number, girth: number];
export type GroundUnder = (x: number, z: number) => number;
export const LEVEL: GroundUnder = () => 0;

export function postsOf({ recipe: { girth }, buttresses }: TreePlan, groundAt: GroundUnder = LEVEL): readonly Post[] {
  const foot = girth * (1 + FOOT_FLARES);
  return [
    [0, 0, girth * 1.35],
    ...buttresses.flatMap((buttress) => Array.from({ length: Math.ceil((buttress.sinks - POSTS.from) / POSTS.every) }, (_, index) => POSTS.from + POSTS.every * index).flatMap((share): readonly Post[] => {
      const out = buttress.reach * share;
      const turn = buttressTurnAt(buttress, out);
      const [x, z] = [Math.cos(turn) * (foot + out), Math.sin(turn) * (foot + out)];
      return crestAt(buttress, share - POSTS.past) - groundAt(x, z) > POSTS.stepped ? [[x, z, girth * POSTS.girth]] : [];
    })),
  ];
}
