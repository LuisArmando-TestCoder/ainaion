/** @central The stream on the floor of the rift. It comes wandering out of the haze, goes round the foot of the great root and rests in a pool where the way down ends, all at one level, so one mirrored view serves the whole of it. The bed is cut into the floor by `underStream`, never deeper than one can wade, and whatever is sown asks `isUnderWater` first. */
import { smoothstep } from '../../math/smoothstep.ts';
import { smoothMin } from '../noise.ts';
import type { Spot } from './root-plan.ts';

export const RIFT_WATER = {
  level: -148.4,
  deep: 0.95,
  runs: [-320, 36],
  half: 5.5,
  wanders: [{ by: 11, metres: 173, from: 0.6 }, { by: 4, metres: 61, from: 2.1 }],
  roundRoot: { at: -20, long: 34, by: -36 },
  pool: { at: 26, long: 22, wider: 11, aside: 4 },
  bank: 0.42,
  joins: 1.2,
  bareAbove: 0.12,
  speed: [0.85, 0.12],
} as const;

const W = RIFT_WATER;
const [SPRINGS, ENDS] = W.runs;
const TURN = 2 * Math.PI;
const hill = (z: number, { at, long }: { readonly at: number; readonly long: number }): number => Math.exp(-(((z - at) / long) ** 2));

export function streamMiddle(z: number): number {
  const pooled = hill(z, W.pool);
  const free = 1 - Math.min(1, pooled + hill(z, W.roundRoot));
  return W.wanders.reduce((sum, { by, metres, from }) => sum + by * free * Math.sin((z / metres) * TURN + from), W.roundRoot.by * hill(z, W.roundRoot) * (1 - pooled) + W.pool.aside * pooled);
}

export const streamHalf = (z: number): number => W.half + W.pool.wider * hill(z, W.pool);

export const streamSpeed = (z: number): number => W.speed[0] + (W.speed[1] - W.speed[0]) * hill(z, W.pool);

interface Reach {
  readonly middle: number;
  readonly half: number;
  readonly leans: number;
}

const reaches: readonly Reach[] = Array.from({ length: ENDS - SPRINGS + 2 }, (_, metre) => {
  const z = SPRINGS + metre;
  return { middle: streamMiddle(z), half: streamHalf(z), leans: 1 / Math.hypot(1, streamMiddle(z + 0.5) - streamMiddle(z - 0.5)) };
});

export function pastStream(x: number, z: number): number {
  const held = Math.max(SPRINGS, Math.min(ENDS, z));
  const metre = Math.floor(held - SPRINGS);
  const share = held - SPRINGS - metre;
  const [from, to] = [reaches[metre]!, reaches[metre + 1]!];
  const aside = (x - from.middle - (to.middle - from.middle) * share) * (from.leans + (to.leans - from.leans) * share);
  const beyond = z - held;
  return (beyond === 0 ? Math.abs(aside) : Math.hypot(aside, beyond)) - from.half - (to.half - from.half) * share;
}

export function streamBed(x: number, z: number): number {
  const past = pastStream(x, z);
  if (past >= 0) return W.level + past * W.bank;
  const half = streamHalf(Math.max(SPRINGS, Math.min(ENDS, z)));
  return W.level - W.deep * smoothstep(0, 0.8, -past / half);
}

const reachesFloor = (floor: number): number => (floor - W.level) / W.bank + 2 * W.joins;

export function underStream(floor: number, x: number, z: number): number {
  if (z > ENDS + 60 || Math.abs(x) > 80) return floor;
  return pastStream(x, z) > reachesFloor(floor) ? floor : smoothMin(floor, streamBed(x, z), W.joins);
}

export const isUnderWater = ([x, y, z]: Spot): boolean => y < W.level + W.bareAbove && pastStream(x, z) < W.joins;
