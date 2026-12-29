/** @central The lakes of a country. A lake lies where water would gather: on the most level ground in the bowl of its hills, with high land close by to stand upside down in it, off every river, off every path that was there before it (`offWays`) and off the rim of the country. Nobody places one. It is laid as a short and very wide line of the same points a river has, only that nothing runs in them, so its bed, its banks, the sand, the wading and the mirror are those of the rivers. The line lies along the way the ground is most level and winds a little, and its halves wander, so no lake is a circle. LAKES holds every knob. */
import { mappedPatiently, type Patient } from '../../math/patience.ts';
import { gradientNoise3 } from '../noise.ts';
import type { Flat } from '../woodland/stream.ts';
import { type NetPlan, netOver } from './country.ts';
import type { RiverNet, RiverPoint } from './river-net.ts';

export const LAKES = {
  offRivers: 170, offWays: 135, offRim: 300, apart: 700, overSea: 1.5,
  looks: { ways: 16, shore: 100, bowl: 200, heights: 280 },
  worth: { bowl: 1, heights: 0.1, uneven: 3 },
  points: 13, long: 88, half: 45, ends: 0.55, wanders: { half: 0.16, aside: 17, over: 1.5 },
  deep: 4.2, under: 0.55, lowest: 0.25, laps: 0.22, salt: 611, stride: 64,
} as const;

export interface Lake {
  readonly line: readonly RiverPoint[];
  readonly middle: Flat;
  readonly along: Flat;
  readonly level: number;
}

export interface LakeGround {
  readonly country: NetPlan;
  readonly heightAt: (at: Flat) => number;
  readonly isOpen: (at: Flat) => boolean;
  readonly seaLevel: number;
  readonly rivers: RiverNet;
  readonly ways: readonly Flat[];
  readonly seed: number;
  readonly most: number;
}

const L = LAKES;
const ringOf = ([x, z]: Flat, metres: number): readonly Flat[] => Array.from({ length: L.looks.ways }, (_, way): Flat => {
  const turn = (way / L.looks.ways) * 2 * Math.PI;
  return [x + metres * Math.cos(turn), z + metres * Math.sin(turn)];
});
const meanOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const apart = ([ax, az]: Flat, [bx, bz]: Flat): number => Math.hypot(ax - bx, az - bz);

function lineThrough(middle: Flat, [ax, az]: Flat, level: number, seed: number): readonly RiverPoint[] {
  const wander = (share: number, turn: number): number => gradientNoise3(share * L.wanders.over, turn + 0.5, 0.5, seed + L.salt);
  return Array.from({ length: L.points }, (_, index): RiverPoint => {
    const share = (2 * index) / (L.points - 1) - 1;
    const [ahead, aside] = [share * L.long, 2 * L.wanders.aside * wander(share, 1)];
    const half = L.half * (1 - (1 - L.ends) * share ** 2) * (1 + 2 * L.wanders.half * wander(share, 2));
    return { at: [middle[0] + ax * ahead - az * aside, middle[1] + az * ahead + ax * aside], level, half, deep: L.deep, speed: L.laps, white: 0, leaves: 0, carved: 0 };
  });
}

export function* findLakesPatiently({ country, heightAt, isOpen, seaLevel, rivers, ways: older, seed, most }: LakeGround): Patient<readonly Lake[]> {
  if (most === 0) return [];
  const net = netOver(country);
  const heights = yield* mappedPatiently(Array.from({ length: net.places }, (_, place) => net.flatOf(place)), heightAt, L.stride);
  const heightNear = (at: Flat): number => heights[net.placeAt(at)]!;
  const banks = rivers.lines.flat();
  const worthOf = (at: Flat): number => {
    const here = heightNear(at);
    const shore = [at, ...ringOf(at, L.looks.shore), ...ringOf(at, L.looks.shore / 2)].map(heightNear);
    const hills = ringOf(at, L.looks.heights).map(heightNear);
    return L.worth.bowl * (meanOf(ringOf(at, L.looks.bowl).map(heightNear)) - here) + L.worth.heights * (Math.max(...hills) - here) - L.worth.uneven * (Math.max(...shore) - Math.min(...shore));
  };
  const mayLie = (at: Flat): boolean =>
    Math.max(Math.abs(at[0] - (country.middle?.[0] ?? 0)), Math.abs(at[1] - (country.middle?.[1] ?? 0))) < country.half - L.offRim
    && heightNear(at) > seaLevel + L.overSea
    && [at, ...ringOf(at, L.looks.shore)].every(isOpen)
    && banks.every((bank) => apart(bank.at, at) - bank.half > L.offRivers)
    && older.every((way) => apart(way, at) > L.offWays);
  const spots = (yield* mappedPatiently(heights, (_, place) => {
    const at = net.flatOf(place);
    return mayLie(at) ? [{ at, worth: worthOf(at) }] : [];
  }, L.stride)).flat().toSorted((one, other) => other.worth - one.worth);
  const middles = spots.reduce<readonly Flat[]>((kept, { at }) => (kept.length < most && kept.every((other) => apart(other, at) > L.apart) ? [...kept, at] : kept), []);
  return yield* mappedPatiently(middles, (middle, own): Lake => {
    const ways = ringOf([0, 0], 1).slice(0, L.looks.ways / 2);
    const unevenAlong = ([ax, az]: Flat): number => [-1, -0.5, 0.5, 1].reduce((sum, share) => sum + Math.abs(heightAt([middle[0] + ax * share * L.looks.shore, middle[1] + az * share * L.looks.shore]) - heightAt(middle)), 0);
    const along = ways.reduce((best, way) => (unevenAlong(way) < unevenAlong(best) ? way : best));
    const drawn = lineThrough(middle, along, 0, seed + own);
    const shore = drawn.flatMap(({ at: [x, z], half }) => [-1, 1].map((side) => heightAt([x - along[1] * side * half, z + along[0] * side * half]))).toSorted((one, other) => one - other);
    const level = shore[Math.floor(L.lowest * shore.length)]! - L.under;
    return { line: drawn.map((point) => ({ ...point, level })), middle, along, level };
  }, 1);
}

export function boxRound({ line }: Pick<Lake, 'line'>, over: number): { readonly min: Flat; readonly max: Flat } {
  const farthest = (axis: 0 | 1, side: -1 | 1): number => side * Math.max(...line.map(({ at, half }) => side * at[axis] + half + over));
  return { min: [farthest(0, -1), farthest(1, -1)], max: [farthest(0, 1), farthest(1, 1)] };
}
