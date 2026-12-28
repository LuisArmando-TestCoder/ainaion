/** @central The river of the far cave. It rises in a pool below the vine, runs through the long hall, rests in the lake round the tree of light, goes on past the foot of the mountain and sinks away at the end of the gallery of glowworms. All of it lies at one level, so one mirrored view serves the whole, and it is never deeper than one can wade. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3, smoothMin } from '../noise.ts';
import { courseThrough } from './far-course.ts';

export const FAR_WATER = {
  level: -265.2,
  deep: 1.05,
  bank: 0.42,
  joins: 1.2,
  bareAbove: 0.12,
  course: [
    { at: [12, 82], half: 7 },
    { at: [11, 56], half: 5 },
    { at: [6, 30], half: 4.4 },
    { at: [2, -4], half: 5.5 },
    { at: [-8, -44], half: 6 },
    { at: [-20, -90], half: 8 },
    { at: [-30, -150], half: 12 },
    { at: [-68, -194], half: 7 },
    { at: [-104, -226], half: 5 },
    { at: [-134, -244], half: 5 },
    { at: [-190, -229], half: 6 },
    { at: [-254, -243], half: 5.5 },
    { at: [-300, -243], half: 4.5 },
    { at: [-331, -206], half: 4.6 },
    { at: [-340, -150], half: 5.6 },
    { at: [-332, -80], half: 4.6 },
    { at: [-341, -14], half: 5.6 },
    { at: [-337, 26], half: 5 },
  ],
  lake: { at: [-28, -150], reach: 39, frays: 7, fraysOver: 26, islet: 11.5 },
  speed: [0.7, 0.08],
} as const;

const W = FAR_WATER;
export const RIVER = courseThrough(W.course.map(({ at: [x, z], half }) => ({ at: [x, z] as const, marks: [half] })));

const [WEST, EAST, SOUTH, NORTH] = [Math.min(...RIVER.spots.map(({ at }) => at[0])), W.lake.at[0] + W.lake.reach, W.lake.at[1] - W.lake.reach, Math.max(...RIVER.spots.map(({ at }) => at[1]))];
const MARGIN = 24;
export const RIVER_BOX = { min: [WEST - MARGIN, Math.min(SOUTH, ...RIVER.spots.map(({ at }) => at[1])) - MARGIN], max: [EAST + MARGIN, NORTH + MARGIN] } as const;

const pastLake = (x: number, z: number): number => {
  const { at, reach, frays, fraysOver, islet } = W.lake;
  const metres = Math.hypot(x - at[0], z - at[1]);
  return Math.max(metres - reach - frays * gradientNoise3(x / fraysOver, 0.5, z / fraysOver, 947), islet - metres);
};

export function pastFarWater(x: number, z: number): number {
  const here = RIVER.nearest(x, z);
  const inIslet = W.lake.islet - Math.hypot(x - W.lake.at[0], z - W.lake.at[1]);
  return Math.min(pastLake(x, z), Math.max(here ? here.aside - here.marks[0]! : Infinity, inIslet));
}

export function farBed(floor: number, x: number, z: number): number {
  const past = pastFarWater(x, z);
  const bed = past >= 0 ? W.level + past * W.bank : W.level - W.deep * smoothstep(0, 4.5, -past);
  return past > (floor - W.level) / W.bank + 2 * W.joins ? floor : smoothMin(floor, bed, W.joins);
}

export const farSpeed = (x: number, z: number): number => W.speed[0] + (W.speed[1] - W.speed[0]) * (1 - smoothstep(0, 14, pastLake(x, z)));

export const isUnderFarWater = ([x, y, z]: readonly [x: number, y: number, z: number]): boolean => y < W.level + W.bareAbove && y > W.level - 2 * W.deep - 1 && pastFarWater(x, z) < W.joins;
