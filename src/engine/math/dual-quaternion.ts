import type { Vec3 } from './vec3.ts';

export type Quaternion = readonly [number, number, number, number];

export interface DualQuaternion {
  readonly real: Quaternion;
  readonly dual: Quaternion;
}

export const DUAL_QUATERNION_FLOATS = 8;

export function quaternionFromMatrix(m: ArrayLike<number>): Quaternion {
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [m[0]!, m[1]!, m[2]!, m[3]!, m[4]!, m[5]!, m[6]!, m[7]!, m[8]!];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  }
  if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  }
  if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  }
  const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
  return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
}

function multiply(a: Quaternion, b: Quaternion): Quaternion {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function dualQuaternionFromRigid(rotation: ArrayLike<number>, translation: Vec3): DualQuaternion {
  return dualQuaternionFromTurn(quaternionFromMatrix(rotation), translation);
}

export function dualQuaternionFromTurn(real: Quaternion, translation: Vec3): DualQuaternion {
  const half = multiply([translation[0], translation[1], translation[2], 0], real);
  return { real, dual: [half[0] / 2, half[1] / 2, half[2] / 2, half[3] / 2] };
}

export function blendDualQuaternions(parts: readonly DualQuaternion[], weights: readonly number[]): DualQuaternion {
  const pivot = parts[0]!.real;
  const real = [0, 0, 0, 0];
  const dual = [0, 0, 0, 0];
  parts.forEach((part, index) => {
    const hemisphere = part.real[0] * pivot[0] + part.real[1] * pivot[1] + part.real[2] * pivot[2] + part.real[3] * pivot[3] < 0 ? -1 : 1;
    const w = weights[index]! * hemisphere;
    for (let k = 0; k < 4; k++) {
      real[k]! += part.real[k]! * w;
      dual[k]! += part.dual[k]! * w;
    }
  });
  const norm = Math.hypot(real[0]!, real[1]!, real[2]!, real[3]!);
  return {
    real: [real[0]! / norm, real[1]! / norm, real[2]! / norm, real[3]! / norm],
    dual: [dual[0]! / norm, dual[1]! / norm, dual[2]! / norm, dual[3]! / norm],
  };
}

function crossOf(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function rotateByQuaternion(q: Quaternion, v: Vec3): Vec3 {
  const axis: Vec3 = [q[0], q[1], q[2]];
  const t = crossOf(axis, v).map((x) => x * 2) as unknown as Vec3;
  const u = crossOf(axis, t);
  return [v[0] + q[3] * t[0] + u[0], v[1] + q[3] * t[1] + u[1], v[2] + q[3] * t[2] + u[2]];
}

export function transformByDualQuaternion(dq: DualQuaternion, point: Vec3): Vec3 {
  const { real: r, dual: d } = dq;
  const rotated = rotateByQuaternion(r, point);
  const translation: Vec3 = [
    2 * (-d[3] * r[0] + d[0] * r[3] - d[1] * r[2] + d[2] * r[1]),
    2 * (-d[3] * r[1] + d[0] * r[2] + d[1] * r[3] - d[2] * r[0]),
    2 * (-d[3] * r[2] - d[0] * r[1] + d[1] * r[0] + d[2] * r[3]),
  ];
  return [rotated[0] + translation[0], rotated[1] + translation[1], rotated[2] + translation[2]];
}
