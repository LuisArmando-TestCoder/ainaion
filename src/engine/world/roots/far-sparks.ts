/** @central Every small light of the far caves, sown once. The glowworms are dots of shining silk on the bare ceiling: a few over the river, more in the passages, and a whole sky of them in the long gallery, gathered in drifts as real ones are. The butterflies are tiny, blue and few, and fly low over the grass of the mountain and the shore of the lake. The embers glow warm where the way comes to the water, and the lamp burns in the small temple. After them come the lamps by the ways of the rift, which lit-ways.ts places, and the lights over its white flowers, from light-flowers.ts. A spark is where it is, how large it is, and three numbers of its own. */
import { gradientNoise3 } from '../noise.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { FAR_CAVE, farFloor, ROUTE } from './far-cave.ts';
import { FAR_TEMPLE } from './far-temple.ts';
import { CAVE_RIVER, FAR_LAKE } from './cave-rivers.ts';
import type { WayLamp } from './lit-ways.ts';
import type { Spot } from './root-plan.ts';

export const FAR_SPARKS = {
  worms: {
    stretches: [{ from: 60, to: 300, count: 260 }, { from: 330, to: 560, count: 420 }, { from: 560, to: 870, count: 3400 }, { from: 870, to: 960, count: 500 }],
    size: [0.02, 0.06], step: 1, farthest: 60, lowest: 5, drifts: { metres: 7, from: 0.32, to: 0.72, noise: 953 }, off: 0.07, hugs: 0.4,
  },
  butterflies: { onMountain: 30, byLake: 12, reach: [12, 62], ashore: [1.5, 9], size: [0.05, 0.085] },
  embers: { count: 16, at: [-30, -108], reach: 9, size: [0.012, 0.03] },
  lamp: 0.5,
  seed: 5003,
} as const;

export const SPARK_FLOATS = 8;

export interface FarSparks {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly dots: number;
  readonly butterflies: number;
  readonly lamps: number;
}

export const SPARK_KINDS = { worm: 0, ember: 1, lamp: 2, butterfly: 3, bloom: 4 } as const;

type Stone = (x: number, y: number, z: number) => number;
type Row = readonly number[];

const S = FAR_SPARKS;
const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;

function ceilingFrom(stone: Stone, [x, y, z]: Spot, [ax, ay, az]: Spot): Spot | undefined {
  const { step, farthest, off } = S.worms;
  for (let metres: number = step; metres < farthest; metres += step) {
    if (stone(x + ax * metres, y + ay * metres, z + az * metres) <= 0) continue;
    let [open, shut] = [metres - step, metres];
    for (let halving = 0; halving < 7; halving++) {
      const middle = (open + shut) / 2;
      if (stone(x + ax * middle, y + ay * middle, z + az * middle) > 0) shut = middle;
      else open = middle;
    }
    return [x + ax * (open - off), y + ay * (open - off), z + az * (open - off)];
  }
  return undefined;
}

function worms(stone: Stone): Row[] {
  const { stretches, size, lowest, drifts, hugs } = S.worms;
  const dice = diceOf(S.seed, 1);
  const rows: Row[] = [];
  for (const { from, to, count } of stretches) {
    const spots = ROUTE.spots.filter(({ along }) => along >= from && along <= to);
    for (let tried = 0, hung = 0; tried < count * 5 && hung < count; tried++) {
      const { at: [x, z], marks: [half, , floor] } = spots[Math.floor(dice() * spots.length)]!;
      const [turn, rises] = [dice() * 2 * Math.PI, 0.22 + 0.78 * dice()];
      const flat = Math.sqrt(1 - rises * rises);
      const foot: Spot = [x + (dice() - 0.5) * half!, floor! + lowest, z + (dice() - 0.5) * half!];
      if (stone(...foot) > 0) continue;
      const at = ceilingFrom(stone, foot, [Math.cos(turn) * flat, rises, Math.sin(turn) * flat]);
      if (!at || stone(...at) < -hugs) continue;
      const drift = 0.5 + gradientNoise3(at[0] / drifts.metres, at[1] / drifts.metres, at[2] / drifts.metres, drifts.noise);
      if (dice() > (drift - drifts.from) / (drifts.to - drifts.from)) continue;
      rows.push([...at, between(size, dice() ** 3), SPARK_KINDS.worm, dice(), 0.25 + 0.75 * dice() ** 2, dice()]);
      hung++;
    }
  }
  return rows;
}

function butterflies(): Row[] {
  const { onMountain, byLake, reach, ashore, size } = S.butterflies;
  const dice = diceOf(S.seed, 2);
  const rows: Row[] = [];
  const release = (x: number, z: number): void => {
    rows.push([x, farFloor(x, z), z, between(size, dice()), SPARK_KINDS.butterfly, dice(), dice(), dice()]);
  };
  const { mountain: { at: top }, islet: { at: lake } } = FAR_CAVE;
  while (rows.length < onMountain) {
    const [turn, out] = [dice() * 2 * Math.PI, between(reach, Math.sqrt(dice()))];
    release(top[0] + Math.cos(turn) * out, top[1] + Math.sin(turn) * out);
  }
  for (let tried = 0; tried < 600 && rows.length < onMountain + byLake; tried++) {
    const [x, z] = [lake[0] + (dice() - 0.5) * 110, lake[1] + (dice() - 0.5) * 100];
    const past = CAVE_RIVER.toBank(x, z);
    if (past > ashore[0] && past < ashore[1]) release(x, z);
  }
  return rows;
}

function embers(): Row[] {
  const { count, at, reach, size } = S.embers;
  const dice = diceOf(S.seed, 3);
  return Array.from({ length: count }, (): Row => {
    const [x, z] = [at[0] + (dice() - 0.5) * 2 * reach, at[1] + (dice() - 0.5) * reach];
    return [x, Math.max(farFloor(x, z), FAR_LAKE.level) + 0.15, z, between(size, dice()), SPARK_KINDS.ember, dice(), dice(), dice()];
  });
}

export function sowFarSparks(stone: Stone, wayLamps: readonly WayLamp[]): FarSparks {
  const dots = [...worms(stone), ...embers(), [...FAR_TEMPLE.lamp, S.lamp, SPARK_KINDS.lamp, 0, 1, 0]];
  const flying = butterflies();
  const lamps = wayLamps.map(({ at, halo, kind }, nth): Row => [...at, halo, kind, (nth * 0.618034) % 1, 1, 0]);
  return { rows: Float32Array.from([...dots, ...flying, ...lamps].flat()), dots: dots.length, butterflies: flying.length, lamps: lamps.length };
}
