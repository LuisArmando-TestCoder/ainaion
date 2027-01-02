/** @central Cloth that hangs, lies or is stretched, and anything else that is one bent sheet. `drapedFaces` is told where the sheet is for every share across and down it, lays a grid over that, and takes the way it looks from its neighbours, always away from the spot said to be behind it, however the room is turned or mirrored, so that whoever asks writes only the form. `hungFolds` is that form for a curtain: folds that are shallow at its rail and deepen on their way down. */
import { cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { SweptCorner } from './swept.ts';

export type SheetAt = (across: number, down: number) => Vec3;

const STEP = 1e-3;

export function drapedFaces(at: SheetAt, behind: Vec3, [columns, rows]: readonly [number, number], lay: (corners: readonly SweptCorner[]) => void): void {
  const wayAt = (across: number, down: number): Vec3 => {
    const [beside, below] = [across > 0.5 ? -STEP : STEP, down > 0.5 ? -STEP : STEP];
    const here = at(across, down);
    const way = cross(sub(at(across + beside, down), here), sub(at(across, down + below), here));
    return length(way) < 1e-12 ? [0, 1, 0] : normalize(scale(way, Math.sign(dot(way, sub(here, behind))) || 1));
  };
  const grid = Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: columns + 1 }, (__, column): SweptCorner => ({ at: at(column / columns, row / rows), normal: wayAt(column / columns, row / rows) })));
  grid.slice(1).forEach((under, row) => under.slice(1).forEach((corner, column) => lay([grid[row]![column]!, grid[row]![column + 1]!, corner, under[column]!])));
}

export const hungFolds = (folds: number, deep: number) => (across: number, down: number): number => deep * (0.35 + 0.65 * down) * (Math.sin(across * folds * 2 * Math.PI) + 0.3 * Math.sin(across * folds * 4.6 * Math.PI + 1.3));
