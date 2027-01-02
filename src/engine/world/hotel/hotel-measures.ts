/** @central The measures of the hotels inside the walls of the rift, and where each of them lies: `side` is the wall it is cut in, `sill` the middle of its front door, and `recipe` what it wishes otherwise than the others. How a hotel is cut is a recipe for world/burrow, whose space it uses: ahead goes into the wall, up is up, and aside runs along the wall, all in metres from the sill of the front door. */
import type { BurrowRecipe, BurrowSpot, StairMeasures } from '../burrow/index.ts';
import type { Spot } from '../roots/root-plan.ts';
import { WINDOW_SHAPE } from '../roots/window-shape.ts';

const WINDOW_SIZE = 1.45;
const CLEARS_THE_SKIN = 0.35;

export const HOTEL = {
  windowSize: WINDOW_SIZE,
  porch: { half: 4.4, from: -0.9, to: 6.4, paved: { half: 2.2, out: 4.6, thick: 0.3, reach: 2 }, lanterns: { aside: 1.62, up: 2.3, out: 0.42 } },
} as const;

export const HOTEL_RECIPE = {
  seed: 7,
  storey: 4.32,
  wall: 0.3,
  cover: 1.2,
  levels: [-1, 3],
  along: [-40, 40],
  into: [-16, 14],
  apart: 3.4,
  hall: { front: 0.5, deep: 9, wide: 9, tall: 7.9 },
  hallway: { wide: 2.1, tall: 2.95, winds: [2.4, 3.4] },
  stairs: { deep: 6.2, wide: 3, tall: 7.6, asides: [-14, 13, -17, 11] },
  gate: { half: 1.05, tall: 2.8, rise: 1.05 },
  door: { half: 0.55, tall: 2.25, rise: 0.4 },
  arch: { half: 0.8, tall: 2.6, rise: 0.8 },
  balcony: { half: 1.7, tall: 2.75, rise: 0.75 },
  window: { half: WINDOW_SHAPE.half * WINDOW_SIZE, tall: WINDOW_SHAPE.tall * WINDOW_SIZE, rise: WINDOW_SHAPE.half * WINDOW_SIZE, sill: 0.85, proud: WINDOW_SHAPE.proud + CLEARS_THE_SKIN, framed: (WINDOW_SHAPE.stone + WINDOW_SHAPE.sill.wider) * WINDOW_SIZE, deepest: 3.4 + CLEARS_THE_SKIN, uneven: 1.5, aside: 0.35, outlook: 14 },
  tries: 400,
  attempts: 20,
} as const satisfies BurrowRecipe;

export const HOTEL_STAIRS = { steps: 12, tread: 0.3, landing: 1.3, gap: 0.12, thick: 0.25, rail: 0.94 } as const satisfies StairMeasures;

export type HotelSpot = BurrowSpot;

export interface HotelSite {
  readonly side: 1 | -1;
  readonly sill: Spot;
  readonly recipe: Partial<BurrowRecipe>;
  readonly picture?: 'wall-house';
}

export const HOTEL_SITES = {
  dusk: { side: -1, sill: [-159, 35, 161], recipe: {} },
  dawn: { side: 1, sill: [128, -46, 76], recipe: { seed: 11, into: [-20, 14] } },
  house: { side: -1, sill: [-140, -28, 129], recipe: { seed: 3, levels: [0, 0], hall: { front: 0.5, deep: 6, wide: 7.2, tall: 4 } }, picture: 'wall-house' },
} as const satisfies Readonly<Record<string, HotelSite>>;

export type HotelName = keyof typeof HOTEL_SITES;
export const HOTEL_NAMES = Object.keys(HOTEL_SITES) as readonly HotelName[];

export const recipeOf = (name: HotelName): BurrowRecipe => ({ ...HOTEL_RECIPE, ...HOTEL_SITES[name].recipe });

export interface HotelPlacing {
  readonly inHotel: (spot: Spot) => HotelSpot;
  readonly inRift: (spot: HotelSpot) => Spot;
}

export function placingOf(name: HotelName): HotelPlacing {
  const { side, sill: [x, y, z] }: HotelSite = HOTEL_SITES[name];
  return {
    inHotel: (spot) => [side * (spot[0] - x), spot[1] - y, side * (z - spot[2])],
    inRift: ([ahead, up, aside]) => [x + side * ahead, y + up, z - side * aside],
  };
}
