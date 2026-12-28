/** @central Lets one cloth fall to rest: points joined by threads that do not stretch, threads across the squares that resist shear, and longer ones that resist folding, moved by Verlet steps under gravity with a little air to slow them. The cloth is pinned in pleats on a rod under the ceiling and on a rod on the wall, and falls freely against the wall below. It runs once, while the world is built; in the world the cloths only keep the shape found here. */
import { GRAVITY } from '../gravity/pull.ts';
import { createRng } from '../rng/index.ts';
import { type Cut, type Drape, HANGINGS } from '../world/hangings.ts';

export const DRAPE = { stepSeconds: 1 / 120, steps: 620, passes: 16, gravity: GRAVITY, keeps: 0.972, shear: 0.35, bend: 0.12, ruffled: 0.012 } as const;

export function drapeCloth({ reach, drop, own }: Cut): Drape {
  const { across, spacing, wide, gathered, pleats, pleatDeep, slack, tail } = HANGINGS;
  const arch = Math.hypot(reach, drop) * slack;
  const bend = Math.round(arch / spacing);
  const rows = bend + Math.round(tail / spacing) + 1;
  const columns = across + 1;
  const random = createRng(own * 7919);
  const at = new Float64Array(rows * columns * 3);
  const before = new Float64Array(at.length);
  const pinned = new Uint8Array(rows * columns);
  const cell = wide / across;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const share = column / across - 0.5;
      const pleat = pleatDeep * Math.cos(share * pleats * 2 * Math.PI + own);
      const isTail = row > bend;
      const along = Math.min(1, row / bend);
      const spot = (row * columns + column) * 3;
      const isPinned = row === 0 || row === bend;
      const ruffle = isPinned ? 0 : DRAPE.ruffled * (random() * 2 - 1);
      at[spot] = reach * along + (row === bend ? -Math.abs(pleat) * 0.4 : ruffle);
      at[spot + 1] = -drop * along - (isTail ? (row - bend) * spacing : 0) + (row === 0 ? pleat : ruffle - (isPinned || isTail ? 0 : 0.35 * Math.sin(along * Math.PI)));
      at[spot + 2] = wide * share * gathered;
      pinned[row * columns + column] = isPinned ? 1 : 0;
    }
  }
  before.set(at);
  const threads: number[] = [];
  const strengths: number[] = [];
  const join = (row: number, column: number, down: number, right: number, metres: number, strength: number): void => {
    if (row + down >= rows || column + right >= columns || column + right < 0) return;
    threads.push(row * columns + column, (row + down) * columns + column + right);
    strengths.push(metres, strength);
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      join(row, column, 1, 0, spacing, 1);
      join(row, column, 0, 1, cell, 1);
      join(row, column, 1, 1, Math.hypot(spacing, cell), DRAPE.shear);
      join(row, column, 1, -1, Math.hypot(spacing, cell), DRAPE.shear);
      join(row, column, 2, 0, 2 * spacing, DRAPE.bend);
      join(row, column, 0, 2, 2 * cell, DRAPE.bend);
    }
  }
  const falls = DRAPE.gravity * DRAPE.stepSeconds ** 2;
  for (let step = 0; step < DRAPE.steps; step++) {
    for (let point = 0; point < pinned.length; point++) {
      if (pinned[point]) continue;
      for (let axis = 0; axis < 3; axis++) {
        const spot = point * 3 + axis;
        const now = at[spot]!;
        at[spot] = now + (now - before[spot]!) * DRAPE.keeps - (axis === 1 ? falls : 0);
        before[spot] = now;
      }
    }
    for (let pass = 0; pass < DRAPE.passes; pass++) {
      for (let thread = 0; thread < threads.length; thread += 2) {
        const [a, b] = [threads[thread]!, threads[thread + 1]!];
        const [freeA, freeB] = [1 - pinned[a]!, 1 - pinned[b]!];
        if (freeA + freeB === 0) continue;
        const [p, q] = [a * 3, b * 3];
        const [x, y, z] = [at[q]! - at[p]!, at[q + 1]! - at[p + 1]!, at[q + 2]! - at[p + 2]!];
        const metres = Math.sqrt(x * x + y * y + z * z) || 1e-9;
        const pull = (strengths[thread + 1]! * (metres - strengths[thread]!)) / metres / (freeA + freeB);
        at[p] = at[p]! + x * pull * freeA;
        at[p + 1] = at[p + 1]! + y * pull * freeA;
        at[p + 2] = at[p + 2]! + z * pull * freeA;
        at[q] = at[q]! - x * pull * freeB;
        at[q + 1] = at[q + 1]! - y * pull * freeB;
        at[q + 2] = at[q + 2]! - z * pull * freeB;
      }
      for (let point = 0; point < pinned.length; point++) at[point * 3] = Math.min(at[point * 3]!, reach + 0.03);
    }
  }
  return { rows, points: Float32Array.from(at) };
}
