/** @central What floats toward Jupiter over the plateau: a belt of haze, the broken land that hangs in it, and seven kinds of beings that fly there, each after an animal of Costa Rica: the quetzal, the glass frog, the blue morpho, the manta and the hammerheads of Cocos Island, the golden eyelash viper and the headlight beetle. Every flight is a closed round that is reckoned from the clock alone, so nothing is stored or stepped. */
import { diceOf } from '../sanctuary-plan.ts';
import type { Spot } from './root-plan.ts';

export const HAZE_BELT = { middle: [-10, 292, 450], reach: [330, 62, 300] } as const;

export const FLOATING_KINDS = ['quetzal', 'glassFrog', 'morpho', 'manta', 'hammerhead', 'viper', 'beetle', 'rock', 'islet'] as const;
export type FloatingKind = (typeof FLOATING_KINDS)[number];

interface Flight {
  readonly size: readonly [number, number];
  readonly metresPerSecond: number;
  readonly flap: number;
  readonly beats: number;
  readonly waves: number;
  readonly follows: boolean;
  readonly together: number;
  readonly apart: number;
  readonly round: readonly [number, number];
  readonly climbs: number;
  readonly half: number;
  readonly fromBelow: boolean;
}

export const FLIGHTS: Readonly<Record<Exclude<FloatingKind, 'rock' | 'islet'>, Flight>> = {
  quetzal: { size: [2.2, 3], metresPerSecond: 7, flap: 0.75, beats: 5.2, waves: 0.32, follows: true, together: 1, apart: 0, round: [45, 90], climbs: 9, half: 9, fromBelow: true },
  glassFrog: { size: [2.2, 3.6], metresPerSecond: 1.1, flap: 0.3, beats: 1.1, waves: 0.12, follows: false, together: 1, apart: 0, round: [14, 34], climbs: 5, half: 1.6, fromBelow: false },
  morpho: { size: [1.5, 3.2], metresPerSecond: 3.4, flap: 1.05, beats: 3.1, waves: 0.18, follows: false, together: 1, apart: 0, round: [18, 46], climbs: 6, half: 1.8, fromBelow: false },
  manta: { size: [6, 9], metresPerSecond: 5, flap: 0.42, beats: 0.85, waves: 0.14, follows: false, together: 1, apart: 0, round: [80, 150], climbs: 14, half: 2.4, fromBelow: true },
  hammerhead: { size: [3, 3.8], metresPerSecond: 4.4, flap: 0.05, beats: 1.6, waves: 0.12, follows: true, together: 9, apart: 11, round: [70, 110], climbs: 8, half: 1.5, fromBelow: true },
  viper: { size: [1.5, 2], metresPerSecond: 3, flap: 0.25, beats: 2, waves: 0.75, follows: true, together: 1, apart: 0, round: [30, 60], climbs: 10, half: 9, fromBelow: false },
  beetle: { size: [0.34, 0.6], metresPerSecond: 1.8, flap: 0.5, beats: 26, waves: 0, follows: false, together: 12, apart: 9, round: [9, 20], climbs: 3, half: 1, fromBelow: false },
};

export type FlyingKind = keyof typeof FLIGHTS;

interface Haunt {
  readonly middle: Spot;
  readonly spread: Spot;
  readonly count: Readonly<Partial<Record<FlyingKind, number>>>;
}

export const HAUNTS: readonly Haunt[] = [
  { middle: [-10, 285, 420], spread: [190, 26, 170], count: { quetzal: 3, glassFrog: 4, morpho: 6, manta: 4, hammerhead: 1, viper: 2, beetle: 2 } },
  { middle: [345, 183, 505], spread: [60, 5, 80], count: { quetzal: 1, glassFrog: 4, morpho: 5, manta: 1, hammerhead: 1, viper: 1, beetle: 3 } },
  { middle: [215, 200, 85], spread: [40, 3, 40], count: { quetzal: 2, glassFrog: 2, morpho: 5, viper: 1, beetle: 2 } },
];

export const DEBRIS = { rocks: 120, islets: 13, rock: [0.8, 5.5], islet: [9, 24], drifts: 1.6, reach: 0.95, seenFromBelow: 7 } as const;

export const FLOATING_ROW_FLOATS = 16;

export interface FloatingRun {
  readonly kind: FloatingKind;
  readonly first: number;
  readonly count: number;
  readonly centre: Spot;
  readonly radius: number;
  readonly isSeenFromBelow: boolean;
}

export interface Floating {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly runs: readonly FloatingRun[];
}

export const floatingSeed = 611;
const TURN = 2 * Math.PI;

export function setAfloat(seed: number = floatingSeed): Floating {
  const dice = diceOf(seed, 5);
  const between = ([low, high]: readonly [number, number]): number => low + (high - low) * dice();
  const around = (): number => 2 * dice() - 1;
  const rows: number[] = [];
  const runs: FloatingRun[] = [];
  const put = (run: Omit<FloatingRun, 'first' | 'count'>, laid: readonly (readonly number[])[]): void => {
    runs.push({ ...run, first: rows.length / FLOATING_ROW_FLOATS, count: laid.length });
    laid.forEach((row) => rows.push(...row));
  };
  for (const { middle, spread, count } of HAUNTS) {
    for (const kind of Object.keys(count) as FlyingKind[]) {
      const { size, metresPerSecond, flap, beats, waves, follows, together, apart, round, climbs, half, fromBelow } = FLIGHTS[kind];
      for (let flock = 0; flock < count[kind]!; flock++) {
        const centre: Spot = [middle[0] + spread[0] * around(), middle[1] + spread[1] * around() + size[1], middle[2] + spread[2] * around()];
        const reach = between(round);
        const [long, wide] = [reach, reach * (0.65 + 0.35 * dice())];
        const [phase, way] = [dice() * TURN, dice() < 0.5 ? -1 : 1];
        const rises = climbs * Math.min(1, reach / round[1] + 0.3);
        const laid = Array.from({ length: together }, () => {
          const own = together > 1 ? 1 : 0;
          const place = centre.map((metres, axis) => metres + own * apart * (axis === 1 ? 0.5 : 1) * around());
          const large = between(size);
          return [...place, phase + (own * apart * around() * 1.4) / reach, long, rises, wide, (way * metresPerSecond * (0.92 + 0.16 * dice() * (1 - own))) / reach, large, dice(), flap, beats * (0.85 + 0.3 * dice()), waves, follows ? 1 : 0, dice(), FLOATING_KINDS.indexOf(kind)];
        });
        put({ kind, centre, radius: 1.3 * Math.hypot(long, wide) + rises * 1.5 + apart * 1.7 + size[1] * half, isSeenFromBelow: fromBelow }, laid);
      }
    }
  }
  const { rocks, islets, rock, islet, drifts, reach, seenFromBelow } = DEBRIS;
  const adrift = (kind: 'rock' | 'islet', sizes: readonly [number, number], bunch: number, many: number): void => {
    for (let group = 0; group < many; group++) {
      const [turn, out] = [dice() * TURN, Math.sqrt(dice()) * reach];
      const centre = HAZE_BELT.middle.map((metres, axis) => metres + HAZE_BELT.reach[axis]! * [Math.cos(turn) * out, around() * 0.6 * Math.sqrt(1 - out * out), Math.sin(turn) * out][axis]!) as unknown as Spot;
      const loose = bunch > 1 ? 30 : 0;
      const laid = Array.from({ length: bunch }, () => {
        const large = sizes[0] + (sizes[1] - sizes[0]) * dice() ** 2.2;
        return [centre[0] + loose * around(), centre[1] + 0.5 * loose * around(), centre[2] + loose * around(), dice() * TURN, drifts, drifts, drifts, 0.05 + 0.06 * dice(), large, dice(), 0, 0, 0, 0, dice(), 0];
      });
      put({ kind, centre, radius: loose * 1.6 + sizes[1] * 1.8 + drifts * 2, isSeenFromBelow: group < seenFromBelow }, laid);
    }
  };
  adrift('rock', rock, 10, rocks / 10);
  adrift('islet', islet, 1, islets);
  return { rows: Float32Array.from(rows), runs };
}
