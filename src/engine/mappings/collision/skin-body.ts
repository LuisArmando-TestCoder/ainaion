/** @central A body made of the closed skin that is drawn, whatever its form: the very triangles of the mesh, kept where the mesh keeps them. `skinsIn` finds the closed skins one mesh is laid of, and `skinOf` makes a body of one: a point is within when a ray that leaves it goes out of the skin oftener than in, and the metres are those to the nearest triangle. What a ray can meet is found on a grid across its way, which is laid the first time somebody is near. */
import type { Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody, TOUCHED_BODY } from './body.ts';
import { together } from './joining.ts';
import { metresToTriangle } from './triangles.ts';

export const SKIN_BODY = { finest: 0.05, widens: 0.6, patch: 8, tilts: [0.0371, 0.0193] } as const;

export interface DrawnMesh {
  readonly metres: Float32Array;
  readonly floats: number;
  readonly triangles: Uint32Array;
}

export interface SkinSpan {
  readonly from: number;
  readonly to: number;
}

const CORNER = 3;

export function skinsIn({ triangles }: DrawnMesh, isWanted: (corner: number) => boolean): readonly SkinSpan[] {
  const skins: { from: number; to: number }[] = [];
  let last = -1;
  for (let at = 0; at < triangles.length; at += CORNER) {
    const [one, other, third] = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
    const isNew = Math.min(one, other, third) > last;
    last = Math.max(last, one, other, third);
    if (!isWanted(one)) continue;
    if (isNew || skins.length === 0) skins.push({ from: at, to: at + CORNER });
    else skins.at(-1)!.to = at + CORNER;
  }
  return skins;
}

function ballOf(corners: Float64Array, from: number, to: number): Pick<LayeredBody, 'middle' | 'reach'> {
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let at = from; at < to; at++) {
    low[at % CORNER] = Math.min(low[at % CORNER]!, corners[at]!);
    high[at % CORNER] = Math.max(high[at % CORNER]!, corners[at]!);
  }
  const middle = low.map((least, axis) => (least + high[axis]!) / 2) as unknown as Vec3;
  let reach = 0;
  for (let at = from; at < to; at += CORNER) reach = Math.max(reach, Math.hypot(corners[at]! - middle[0], corners[at + 1]! - middle[1], corners[at + 2]! - middle[2]));
  return { middle, reach };
}

function cornersOf({ metres, floats, triangles }: DrawnMesh, { from, to }: SkinSpan): Float64Array {
  const corners = new Float64Array((to - from) * CORNER);
  for (let at = from; at < to; at++) for (let axis = 0; axis < CORNER; axis++) corners[(at - from) * CORNER + axis] = metres[triangles[at]! * floats + axis]!;
  return corners;
}

const ballRound = (mesh: DrawnMesh, span: SkinSpan): Pick<LayeredBody, 'middle' | 'reach'> => ballOf(cornersOf(mesh, span), 0, (span.to - span.from) * CORNER);

interface SkinGrid {
  readonly isInside: (at: Vec3) => boolean;
  readonly nearest: (at: Vec3, within: number) => number;
}

function patchesOf(corners: Float64Array): readonly LayeredBody[] {
  const size = SKIN_BODY.patch * CORNER * CORNER;
  return Array.from({ length: Math.ceil(corners.length / size) }, (_, patch) => {
    const [first, end] = [patch * size, Math.min(corners.length, (patch + 1) * size)];
    return {
      ...ballOf(corners, first, end),
      outside: (at, within) => {
        let least = within;
        for (let corner = first; corner < end; corner += CORNER * CORNER) least = Math.min(least, metresToTriangle(corners, at, corner, corner + CORNER, corner + 2 * CORNER));
        return least;
      },
    };
  });
}

const acrossRay = (x: number, y: number, z: number): readonly [number, number] => [y - SKIN_BODY.tilts[0] * x, z - SKIN_BODY.tilts[1] * x];

function gridOf(corners: Float64Array): SkinGrid {
  const count = corners.length / CORNER;
  const places = new Float64Array(count * 2);
  for (let corner = 0; corner < count; corner++) places.set(acrossRay(corners[corner * CORNER]!, corners[corner * CORNER + 1]!, corners[corner * CORNER + 2]!), corner * 2);
  const spanOf = (first: number, count: number, side: 0 | 1): readonly [number, number] => {
    let [least, most] = [Infinity, -Infinity];
    for (let corner = first; corner < first + count; corner++) {
      least = Math.min(least, places[corner * 2 + side]!);
      most = Math.max(most, places[corner * 2 + side]!);
    }
    return [least, most];
  };
  const [[left, right], [foot, head]] = [spanOf(0, count, 0), spanOf(0, count, 1)];
  const cell = Math.max(SKIN_BODY.finest, Math.sqrt(((right - left) * (head - foot) * CORNER) / (count)) * SKIN_BODY.widens);
  const [columns, rows] = [Math.floor((right - left) / cell) + 1, Math.floor((head - foot) / cell) + 1];
  const held: number[][] = Array.from({ length: columns * rows }, () => []);
  for (let corner = 0; corner < count; corner += CORNER) {
    const [across, over] = [spanOf(corner, CORNER, 0), spanOf(corner, CORNER, 1)];
    for (let row = Math.floor((over[0] - foot) / cell); row <= Math.floor((over[1] - foot) / cell); row++) for (let column = Math.floor((across[0] - left) / cell); column <= Math.floor((across[1] - left) / cell); column++) held[row * columns + column]!.push(corner);
  }
  const crossed = (corner: number, across: number, over: number, x: number): number => {
    const first = corner * 2;
    const x0 = places[first]! - across;
    const y0 = places[first + 1]! - over;
    const x1 = places[first + 2]! - across;
    const y1 = places[first + 3]! - over;
    const third = x0 * y1 - x1 * y0;
    const x2 = places[first + 4]! - across;
    const y2 = places[first + 5]! - over;
    const one = x1 * y2 - x2 * y1;
    if (one > 0 !== third > 0) return 0;
    const other = x2 * y0 - x0 * y2;
    if (other > 0 !== third > 0) return 0;
    const meets = (corners[corner * CORNER]! * one + corners[corner * CORNER + 3]! * other + corners[corner * CORNER + 6]! * third) / (one + other + third);
    return meets > x ? Math.sign(one) : 0;
  };
  return {
    isInside: ([x, y, z]) => {
      const [across, over] = acrossRay(x, y, z);
      const [column, row] = [Math.floor((across - left) / cell), Math.floor((over - foot) / cell)];
      if (column < 0 || row < 0 || column >= columns || row >= rows) return false;
      return held[row * columns + column]!.reduce((winds, corner) => winds + crossed(corner, across, over, x), 0) !== 0;
    },
    nearest: together(patchesOf(corners)).outside,
  };
}

export function skinOf(mesh: DrawnMesh, span: SkinSpan): LayeredBody {
  const { middle, reach } = ballRound(mesh, span);
  let grid: SkinGrid | undefined;
  return bounded(middle, reach, (at, within) => {
    grid ??= gridOf(cornersOf(mesh, span));
    const side = grid.isInside(at) ? -1 : 1;
    return side * (within <= TOUCHED_BODY.asksOnlySide ? within : grid.nearest(at, within));
  });
}
