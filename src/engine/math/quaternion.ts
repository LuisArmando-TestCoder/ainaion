/** @central Turns as unit quaternions, xyzw: joining, undoing, blending and building them. Rotating a vector lives beside the dual quaternions. */
import { quaternionFromMatrix, type Quaternion } from './dual-quaternion.ts';
import { anyPerpendicular, cross, dot, length, normalize, scale, type Vec3 } from './vec3.ts';

export const NO_TURN: Quaternion = [0, 0, 0, 1];

export function joined(a: Quaternion, b: Quaternion): Quaternion {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export function undone([x, y, z, w]: Quaternion): Quaternion {
  return [-x, -y, -z, w];
}

export function unitTurn([x, y, z, w]: Quaternion): Quaternion {
  const size = Math.sqrt(x * x + y * y + z * z + w * w) || 1;
  return [x / size, y / size, z / size, w / size];
}

export function turnAbout(axis: Vec3, angle: number): Quaternion {
  const half = Math.sin(angle / 2);
  return [axis[0] * half, axis[1] * half, axis[2] * half, Math.cos(angle / 2)];
}

export function turnBetween(from: Vec3, to: Vec3): Quaternion {
  const [a, b] = [normalize(from), normalize(to)];
  const along = dot(a, b);
  if (along < -0.99999) return turnAbout(anyPerpendicular(a), Math.PI);
  const axis = cross(a, b);
  return unitTurn([axis[0], axis[1], axis[2], 1 + along]);
}

export function turnToBasis(x: Vec3, y: Vec3, z: Vec3): Quaternion {
  return quaternionFromMatrix([...x, ...y, ...z]);
}

export function blendedTurn(turns: readonly Quaternion[], weights: readonly number[]): Quaternion {
  const pivot = turns[0]!;
  let [x, y, z, w] = [0, 0, 0, 0];
  turns.forEach((turn, index) => {
    const facing = turn[0] * pivot[0] + turn[1] * pivot[1] + turn[2] * pivot[2] + turn[3] * pivot[3] < 0 ? -weights[index]! : weights[index]!;
    x += turn[0] * facing;
    y += turn[1] * facing;
    z += turn[2] * facing;
    w += turn[3] * facing;
  });
  return unitTurn([x, y, z, w]);
}

export function turnedApart(from: Quaternion, to: Quaternion): Vec3 {
  const [x, y, z, w] = joined(to, undone(from));
  const sign = w < 0 ? -1 : 1;
  const half = Math.hypot(x, y, z);
  if (half < 1e-9) return [0, 0, 0];
  return scale([x, y, z], (sign * 2 * Math.atan2(half, Math.abs(w))) / half);
}

export function spunBy(turn: Quaternion, spin: Vec3, seconds: number): Quaternion {
  const angle = length(spin) * seconds;
  return angle < 1e-9 ? turn : unitTurn(joined(turnAbout(normalize(spin), angle), turn));
}
