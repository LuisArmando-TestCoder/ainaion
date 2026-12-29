/** @central A thread: a line of points, each with a girth. Every net is made of threads, whatever they become later: roots of stone, roads, pipes or vines. `lawn` says at which share of its girth above its middle somebody walks on it, and a thread without one is not walked on. */
export type Spot = readonly [x: number, y: number, z: number];

export interface ThreadPoint {
  readonly at: Spot;
  readonly girth: number;
}

export interface Thread {
  readonly points: readonly ThreadPoint[];
  readonly lawn: number | undefined;
}

export const apart = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const along = (a: Spot, way: Spot, metres: number): Spot => [a[0] + way[0] * metres, a[1] + way[1] * metres, a[2] + way[2] * metres];
export const mixed = (a: Spot, b: Spot, share: number): Spot => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
export const topOf = ({ at, girth }: ThreadPoint, lawn: number | undefined): number => at[1] + girth * (lawn ?? 1);

const between = (a: ThreadPoint, b: ThreadPoint, share: number): ThreadPoint => ({ at: mixed(a.at, b.at, share), girth: a.girth + (b.girth - a.girth) * share });

export function rounded(points: readonly ThreadPoint[], times: number): readonly ThreadPoint[] {
  if (times === 0 || points.length < 3) return points;
  const cut = points.slice(1).flatMap((point, index) => [between(points[index]!, point, 0.25), between(points[index]!, point, 0.75)]);
  return rounded([points[0]!, ...cut.slice(1, -1), points.at(-1)!], times - 1);
}

export interface Walked {
  readonly at: Spot;
  readonly top: number;
}

export const walkedOn = (ways: readonly Thread[]): readonly Walked[] => ways.flatMap(({ points, lawn }) => points.map((point) => ({ at: point.at, top: topOf(point, lawn) })));
