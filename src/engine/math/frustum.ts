import type { Vec3 } from './vec3.ts';

export type Plane = readonly [number, number, number, number];

const row = (m: ArrayLike<number>, index: number): Plane => [m[index]!, m[4 + index]!, m[8 + index]!, m[12 + index]!];

function normalized(plane: Plane): Plane {
  const length = Math.hypot(plane[0], plane[1], plane[2]) || 1;
  return [plane[0] / length, plane[1] / length, plane[2] / length, plane[3] / length];
}

export interface ScreenPart {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const ALL: ScreenPart = { left: 0, top: 0, right: 1, bottom: 1 };

export function sidePlanes(viewProjection: ArrayLike<number>, { left, top, right, bottom }: ScreenPart = ALL): Plane[] {
  const w = row(viewProjection, 3);
  const edges = [
    { axis: 0, sign: 1, reach: 1 - 2 * left },
    { axis: 0, sign: -1, reach: 2 * right - 1 },
    { axis: 1, sign: 1, reach: 2 * bottom - 1 },
    { axis: 1, sign: -1, reach: 1 - 2 * top },
  ];
  return edges.map(({ axis, sign, reach }) => {
    const r = row(viewProjection, axis);
    return normalized([reach * w[0] + sign * r[0], reach * w[1] + sign * r[1], reach * w[2] + sign * r[2], reach * w[3] + sign * r[3]]);
  });
}

export const aheadPlane = (viewProjection: ArrayLike<number>): Plane => normalized(row(viewProjection, 3));

export function sphereTouches(planes: readonly Plane[], center: Vec3, radius: number): boolean {
  for (const plane of planes) if (!(plane[0] * center[0] + plane[1] * center[1] + plane[2] * center[2] + plane[3] > -radius)) return false;
  return true;
}
