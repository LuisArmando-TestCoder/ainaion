/** @central How a thrown stone moves with no air in its way: gravity pulls it to the middle of the world and weakens with the square of the distance, so one law carries a stone that drops at your feet, one that circles the planet and one that never comes back. The whole flight is worked out when the stone leaves the hand, and `stoneAt` reads it at any moment, forwards or backwards. */
import { add, cross, dot, length, mix, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { parameterOf, strengthAt } from '../gravity/pull.ts';
import { planetMass } from '../world/masses.ts';
import { FIRST_PLANET } from '../world/planets/first-planet.ts';

export const STONE = { stepSeconds: 1 / 60, goneAt: 8, upright: 1e-6, halvings: 12 } as const;

export interface StoneLand {
  readonly topAt: (direction: Vec3) => number;
  readonly highest: number;
}

export type FlightEnd = 'lands' | 'returns' | 'leaves';

export interface StoneFlight {
  readonly from: Vec3;
  readonly velocity: Vec3;
  readonly times: readonly number[];
  readonly places: readonly Vec3[];
  readonly end: FlightEnd;
  readonly seconds: number;
  readonly farthest: number;
}

const FULL_TURN = 2 * Math.PI;
const WORLD = planetMass(FIRST_PLANET);
const PULL = parameterOf(WORLD);

export const gravityAt = (radius: number): number => strengthAt(WORLD, radius);
export const circleSpeed = (radius: number): number => Math.sqrt(PULL / radius);
export const circleSeconds = (radius: number): number => (FULL_TURN * radius) / circleSpeed(radius);
export const escapeSpeed = (radius: number): number => Math.SQRT2 * circleSpeed(radius);
export const energyOf = (at: Vec3, velocity: Vec3): number => dot(velocity, velocity) / 2 - PULL / length(at);
export const angleBetween = (one: Vec3, other: Vec3): number => Math.atan2(length(cross(one, other)), dot(one, other));

const pulled = (at: Vec3): Vec3 => scale(at, -PULL / length(at) ** 3);

function shareUntil(isOver: (share: number) => boolean): number {
  let [low, high] = [0, 1];
  for (let halving = 0; halving < STONE.halvings; halving++) {
    const middle = (low + high) / 2;
    if (isOver(middle)) high = middle;
    else low = middle;
  }
  return high;
}

export function flightOf(from: Vec3, velocity: Vec3, land: StoneLand): StoneFlight {
  const start = length(from);
  const along = dot(velocity, normalize(from));
  const isUpright = dot(velocity, velocity) - along ** 2 < (STONE.upright * length(velocity)) ** 2;
  const isBound = energyOf(from, velocity) < 0;
  const isUnderLand = (at: Vec3): boolean => length(at) < land.highest && length(at) <= land.topAt(normalize(at));
  const times = [0];
  const places = [from];
  let [at, moving, pull, seconds, swept, farthest] = [from, velocity, pulled(from), 0, 0, start];
  const finished = (end: FlightEnd, next: Vec3, share: number, step: number): StoneFlight => {
    times.push(seconds + step * share);
    places.push(mix(at, next, share));
    return { from, velocity, times, places, end, seconds: seconds + step * share, farthest };
  };
  for (;;) {
    const step = STONE.stepSeconds * (length(at) / start) ** 1.5;
    const next = add(at, add(scale(moving, step), scale(pull, step ** 2 / 2)));
    const pullNext = pulled(next);
    const movingNext = add(moving, scale(add(pull, pullNext), step / 2));
    const [before, turned] = [at, isUpright ? 0 : angleBetween(at, next)];
    if (isUpright && dot(movingNext, next) < 0 && length(next) <= start) return finished('returns', next, shareUntil((share) => length(mix(before, next, share)) <= start), step);
    if (swept + turned >= FULL_TURN) return finished('returns', next, (FULL_TURN - swept) / turned, step);
    if (isUnderLand(next)) return finished('lands', next, shareUntil((share) => isUnderLand(mix(before, next, share))), step);
    if (!isBound && length(next) > STONE.goneAt * start) return finished('leaves', next, 1, step);
    [at, moving, pull, seconds, swept, farthest] = [next, movingNext, pullNext, seconds + step, swept + turned, Math.max(farthest, length(next))];
    times.push(seconds);
    places.push(at);
  }
}

export function sampleBefore(times: readonly number[], seconds: number): number {
  let [low, high] = [0, times.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (times[middle]! <= seconds) low = middle;
    else high = middle - 1;
  }
  return low;
}

export function stoneAt({ times, places }: StoneFlight, seconds: number): Vec3 {
  const index = sampleBefore(times, seconds);
  const next = places[index + 1];
  if (!next || seconds <= 0) return places[index]!;
  const [before, after] = [times[index]!, times[index + 1]!];
  const share = (seconds - before) / (after - before);
  return mix(places[index]!, next, share);
}
