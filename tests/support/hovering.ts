/** @central Whether grass stands in its ground: holds the foot of every blade of a sown stretch against the triangles that are drawn under it, and says what share of the blades hovers. Where two skins overlap at a seam, a foot stands in the higher one. */
import assert from 'node:assert/strict';
import type { Vec3 } from '../../src/engine/math/index.ts';
import { ROOT_TUFT_FLOATS } from '../../src/engine/mesh/index.ts';
import { footOf } from '../../src/engine/world/rooted.ts';

export const JUDGED = { blades: 18, tufts: 1500, tiles: 56, tileMetres: 24, sameFloor: 1.2, hovers: 0.01, mostHovering: 0.015, cell: 1 } as const;
type Triangle = readonly [Vec3, Vec3, Vec3];

function groundOver(triangles: readonly Triangle[]): (foot: Vec3) => number | undefined {
  const cells = new Map<string, Triangle[]>();
  for (const triangle of triangles) {
    const [from, to] = [Math.min, Math.max].map((pick) => [0, 2].map((axis) => Math.floor(pick(...triangle.map((corner) => corner[axis]!)) / JUDGED.cell))) as [number[], number[]];
    for (let x = from[0]!; x <= to[0]!; x++) for (let z = from[1]!; z <= to[1]!; z++) {
      const key = `${x} ${z}`;
      const held = cells.get(key);
      if (held) held.push(triangle);
      else cells.set(key, [triangle]);
    }
  }
  return ([x, y, z]) => {
    const heights = (cells.get(`${Math.floor(x / JUDGED.cell)} ${Math.floor(z / JUDGED.cell)}`) ?? []).flatMap(([a, b, c]) => {
      const square = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
      const toB = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / square;
      const toC = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / square;
      return square !== 0 && toB >= 0 && toC >= 0 && toB + toC <= 1 ? [a[1] + toB * (b[1] - a[1]) + toC * (c[1] - a[1])] : [];
    });
    const near = heights.filter((height) => Math.abs(height - y) < JUDGED.sameFloor);
    return near.length > 0 ? Math.max(...near) : undefined;
  };
}

export function hoveringShare(tufts: Float32Array, triangles: readonly Triangle[]): number {
  const groundAt = groundOver(triangles);
  const count = tufts.length / ROOT_TUFT_FLOATS;
  const every = Math.max(1, Math.floor(count / JUDGED.tufts));
  const gaps: number[] = [];
  for (let tuft = 0; tuft < count; tuft += every) {
    const [x, y, z, slope, , seed] = tufts.subarray(tuft * ROOT_TUFT_FLOATS);
    for (let blade = 0; blade < JUDGED.blades; blade++) {
      const foot = footOf([x!, y!, z!], slope!, seed!, blade);
      const ground = groundAt(foot);
      if (ground !== undefined) gaps.push(foot[1] - ground);
    }
  }
  assert.ok(gaps.length > 1000, `${gaps.length} feet over ground`);
  return gaps.filter((gap) => gap > JUDGED.hovers).length / gaps.length;
}

export const trianglesOf = (corners: Float32Array, stride: number, order: ArrayLike<number>): Triangle[] => Array.from({ length: order.length / 3 }, (_, at) => [0, 1, 2].map((own) => [...corners.subarray(order[at * 3 + own]! * stride, order[at * 3 + own]! * stride + 3)]) as unknown as Triangle);
export const isRooted = (share: number, where: string): void => assert.ok(share < JUDGED.mostHovering, `${(share * 100).toFixed(1)}% of the blades hover ${where}`);
