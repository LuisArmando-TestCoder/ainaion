/** @central How high the rock stands under a spot, as it is drawn: read from the very triangles of the cave's skin and not from its formula, so that a rug or the foot of a lamp neither floats over them nor sinks in. `rockTopNear` gathers the faces around one place that look up, and answers with the highest of them there. */
import type { Spot } from '../../world/cave/cave-plan.ts';
import type { RockSkin } from './cave-load.ts';
import { CAVE_VERTEX_BYTES } from './cave-mesh.ts';

type Corners = readonly [Spot, Spot, Spot];

export const ROCK_TOP = { within: 1.5 } as const;

function heightOn([a, b, c]: Corners, x: number, z: number): number | undefined {
  const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
  if (Math.abs(area) < 1e-9) return undefined;
  const second = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
  const third = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
  if (second < -1e-6 || third < -1e-6 || second + third > 1 + 1e-6) return undefined;
  return a[1] + second * (b[1] - a[1]) + third * (c[1] - a[1]);
}

export function rockTopNear({ vertices, triangles, tiles }: RockSkin, heart: Spot, reach: number): (x: number, z: number) => number | undefined {
  const [metres, stride] = [new Float32Array(vertices), CAVE_VERTEX_BYTES / 4];
  const placeOf = (corner: number): Spot => [metres[corner * stride]!, metres[corner * stride + 1]!, metres[corner * stride + 2]!];
  const near = tiles.filter(({ centre, radius }) => Math.hypot(centre[0] - heart[0], centre[2] - heart[2]) < radius + reach).flatMap(({ first, count, baseVertex }) => Array.from({ length: count / 3 }, (_, index) => [0, 1, 2].map((other) => placeOf(baseVertex + triangles[first + index * 3 + other]!)) as unknown as Corners))
    .filter((corners) => corners.some(([x, , z]) => Math.hypot(x - heart[0], z - heart[2]) < reach) && corners.every(([, y]) => Math.abs(y - heart[1]) < ROCK_TOP.within));
  return (x, z) => near.reduce<number | undefined>((top, corners) => {
    const height = heightOn(corners, x, z);
    return height === undefined ? top : Math.max(top ?? -Infinity, height);
  }, undefined);
}
