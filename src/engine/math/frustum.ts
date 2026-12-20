import type { Vec3 } from './vec3.ts';

export type Plane = readonly [number, number, number, number];

const row = (m: ArrayLike<number>, index: number): Plane => [m[index]!, m[4 + index]!, m[8 + index]!, m[12 + index]!];

function normalized(plane: Plane): Plane {
  const length = Math.hypot(plane[0], plane[1], plane[2]) || 1;
  return [plane[0] / length, plane[1] / length, plane[2] / length, plane[3] / length];
}

export function sidePlanes(viewProjection: ArrayLike<number>): Plane[] {
  const w = row(viewProjection, 3);
  return [0, 1].flatMap((axis) => {
    const r = row(viewProjection, axis);
    return [1, -1].map((sign) => normalized([w[0] + sign * r[0], w[1] + sign * r[1], w[2] + sign * r[2], w[3] + sign * r[3]]));
  });
}

export function sphereTouches(planes: readonly Plane[], center: Vec3, radius: number): boolean {
  return planes.every((plane) => plane[0] * center[0] + plane[1] * center[1] + plane[2] * center[2] + plane[3] > -radius);
}
