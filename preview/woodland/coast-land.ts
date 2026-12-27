/** @central The misty coast: a sea, a beach, forested ridges that climb out of the mist, a river that cuts a gorge to the sea, and snowy volcanoes far behind. The land is one height function; pines are offered everywhere and placement-rules.ts keeps them apart, dry and off the sand. */
import { smoothstep } from '../../src/engine/math/smoothstep.ts';
import { fbm3, gradientNoise3 } from '../../src/engine/world/noise.ts';
import { type BiomeRules, type Candidate, type Placed } from '../../src/engine/world/placement-rules.ts';
import { diceOf } from '../../src/engine/world/sanctuary-plan.ts';
import { type Flat, frontierAt, sowFrontier } from '../../src/engine/world/woodland/index.ts';
import { PINE_REACH } from './valley-plants.ts';

export const COAST = { seed: 77, half: 420, inland: 620, beach: 26, tide: 0.5, ridge: 84, perSquare: 0.2 } as const;
export const BEACH_STAND: Flat = [-60, 14];
export const HEADLAND: Flat = [-190, 200];
export const MEADOW_STAND: Flat = [150, 346];
export const RIDGE_STAND: Flat = [-215, 330];

export const VOLCANOES: readonly { readonly at: Flat; readonly tall: number; readonly wide: number }[] = [{ at: [-620, 2050], tall: 560, wide: 430 }, { at: [900, 2500], tall: 420, wide: 380 }];
export const SNOW_FROM = 235;

const CLEARINGS: readonly (readonly [Flat, number])[] = [[BEACH_STAND, 9], [RIDGE_STAND, 9], [MEADOW_STAND, 9], [HEADLAND, 26], [[HEADLAND[0] - 36, HEADLAND[1] - 22], 32]];

export const toGorge = (x: number, z: number): number => Math.abs(x - 70 - 95 * gradientNoise3(z / 150, 0.5, 0.5, COAST.seed + 6) - 26 * gradientNoise3(z / 46, 0.5, 0.5, COAST.seed + 7));
const volcanoHeight = (x: number, z: number): number => VOLCANOES.reduce((most, { at, tall, wide }) => {
  const away = Math.hypot(x - at[0], z - at[1]) / wide;
  return Math.max(most, tall * Math.min(Math.exp(-1.5 * away) * (1 + 0.24 * fbm3(x / 190, 0.5, z / 190, COAST.seed + 8, 4) * Math.min(1, away * 2)), 0.87 + 0.5 * away) - tall * 0.05);
}, 0);

export const inlandFrom = (x: number, z: number): number => z - 46 * gradientNoise3(x / 170, 0.5, 0.5, COAST.seed) + 190 * smoothstep(300, 1500, Math.abs(x)) * gradientNoise3(x / 520, 3.5, 0.5, COAST.seed);

export function coastHeight(x: number, z: number): number {
  const inland = inlandFrom(x, z);
  if (inland < COAST.beach) return Math.max(-5, inland * 0.075 - 0.4);
  const folds = 1 - Math.abs(2 * fbm3(x / 520, 0.5, z / 360, COAST.seed + 1, 3));
  const wild = COAST.beach * 0.075 - 0.4 + smoothstep(COAST.beach, 330, inland) * COAST.ridge * folds + smoothstep(COAST.beach, 70, inland) * (3 + 5 * gradientNoise3(x / 26, 0.5, z / 26, COAST.seed + 2)) + volcanoHeight(x, z);
  const banks = smoothstep(13, 36, toGorge(x, z) + 6 * gradientNoise3(x / 11, 0.5, z / 11, COAST.seed + 9));
  return -2.5 + (wild + 2.5) * banks;
}

export const COAST_RULES: BiomeRules = {
  borders: [],
  elements: {
    stack: { room: { stem: 9, spread: 9, from: 0, to: 22 }, suits: [({ wet }) => wet >= 1] },
    stone: { room: { stem: 1.2, spread: 1.2, from: 0, to: 0.9 }, suits: [({ slope }) => slope < 1.2] },
    autumn: { room: { stem: 0.4, spread: 2.5, from: 2.4, to: 9.5 }, suits: [({ wet }) => wet < 0.5, ({ slope }) => slope < 1.2] },
    conifer: { room: { stem: 0.4, spread: PINE_REACH, from: 1, to: 15 }, suits: [({ wet }) => wet < 0.5, ({ slope }) => slope < 1.8] },
  },
};

export const MEADOW_RULES: BiomeRules = {
  borders: [],
  elements: {
    boulder: { room: { stem: 0.9, spread: 0.9, from: 0, to: 0.7 }, suits: [({ slope }) => slope < 1] },
    bloom: { room: { stem: 0.16, spread: 0.3, from: 0.2, to: 0.7 }, suits: [({ slope }) => slope < 1] },
  },
};
export const MEADOW = { half: 78, reach: 34 } as const;

export const insideForest = (x: number, z: number): number => Math.hypot(x - MEADOW_STAND[0], (z - MEADOW_STAND[1]) * 1.15) - MEADOW.reach;
export const COAST_FRONTIER = { forest: COAST_RULES, neighbour: MEADOW_RULES, insideAt: insideForest, seed: COAST.seed + 11 } as const;

const slopeAt = (x: number, z: number): number => Math.hypot(coastHeight(x + 1, z) - coastHeight(x - 1, z), coastHeight(x, z + 1) - coastHeight(x, z - 1)) / 2;

export const patchAt = (x: number, z: number): number => gradientNoise3(x / 44, 0.5, z / 44, COAST.seed + 4);
export const isAutumnPatch = (x: number, z: number): boolean => patchAt(x, z) > 0.2 + 0.3 * (1 - smoothstep(90, 190, Math.hypot(x - MEADOW_STAND[0], z - MEADOW_STAND[1])));

export function planCoast(): readonly Placed[] {
  const dice = diceOf(COAST.seed, 3);
  const spots = (count: number): readonly Flat[] => Array.from({ length: count }, () => [(dice() * 2 - 1) * COAST.half, dice() * COAST.inland - 30]);
  const isFree = ([x, z]: Flat): boolean => CLEARINGS.every(([[cx, cz], room]) => Math.hypot(x - cx, z - cz) > room);
  const offer = ([x, z]: Flat, size: number): Candidate => ({ spot: [x, 0, z], ground: { slope: slopeAt(x, z), wet: Math.max(1 - smoothstep(COAST.beach - 4, COAST.beach + 8, inlandFrom(x, z)), 1 - smoothstep(13, 20, toGorge(x, z))), light: 1 }, size });
  const inMeadow = (count: number): readonly Flat[] => Array.from({ length: count }, () => [MEADOW_STAND[0] + (dice() * 2 - 1) * MEADOW.half, MEADOW_STAND[1] + (dice() * 2 - 1) * MEADOW.half]);
  const blooms = (x: number, z: number): number => frontierAt(insideForest(x, z), x, z, COAST_FRONTIER.seed).blooms * smoothstep(-0.12, 0.12, gradientNoise3(x / 7, 0.5, z / 7, COAST.seed + 12));
  return sowFrontier(COAST_FRONTIER, (kind) => (kind === 'boulder' ? inMeadow(60).map((spot) => offer(spot, 0.3 + 0.8 * dice() ** 2))
    : kind === 'bloom' ? inMeadow(70000).filter(([x, z]) => dice() < Math.max(0.07, blooms(x, z))).map((spot) => offer(spot, 0.8 + 0.5 * dice()))
    : kind === 'stack'
    ? spots(900).map(([x, z]): Flat => [x, z * 0.3 - 60]).filter((spot) => inlandFrom(...spot) < -14 && inlandFrom(...spot) > -130 && dice() < 0.12).map((spot) => offer(spot, 0.35 + 0.75 * dice() ** 2))
    : kind === 'stone'
    ? spots(2600).filter((spot) => isFree(spot) && Math.abs(inlandFrom(...spot) - 9) < 13).map((spot) => offer(spot, 0.4 + dice() ** 3))
    : spots((kind === 'autumn' ? 0.5 : 1) * COAST.perSquare * 2 * COAST.half * COAST.inland).filter((spot) => isFree(spot) && (kind === 'autumn') === isAutumnPatch(...spot)).map((spot) => offer(spot, 0.6 + 0.65 * dice()))));
}
