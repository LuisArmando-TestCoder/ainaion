/** @central Settles the corners of a sign on a smooth wall of the caves, so that a wall packed with thousands of signs costs two triangles each. A corner goes along the way the sign looks until it meets the rock and stays a hair in front of it. A rough wall needs layWriting, which cuts the paint out of the rock itself. */
import type { Spot } from '../../world/cave/cave-plan.ts';
import type { CaveShape } from '../../world/cave/cave-shape.ts';
import type { WallSign } from '../../world/cave/cave-writing.ts';
import { layFlat } from '../script/flat-ink.ts';
import type { WritingMesh } from './writing-mesh.ts';

export const SMOOTH_WALL = { proud: 0.05, steps: 5, roughest: 0.05 } as const;

const outBy = (spot: Spot, out: Spot, metres: number): Spot => [spot[0] + out[0] * metres, spot[1] + out[1] * metres, spot[2] + out[2] * metres];

export function layOnSmoothWall(signs: readonly WallSign[], shape: CaveShape): WritingMesh {
  const inRock = ([x, y, z]: Spot): number => {
    const column = shape.column(x, z);
    return column ? shape.rock(column, y) : 0;
  };
  const settled = (corner: Spot, out: Spot): Spot => {
    let spot = corner;
    for (let step = 0; step < SMOOTH_WALL.steps; step++) spot = outBy(spot, out, inRock(spot));
    return outBy(spot, out, SMOOTH_WALL.proud);
  };
  return layFlat(signs, settled);
}
