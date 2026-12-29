/** @central Whether grass stands in its ground: holds the foot of every blade of a sown stretch against the triangles that are drawn under it, and says what share of the blades hovers. Where two skins overlap at a seam, a foot stands in the higher one. */
import assert from 'node:assert/strict';
import type { Vec3 } from '../../src/engine/math/index.ts';
import { bladeFoot, type LaidSods, type Sod, SODS } from '../../src/engine/mesh/strewn/sods.ts';

export const JUDGED = { feetASide: 4, sods: 1500, tiles: 56, tileMetres: 24, sameFloor: 1.2, hovers: 0.01, mostHovering: 0.015, cell: 1 } as const;

const ASIDE = Array.from({ length: JUDGED.feetASide }, (_, foot) => (foot / (JUDGED.feetASide - 1) - 0.5) * SODS.metres);
const FEET = ASIDE.flatMap((x) => ASIDE.map((z) => [x, z] as const));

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

type Laid = Pick<Sod, 'at' | 'normal'>;

const signedHalf = (bits: number): number => ((bits << 16) >> 16) / 32767;

export function sodsLaid({ rows }: Pick<LaidSods, 'rows'>): readonly Laid[] {
  const [metres, bits, words] = [new Float32Array(rows), new Uint32Array(rows), SODS.bytes / 4];
  return Array.from({ length: metres.length / words }, (_, sod) => {
    const [x, z] = [signedHalf(bits[sod * words + 4]!), signedHalf(bits[sod * words + 4]! >>> 16)];
    return { at: [metres[sod * words]!, metres[sod * words + 1]!, metres[sod * words + 2]!], normal: [x, Math.sqrt(1 - x * x - z * z), z] };
  });
}

export function hoveringShare(sods: readonly Laid[], triangles: readonly Triangle[]): number {
  const groundAt = groundOver(triangles);
  const every = Math.max(1, Math.floor(sods.length / JUDGED.sods));
  const gaps = sods.filter((_, index) => index % every === 0).flatMap((sod) => FEET.flatMap((part) => {
    const foot = bladeFoot(sod, part);
    const ground = groundAt(foot);
    return ground === undefined ? [] : [foot[1] - ground];
  }));
  assert.ok(gaps.length > 1000, `${gaps.length} feet over ground`);
  return gaps.filter((gap) => gap > JUDGED.hovers).length / gaps.length;
}

export const trianglesOf = (corners: Float32Array, stride: number, order: ArrayLike<number>): Triangle[] => Array.from({ length: order.length / 3 }, (_, at) => [0, 1, 2].map((own) => [...corners.subarray(order[at * 3 + own]! * stride, order[at * 3 + own]! * stride + 3)]) as unknown as Triangle);
export const isRooted = (share: number, where: string): void => assert.ok(share < JUDGED.mostHovering, `${(share * 100).toFixed(1)}% of the blades hover ${where}`);
