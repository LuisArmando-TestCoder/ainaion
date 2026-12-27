/** @central The medusas of the last white cave. They hang calm in three rings, one inside the other, from above the little white giant that waits there to the ceiling. Making a friend of it sets them going: seconds after, the lowest begin to circle its place, then the higher ones, each ring at one pace so that none ever meets another. MEDUSA_TOWER says where they hang and MEDUSA_SWIRL how the turning begins and how fast it gets; the shader reads the same numbers. */
import { smoothstep } from '../noise.ts';
import { diceOf } from '../sanctuary-plan.ts';
import type { CaveCreature } from './cave-life.ts';
import { CHAMBERS } from './cave-look.ts';
import type { Spot } from './cave-plan.ts';
import type { CaveShape } from './cave-shape.ts';

export const MEDUSA_TOWER = {
  seed: 53,
  rings: [
    { orbit: 2.7, from: 6.8, count: 12, size: [0.5, 0.95], pace: 1.5 },
    { orbit: 5.3, from: 4.4, count: 19, size: [0.6, 1.25], pace: 1.2 },
    { orbit: 8, from: 3.4, count: 26, size: [0.7, 1.6], pace: 1 },
  ],
  roams: [0.35, 0.6],
  paces: [0.5, 0.8],
  uneven: 0.5,
  wall: 0.5,
  roof: 3.4,
  bell: 0.42,
  shines: { every: 3, power: 1.1 },
} as const;

export const LITTLE_ONES_ROOM = { clear: 3 } as const;

export const MEDUSA_SWIRL = { perSecond: 0.1, gathers: 16, spreads: 3.2, wave: 0.45, trails: 0.32 } as const;

export const isClearOfLittleOne = ({ plan }: Pick<CaveShape, 'plan'>, [x, , z]: Spot): boolean => {
  const [middleX, , middleZ] = plan.places.at(-1)!.at;
  return Math.hypot(x - middleX, z - middleZ) > LITTLE_ONES_ROOM.clear;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const DIRECTIONS = 32;

export function swirlOf(secondsSince: number, above: number): { readonly turned: number; readonly share: number } {
  const since = Math.max(0, secondsSince - Math.max(0, above) / MEDUSA_SWIRL.spreads);
  const begun = Math.min(1, since / MEDUSA_SWIRL.gathers);
  return { turned: MEDUSA_SWIRL.perSecond * (MEDUSA_SWIRL.gathers * (begun ** 3 - begun ** 4 / 2) + Math.max(0, since - MEDUSA_SWIRL.gathers)), share: smoothstep(0, 1, begun) };
}

function isRingFree({ column, rock }: CaveShape, [x, , z]: Spot, y: number, orbit: number): boolean {
  return Array.from({ length: DIRECTIONS }, (_, index) => (index / DIRECTIONS) * 2 * Math.PI).every((angle) => {
    const here = column(x + Math.cos(angle) * orbit, z + Math.sin(angle) * orbit);
    return here !== undefined && rock(here, y) < 0;
  });
}

function highestFor(shape: CaveShape, at: Spot, from: number, reach: number): number {
  let up = from;
  while (isRingFree(shape, at, at[1] + up + 0.5, reach)) up += 0.5;
  return up - MEDUSA_TOWER.roof;
}

export function medusasOf(shape: CaveShape): CaveCreature[] {
  const { rings, roams, paces, uneven, wall, bell, seed } = MEDUSA_TOWER;
  const place = shape.plan.places.at(-1)!;
  const dice = diceOf(seed, 1);
  const between = ([low, high]: readonly [number, number]): number => low + (high - low) * dice();
  return rings.flatMap(({ orbit, from, count, size, pace }, ring) => {
    const top = highestFor(shape, place.at, from, orbit + roams[1] + bell * size[1] + wall);
    return Array.from({ length: count }, (_, index): CaveCreature => {
      const angle = index * GOLDEN + ring;
      const up = from + ((top - from) * (index + uneven * dice())) / (count - 1 + uneven);
      return { kind: 'jelly', home: [place.at[0] + Math.cos(angle) * orbit, place.at[1] + up, place.at[2] + Math.sin(angle) * orbit], out: [0, 1, 0], roams: between(roams), size: between(size), pace: between(paces), phase: dice(), depth: CHAMBERS.length - 1, swirls: { orbit, pace } };
    });
  });
}
