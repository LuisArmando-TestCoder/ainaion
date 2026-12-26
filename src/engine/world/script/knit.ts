/** @central The signs everything in the caves is written with, knitted stitch by stitch in the font Yarndings 20. Only its small letters are used, because several of its capitals are crosses. A sign stands on y = 0 and is one unit tall. `knitField` says how far a point is from the wool of a sign: below zero in it, above zero outside, and exact up to KNIT.known stitches. */
import { YARNDINGS } from './yarndings.ts';

export const KNIT = { stitches: 20, known: 3 } as const;
export const LATIN = 'abcdefghijklmnopqrstuvwxyz';
export const MARKS = '.,!?:;-\'';
export const EMBLEM = 'i';
export const LETTER_TOP = 1;
export const SPACE_WIDTH = 0.42;

export interface Sign {
  readonly width: number;
  readonly rows: readonly number[];
}

export const SCRIPT: Readonly<Record<string, Sign>> = Object.fromEntries(
  Object.entries(YARNDINGS).map(([sign, { across, rows }]) => [sign, { width: across / KNIT.stitches, rows: rows.split(' ').map((row) => Number.parseInt(row, 16)) }]),
);

export const canWrite = (text: string): boolean => [...text.toLowerCase()].every((sign) => sign === ' ' || sign in SCRIPT);

const isKnitted = ({ rows }: Sign, across: number, down: number): boolean =>
  across >= 0 && across < KNIT.stitches && down >= 0 && down < KNIT.stitches && ((rows[down]! >> (KNIT.stitches - 1 - across)) & 1) === 1;

const outsideOf = (stitch: number, at: number): number => Math.max(stitch - at, 0, at - stitch - 1);

export function knitField(sign: Sign): (x: number, y: number) => number {
  const { stitches, known } = KNIT;
  return (x, y) => {
    const [across, down] = [x * stitches, (LETTER_TOP - y) * stitches];
    const [column, row] = [Math.floor(across), Math.floor(down)];
    const isInWool = isKnitted(sign, column, row);
    let nearest: number = known;
    for (let below = row - known; below <= row + known; below++) {
      for (let beside = column - known; beside <= column + known; beside++) {
        if (isKnitted(sign, beside, below) === isInWool) continue;
        nearest = Math.min(nearest, Math.hypot(outsideOf(beside, across), outsideOf(below, down)));
      }
    }
    return (isInWool ? -nearest : nearest) / stitches;
  };
}
