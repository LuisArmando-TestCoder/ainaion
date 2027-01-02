/** @central How a coarse net says where every point of the finest net is, so that a cloth is always drawn on one and the same mesh. A place between coarse points lies on a smooth curve through the four nearest along the weft and along the warp, and a curve runs straight on past a hem. Each finest point knows its sixteen coarse ones and their weights beforehand. */
import { type ClothNet, cornerAt, type PanelNet } from './net.ts';

const NEIGHBOURS = 16;

export interface Spread {
  readonly from: Int32Array;
  readonly weights: Float64Array;
}

interface OnCurve {
  readonly step: number;
  readonly weight: number;
}

function curveAt(step: number, steps: number, finer: number): readonly OnCurve[] {
  const first = Math.min(steps - 1, Math.floor(step / finer));
  const t = step / finer - first;
  const [before, here, next, after] = [t * (-0.5 + t * (1 - 0.5 * t)), 1 + t * t * (-2.5 + 1.5 * t), t * (0.5 + t * (2 - 1.5 * t)), t * t * (-0.5 + 0.5 * t)];
  const [hasBefore, hasAfter] = [first > 0, first + 2 <= steps];
  return [
    { step: hasBefore ? first - 1 : first, weight: hasBefore ? before : 0 },
    { step: first, weight: here + (hasBefore ? 0 : 2 * before) - (hasAfter ? 0 : after) },
    { step: first + 1, weight: next + (hasAfter ? 0 : 2 * after) - (hasBefore ? 0 : before) },
    { step: hasAfter ? first + 2 : first, weight: hasAfter ? after : 0 },
  ];
}

const panelOf = (panels: readonly PanelNet[], corner: number): number => panels.findLastIndex(({ first }) => first <= corner);

export function spreadOf(coarse: ClothNet, fine: ClothNet): Spread {
  const from = new Int32Array(fine.points * NEIGHBOURS);
  const weights = new Float64Array(fine.points * NEIGHBOURS);
  fine.cornerOf.forEach((corner, point) => {
    const panel = panelOf(fine.panels, corner);
    const [small, large] = [fine.panels[panel]!, coarse.panels[panel]!];
    const finer = small.columns / large.columns;
    const [column, row] = [(corner - small.first) % (small.columns + 1), Math.floor((corner - small.first) / (small.columns + 1))];
    const across = curveAt(column, large.columns, finer);
    curveAt(row, large.rows, finer).forEach((down, j) => across.forEach((aside, i) => {
      from[(point * 4 + j) * 4 + i] = coarse.pointOf[cornerAt(large, aside.step, down.step)]!;
      weights[(point * 4 + j) * 4 + i] = aside.weight * down.weight;
    }));
  });
  return { from, weights };
}

export function spreadOut({ from, weights }: Spread, coarse: Float64Array): Float64Array {
  const fine = new Float64Array((from.length / NEIGHBOURS) * 3);
  for (let point = 0; point < fine.length / 3; point++) {
    let [x, y, z] = [0, 0, 0];
    for (let index = point * NEIGHBOURS; index < (point + 1) * NEIGHBOURS; index++) {
      const [weight, k] = [weights[index]!, from[index]! * 3];
      x += weight * coarse[k]!;
      y += weight * coarse[k + 1]!;
      z += weight * coarse[k + 2]!;
    }
    fine[point * 3] = x;
    fine[point * 3 + 1] = y;
    fine[point * 3 + 2] = z;
  }
  return fine;
}

export function pickedFrom(coarse: ClothNet, fine: ClothNet, values: Float64Array): Float64Array {
  const picked = new Float64Array(coarse.points * 3);
  coarse.cornerOf.forEach((corner, point) => {
    const { panel } = coarse.places[corner]!;
    const [large, small] = [coarse.panels[panel]!, fine.panels[panel]!];
    const finer = small.columns / large.columns;
    const [column, row] = [(corner - large.first) % (large.columns + 1), Math.floor((corner - large.first) / (large.columns + 1))];
    const k = fine.pointOf[cornerAt(small, column * finer, row * finer)]! * 3;
    for (let axis = 0; axis < 3; axis++) picked[point * 3 + axis] = values[k + axis]!;
  });
  return picked;
}
