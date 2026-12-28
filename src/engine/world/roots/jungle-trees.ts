/** @central What the giants of the jungle are, before any bark or leaf: how tall, where the first limbs leave the trunk, and where the buttresses stand, how far they reach and how they bend. The mesh grows its skin over these plans and the feet are stopped by the same ones, so nobody walks through a root that is drawn. Every kind has several forms, so that no two neighbours need be twins. Metres are those of a tree of size one. */
import { diceOf } from '../sanctuary-plan.ts';

export type GiantKind = 'umbrella' | 'spire' | 'gnarled';
type Range = readonly [least: number, most: number];

export interface TreeRecipe {
  readonly forms: number;
  readonly tall: number;
  readonly forks: number;
  readonly girth: number;
  readonly leans: number;
  readonly wanders: number;
  readonly chaos: number;
  readonly buttresses: { readonly count: Range; readonly tall: Range; readonly reach: Range; readonly bends: number };
  readonly limbs: { readonly count: number; readonly from: number; readonly long: Range; readonly rises: Range; readonly levels: number; readonly twists: number; readonly thick: Range; readonly tapers: number };
  readonly leaves: { readonly long: number; readonly per: number };
}

export const JUNGLE_TREES: Readonly<Record<GiantKind, TreeRecipe>> = {
  umbrella: {
    forms: 3, tall: 85, forks: 50, girth: 2.5, leans: 5, wanders: 2.6, chaos: 1,
    buttresses: { count: [6, 8], tall: [8, 14], reach: [5, 8.5], bends: 0.7 },
    limbs: { count: 35, from: 0.6, long: [13, 31], rises: [0.3, 1.5], levels: 0.24, twists: 0.24, thick: [0.18, 0.5], tapers: 0.1 },
    leaves: { long: 1.3, per: 1 },
  },
  spire: {
    forms: 2, tall: 120, forks: 94, girth: 2.2, leans: 6, wanders: 3, chaos: 0.85,
    buttresses: { count: [5, 7], tall: [9, 16], reach: [4.5, 7.5], bends: 0.6 },
    limbs: { count: 60, from: 0.4, long: [9, 22], rises: [0.05, 0.7], levels: 0.06, twists: 0.2, thick: [0.12, 0.34], tapers: 0.5 },
    leaves: { long: 1.25, per: 1.1 },
  },
  gnarled: {
    forms: 2, tall: 38, forks: 24, girth: 2.1, leans: 8, wanders: 4.2, chaos: 1.5,
    buttresses: { count: [5, 7], tall: [3.5, 7], reach: [4.5, 7.5], bends: 1.1 },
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
}

export interface Burl {
  readonly turn: number;
  readonly y: number;
  readonly wide: number;
  readonly swells: number;
}

export interface TreePlan {
  readonly recipe: TreeRecipe;
  readonly seed: number;
  readonly leanTurn: number;
  readonly buttresses: readonly Buttress[];
  readonly phases: readonly number[];
  readonly burls: readonly Burl[];
}

const PHASES = 9;
const BURLS = 11;
const SEEDS: Readonly<Record<GiantKind, number>> = { umbrella: 1009, spire: 2003, gnarled: 3001 };

export const planTree = (kind: GiantKind, form: number): TreePlan => planFrom(JUNGLE_TREES[kind], SEEDS[kind] + form * 101);

export function planFrom(recipe: TreeRecipe, seed: number): TreePlan {
  const dice = diceOf(seed, 1);
  const between = ([least, most]: Range): number => least + (most - least) * dice();
  const { count, tall, reach, bends } = recipe.buttresses;
  const many = Math.round(between(count));
  const buttresses = Array.from({ length: many }, (_, index): Buttress => ({
    turn: ((index + 0.42 * (dice() - 0.5)) / many) * 2 * Math.PI,
    tall: between(tall),
    reach: between(reach),
    bends: bends * 2 * (dice() - 0.5),
    thick: recipe.girth * (0.13 + 0.09 * dice()),
  }));
  const leanTurn = dice() * 2 * Math.PI;
  const phases = Array.from({ length: PHASES }, () => dice() * 2 * Math.PI);
  const burls = Array.from({ length: Math.round(BURLS * recipe.chaos) }, (): Burl => ({ turn: dice() * 2 * Math.PI, y: recipe.forks * (0.12 + 0.85 * dice()), wide: recipe.girth * (0.35 + 0.6 * dice()), swells: 0.12 + 0.3 * dice() }));
  return { recipe, seed, leanTurn, buttresses, phases, burls };
}

const PROFILE = 2.1;
const DEEPEST = 1.32;

export const buttressAt = ({ tall, reach }: Buttress, y: number): number => reach * Math.min(DEEPEST, Math.max(0, 1 - y / tall) ** PROFILE);

export const buttressTurnAt = ({ turn, bends, reach }: Buttress, metresOut: number): number => turn + bends * (Math.max(0, metresOut) / reach) ** 1.5 * 0.5;

const STANDS_AT = [0.15, 0.35, 0.55, 0.75] as const;

export type Post = readonly [x: number, z: number, girth: number];

export function postsOf({ recipe: { girth }, buttresses }: TreePlan): readonly Post[] {
  return [
    [0, 0, girth * 1.35],
    ...buttresses.flatMap((buttress) => STANDS_AT.map((share): Post => {
      const out = buttress.reach * share;
      const turn = buttressTurnAt(buttress, out);
      return [Math.cos(turn) * (girth + out), Math.sin(turn) * (girth + out), girth * 0.36];
    })),
  ];
}
