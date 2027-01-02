/** @central The room a hoverboard rides in, wherever there is stone over it: a cave, a tunnel, a corridor. `floorAlong` follows the floor from a place whose height is known to the next one, so a gallery that falls or climbs is felt as itself and never as the storey above or below it; `roofOver` says how high the stone hangs. `neverReaching` is the law for all that grows with speed in there: it goes ahead as it is asked while it is small and comes ever slower toward its limit, and `keptWithin` uses it for how thick a ramp gets above the middle. `roomToward` says how much is left in any direction before the body meets stone. */
import { add, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Solid } from './surface.ts';

export const RIDE_ROOM = { eye: 0.9, stride: 0.25, climbs: 4, drops: 6, halvings: 6, headroom: 2.35, leastUpright: 0.25, looksUp: 24, shoulders: 0.45, feels: 4 } as const;

function halvedTo(isShut: (metres: number) => boolean, open: number, shut: number): number {
  let [free, held] = [open, shut];
  for (let halving = 0; halving < RIDE_ROOM.halvings; halving++) {
    const middle = (free + held) / 2;
    if (isShut(middle)) held = middle;
    else free = middle;
  }
  return held;
}

export function floorAlong(isSolid: Solid, direction: Vec3, near: number): number {
  const { eye, stride, climbs, drops } = RIDE_ROOM;
  const up = normalize(direction);
  const isShut = (high: number): boolean => isSolid(scale(up, high));
  const from = near + eye;
  if (isShut(from)) {
    for (let high = from + stride; high < near + climbs; high += stride) if (!isShut(high)) return halvedTo(isShut, high, high - stride);
    return near + climbs;
  }
  for (let high = from - stride; high > near - drops; high -= stride) if (isShut(high)) return halvedTo(isShut, high + stride, high);
  return near - drops;
}

export function roofOver(isSolid: Solid, floor: Vec3, most: number): number {
  const up = normalize(floor);
  const base = length(floor);
  const isShut = (high: number): boolean => isSolid(scale(up, base + high));
  for (let high: number = RIDE_ROOM.eye; high < most; high += RIDE_ROOM.stride) if (isShut(high)) return halvedTo(isShut, high - RIDE_ROOM.stride, high);
  return most;
}

export const neverReaching = (wanted: number, limit: number): number => (limit === Infinity ? wanted : limit <= 0 ? 0 : limit * (1 - Math.exp(-wanted / limit)));

export interface Kept {
  readonly height: number;
  readonly steepness: number;
}

export function keptWithin(raised: number, room: number): Kept {
  const middle = room / 2;
  if (middle <= 0) return { height: 0, steepness: 0 };
  if (raised <= middle) return { height: raised, steepness: 1 };
  const left = Math.exp(1 - raised / middle);
  return { height: middle * (2 - left), steepness: left };
}

export function roomToward(isSolid: Solid, from: Vec3, way: Vec3, keeps: number = RIDE_ROOM.shoulders): number {
  const { stride, feels } = RIDE_ROOM;
  const isShut = (out: number): boolean => isSolid(add(from, scale(way, out)));
  if (isShut(0)) return -keeps;
  for (let out: number = stride; out < feels + keeps; out += stride) if (isShut(out)) return halvedTo(isShut, out - stride, out) - keeps;
  return Infinity;
}
