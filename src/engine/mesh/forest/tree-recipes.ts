/** @central What makes one tree unlike another. A recipe is a table of ranges, and every tree model rolls its own numbers from them, so a new kind of tree is a new row and never new code. TREE_RECIPES says how each kind stands: the crowned ones as stems that part and fill a crown, the leaning ones as trunks that lie over from one foot. GREENERY says what grows on it. RECIPE_HEARS and GREENERY_HEARS say how the place and the years of a tree bend those ranges: a tree among others goes up slender, one in the open spreads and is swept by the wind, and an old one is stout, gnarled and half dead. All lengths are metres for a tree of size one. */
import { heardFrom, type Hears, PLACELESS, type Place } from '../../mappings/places/index.ts';
import type { TreeKind } from '../../world/forest.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import { inRange, type Range } from '../sanctuary/polar.ts';

export type Rolled<Shape> = { readonly [Name in keyof Shape]: Shape[Name] extends Range ? number : Shape[Name] };

export interface CrownRecipe {
  readonly grows: 'crowned';
  readonly stems: Range;
  readonly stemRise: Range;
  readonly stemSpreads: Range;
  readonly stemTurns: Range;
  readonly stemWide: Range;
  readonly sleeveWide: Range;
  readonly clumps: Range;
  readonly crownWide: Range;
  readonly crownTop: Range;
  readonly crownFalls: Range;
  readonly unevenness: Range;
  readonly windswept: Range;
  readonly clumpWide: Range;
  readonly clumpFlat: Range;
  readonly pointsPerClump: Range;
  readonly deadBoughs: Range;
  readonly gnarls: Range;
}

export interface LeaningRecipe {
  readonly grows: 'leaning';
  readonly trunks: Range;
  readonly long: Range;
  readonly wide: Range;
  readonly narrows: Range;
  readonly leans: Range;
  readonly straightens: Range;
  readonly bends: Range;
  readonly clumps: Range;
  readonly clumpWide: Range;
  readonly clumpFlat: Range;
  readonly clumpsReach: Range;
  readonly pointsPerClump: Range;
  readonly gnarls: Range;
}

export const TREE_RECIPES = {
  crown: {
    grows: 'crowned',
    stems: [3, 5.99],
    stemRise: [2.3, 3.3],
    stemSpreads: [1.1, 2.3],
    stemTurns: [-1.4, 1.4],
    stemWide: [0.26, 0.34],
    sleeveWide: [0.46, 0.58],
    clumps: [13, 18.99],
    crownWide: [3.7, 4.9],
    crownTop: [6.5, 8.2],
    crownFalls: [1.9, 3.4],
    unevenness: [0.45, 1],
    windswept: [0, 1.5],
    clumpWide: [1.2, 1.6],
    clumpFlat: [0.5, 0.75],
    pointsPerClump: [16, 24],
    deadBoughs: [4, 10],
    gnarls: [0.22, 0.4],
  },
  umbrella: {
    grows: 'crowned',
    stems: [1, 3.99],
    stemRise: [4.3, 5.8],
    stemSpreads: [0.7, 2.4],
    stemTurns: [-1, 1],
    stemWide: [0.25, 0.34],
    sleeveWide: [0.36, 0.44],
    clumps: [13, 18.99],
    crownWide: [4.4, 5.6],
    crownTop: [8, 9.4],
    crownFalls: [0.5, 1.5],
    unevenness: [0.2, 0.6],
    windswept: [0, 2.2],
    clumpWide: [1.3, 1.7],
    clumpFlat: [0.26, 0.38],
    pointsPerClump: [12, 18],
    deadBoughs: [1, 5],
    gnarls: [0.14, 0.26],
  },
  weeper: {
    grows: 'crowned',
    stems: [2, 3.99],
    stemRise: [3.2, 4.2],
    stemSpreads: [0.6, 1.3],
    stemTurns: [-0.8, 0.8],
    stemWide: [0.24, 0.32],
    sleeveWide: [0.36, 0.44],
    clumps: [11, 14.99],
    crownWide: [2.9, 3.9],
    crownTop: [7.2, 8.8],
    crownFalls: [2.2, 3.2],
    unevenness: [0.3, 0.7],
    windswept: [0, 1],
    clumpWide: [1.1, 1.45],
    clumpFlat: [0.5, 0.7],
    pointsPerClump: [12, 18],
    deadBoughs: [0, 2],
    gnarls: [0.1, 0.2],
  },
  sapling: {
    grows: 'crowned',
    stems: [1, 2.99],
    stemRise: [1.5, 2.2],
    stemSpreads: [0.1, 0.45],
    stemTurns: [-0.8, 0.8],
    stemWide: [0.08, 0.11],
    sleeveWide: [0.11, 0.15],
    clumps: [6, 9.99],
    crownWide: [1.1, 1.8],
    crownTop: [3.8, 5.2],
    crownFalls: [1.6, 2.6],
    unevenness: [0.3, 0.7],
    windswept: [0, 0.6],
    clumpWide: [0.65, 0.95],
    clumpFlat: [0.7, 0.95],
    pointsPerClump: [8, 12],
    deadBoughs: [0, 1],
    gnarls: [0.1, 0.24],
  },
  leaner: {
    grows: 'leaning',
    trunks: [1, 3.99],
    long: [8, 10.6],
    wide: [0.46, 0.6],
    narrows: [0.55, 0.7],
    leans: [0.42, 0.8],
    straightens: [-0.25, 0.7],
    bends: [-0.7, 0.7],
    clumps: [4, 6.99],
    clumpWide: [1.4, 2],
    clumpFlat: [0.36, 0.6],
    clumpsReach: [1.7, 2.5],
    pointsPerClump: [11, 17],
    gnarls: [0.14, 0.28],
  },
} as const satisfies Record<TreeKind, CrownRecipe | LeaningRecipe>;

export const RECIPE_HEARS: Readonly<Partial<Record<keyof CrownRecipe | keyof LeaningRecipe, Hears>>> = {
  stemRise: { shaded: 0.22, cold: -0.15, aged: -0.1 },
  stemSpreads: { shaded: -0.35, aged: 0.25 },
  stemWide: { aged: 0.25, shaded: -0.15, rich: 0.1 },
  sleeveWide: { aged: 0.15, shaded: -0.1 },
  clumps: { rich: 0.15, aged: -0.12 },
  crownWide: { shaded: -0.22, aged: 0.1, rich: 0.1 },
  crownTop: { shaded: 0.06, cold: -0.12, rich: 0.04 },
  unevenness: { aged: 0.4, shaded: -0.2 },
  windswept: { shaded: -0.9, cold: 0.3 },
  deadBoughs: { aged: 0.9, shaded: 0.3, rich: -0.3 },
  gnarls: { aged: 0.5, cold: 0.3, shaded: -0.25, rich: -0.1 },
  wide: { aged: 0.15, rich: 0.05 },
  long: { shaded: 0.05, aged: 0.1 },
  leans: { steep: 0.2, aged: 0.12 },
  bends: { aged: 0.35, shaded: -0.2 },
};

export const TREE_ROOTS = {
  count: [5, 9.99],
  spread: [2.2, 4.6],
  risesBy: { sleeve: 1.6, leaning: 0.5 },
  buried: 0.3,
  wide: 0.48,
  fine: 0.07,
  tapers: 0.8,
  winds: 0.35,
  nodes: 12,
  leaves: { from: 0.12, to: 0.5, by: 0.22, thin: 0.55 },
  forks: { levels: 0, from: [0.3, 0.5], opens: [0.5, 0.9], keeps: 0.75, long: [0.8, 1.1] },
} as const;

export interface GreeneryRecipe {
  readonly sprigs: Range;
  readonly leafLong: Range;
  readonly leafSlim: Range;
  readonly droops: Range;
  readonly streamers: Range;
  readonly strands: Range;
  readonly tufts: Range;
  readonly ferns: Range;
  readonly rosettes: Range;
  readonly creepers: Range;
  readonly mossy: Range;
}

export const GREENERY = {
  crown: { sprigs: [1350, 1700], leafLong: [0.22, 0.3], leafSlim: [0.4, 0.52], droops: [0, 0.3], streamers: [0, 0], strands: [4, 16], tufts: [120, 320], ferns: [1, 4], rosettes: [1, 4], creepers: [0, 90], mossy: [0.3, 0.55] },
  umbrella: { sprigs: [1100, 1450], leafLong: [0.2, 0.28], leafSlim: [0.34, 0.46], droops: [0, 0.2], streamers: [0, 0], strands: [4, 20], tufts: [80, 240], ferns: [1, 4], rosettes: [2, 6], creepers: [0, 260], mossy: [0.26, 0.5] },
  weeper: { sprigs: [420, 560], leafLong: [0.2, 0.26], leafSlim: [0.26, 0.34], droops: [0.7, 1.1], streamers: [150, 210], strands: [0, 6], tufts: [180, 420], ferns: [2, 6], rosettes: [0, 3], creepers: [0, 160], mossy: [0.45, 0.68] },
  sapling: { sprigs: [260, 380], leafLong: [0.19, 0.26], leafSlim: [0.4, 0.55], droops: [0, 0.35], streamers: [0, 0], strands: [0, 0], tufts: [0, 40], ferns: [0, 0], rosettes: [0, 0], creepers: [0, 0], mossy: [0.05, 0.3] },
  leaner: { sprigs: [420, 720], leafLong: [0.22, 0.3], leafSlim: [0.4, 0.55], droops: [0.1, 0.6], streamers: [0, 0], strands: [60, 95], tufts: [1500, 2300], ferns: [8, 15], rosettes: [3, 8], creepers: [300, 560], mossy: [0.62, 0.85] },
} as const satisfies Record<TreeKind, GreeneryRecipe>;

export const GREENERY_HEARS: Readonly<Partial<Record<keyof GreeneryRecipe, Hears>>> = {
  sprigs: { rich: 0.1, aged: -0.12 },
  leafLong: { shaded: 0.12, damp: 0.05, cold: -0.1 },
  strands: { aged: 0.6, damp: 0.3 },
  tufts: { damp: 0.4, shaded: 0.3, aged: 0.4 },
  ferns: { damp: 0.5, shaded: 0.3, aged: 0.5 },
  rosettes: { damp: 0.3, aged: 0.5 },
  creepers: { aged: 0.5, damp: 0.2, shaded: 0.2 },
  mossy: { damp: 0.3, shaded: 0.2, aged: 0.2 },
};

const isRange = (value: unknown): value is Range => Array.isArray(value);
export const rolled = <Shape extends object>(shape: Shape, dice: Dice, hears: Readonly<Partial<Record<string, Hears>>> = {}, place: Place = PLACELESS): Rolled<Shape> =>
  Object.fromEntries(Object.entries(shape).map(([name, value]) => [name, isRange(value) ? inRange(value, dice) * heardFrom(hears[name], place) : value])) as Rolled<Shape>;
