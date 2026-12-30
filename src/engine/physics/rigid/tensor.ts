/** @central How hard a body is to turn, about any axis, as a symmetric 3 by 3 table of six numbers. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { cross, dot, type Vec3 } from '../../math/vec3.ts';

export type Tensor = readonly [xx: number, yy: number, zz: number, xy: number, xz: number, yz: number];

export const NO_TENSOR: Tensor = [0, 0, 0, 0, 0, 0];

export const applied = ([xx, yy, zz, xy, xz, yz]: Tensor, [x, y, z]: Vec3): Vec3 => [xx * x + xy * y + xz * z, xy * x + yy * y + yz * z, xz * x + yz * y + zz * z];

export const summed = (a: Tensor, b: Tensor): Tensor => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3], a[4] + b[4], a[5] + b[5]];

export const outer = ([x, y, z]: Vec3, by: number): Tensor => [by * x * x, by * y * y, by * z * z, by * x * y, by * x * z, by * y * z];

export const even = (by: number): Tensor => [by, by, by, 0, 0, 0];

export function inverted([xx, yy, zz, xy, xz, yz]: Tensor): Tensor {
  const [a, b, c] = [yy * zz - yz * yz, xz * yz - xy * zz, xy * yz - xz * yy];
  const share = 1 / (xx * a + xy * b + xz * c);
  return [a * share, (xx * zz - xz * xz) * share, (xx * yy - xy * xy) * share, b * share, c * share, (xy * xz - xx * yz) * share];
}

export function turnedTensor([xx, yy, zz, xy, xz, yz]: Tensor, turn: Quaternion): Tensor {
  const [x, y, z] = [rotateByQuaternion(turn, [1, 0, 0]), rotateByQuaternion(turn, [0, 1, 0]), rotateByQuaternion(turn, [0, 0, 1])];
  const at = (row: 0 | 1 | 2, column: 0 | 1 | 2): number =>
    x[row] * (xx * x[column] + xy * y[column] + xz * z[column]) + y[row] * (xy * x[column] + yy * y[column] + yz * z[column]) + z[row] * (xz * x[column] + yz * y[column] + zz * z[column]);
  return [at(0, 0), at(1, 1), at(2, 2), at(0, 1), at(0, 2), at(1, 2)];
}

export function solved([a, b, c]: readonly [Vec3, Vec3, Vec3], result: Vec3): Vec3 {
  const across = cross(b, c);
  const share = 1 / dot(a, across);
  return [dot(result, across) * share, dot(a, cross(result, c)) * share, dot(a, cross(b, result)) * share];
}
