/** @central The waters under the plateau as level sheets, a little wider than the water so that the ground cuts their edge: the rift's stream as one strip, and the river of the far caves with its lake as a net of squares over all its water. Every corner knows how far along and across it lies, how deep the bed is under it and how fast the water runs there. */
import { floorUnder } from '../../world/roots/root-plan.ts';
import { FAR_WATER, farSpeed, pastFarWater, RIVER, RIVER_BOX } from '../../world/roots/far-water.ts';
import { farFloor } from '../../world/roots/far-cave.ts';
import { RIFT_WATER, streamHalf, streamMiddle, streamSpeed, underStream } from '../../world/roots/rift-water.ts';

export const STREAM_MESH = { step: 2, across: 10, over: 3, ends: 14, floats: 7, square: 2.5 } as const;

export interface StreamMesh {
  readonly corners: Float32Array<ArrayBuffer>;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

export function streamMesh(): StreamMesh {
  const { step, across, over, ends, floats } = STREAM_MESH;
  const { level, runs: [from, to] } = RIFT_WATER;
  const rows = Math.ceil((to + ends - from + ends) / step) + 1;
  const wide = across + 1;
  const corners = new Float32Array(rows * wide * floats);
  for (let row = 0; row < rows; row++) {
    const z = from - ends + row * step;
    for (let column = 0; column < wide; column++) {
      const aside = ((2 * column) / across - 1) * (streamHalf(z) + over);
      const x = streamMiddle(z) + aside;
      corners.set([x, level, z, aside, z, level - underStream(floorUnder(x, z), x, z), streamSpeed(z)], (row * wide + column) * floats);
    }
  }
  const triangles = new Uint32Array((rows - 1) * across * 6);
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < across; column++) {
      const at = row * wide + column;
      triangles.set([at, at + 1, at + wide, at + wide, at + 1, at + wide + 1], (row * across + column) * 6);
    }
  }
  return { corners, triangles };
}

export function farRiverMesh(): StreamMesh {
  const { over, square } = STREAM_MESH;
  const { level } = FAR_WATER;
  const [columns, rows] = RIVER_BOX.min.map((from, axis) => Math.ceil((RIVER_BOX.max[axis]! - from) / square) + 1) as [number, number];
  const corners: number[] = [];
  const placed = new Map<number, number>();
  const cornerAt = (column: number, row: number): number => {
    const key = row * columns + column;
    const known = placed.get(key);
    if (known !== undefined) return known;
    const [x, z] = [RIVER_BOX.min[0] + column * square, RIVER_BOX.min[1] + row * square];
    const { aside, along } = RIVER.nearest(x, z) ?? { aside: 0, along: 0 };
    corners.push(x, level, z, aside, along, level - farFloor(x, z), farSpeed(x, z));
    placed.set(key, placed.size);
    return placed.size - 1;
  };
  const isWet = (column: number, row: number): boolean => pastFarWater(RIVER_BOX.min[0] + (column + 0.5) * square, RIVER_BOX.min[1] + (row + 0.5) * square) < over;
  const triangles: number[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      if (!isWet(column, row)) continue;
      const [a, b, c, d] = [cornerAt(column, row), cornerAt(column + 1, row), cornerAt(column, row + 1), cornerAt(column + 1, row + 1)];
      triangles.push(a, b, c, c, b, d);
    }
  }
  return { corners: Float32Array.from(corners), triangles: Uint32Array.from(triangles) };
}
