/** @central A trail that winds because it is a level line of the wood's stream, so it bends around giants and boulders by itself and never crosses itself. `trailFrom` walks the line and pulls every step back onto it. */
import { curlOf, type Flat, type Stream } from './stream.ts';

export const TRAIL = { step: 0.5, pulls: 3, stillest: 1e-4, stretch: 12 } as const;

export interface Trail {
  readonly points: readonly Flat[];
  readonly metresTo: (x: number, z: number) => number;
}

function onLevel(stream: Stream, level: number, from: Flat): Flat {
  const flow = curlOf(stream);
  return Array.from({ length: TRAIL.pulls }).reduce<Flat>(([x, z]) => {
    const [u, v] = flow(x, z);
    const steep = Math.max(u * u + v * v, TRAIL.stillest);
    const off = (stream(x, z) - level) / steep;
    return [x + v * off, z - u * off];
  }, from);
}

function toSegment([x, z]: Flat, [ax, az]: Flat, [bx, bz]: Flat): number {
  const [dx, dz] = [bx - ax, bz - az];
  const share = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / Math.max(dx * dx + dz * dz, TRAIL.stillest)));
  return Math.hypot(x - ax - dx * share, z - az - dz * share);
}

export function metresToLine(points: readonly Flat[]): (x: number, z: number) => number {
  const stretches = Array.from({ length: Math.ceil((points.length - 1) / TRAIL.stretch) }, (_, index) => {
    const line = points.slice(index * TRAIL.stretch, (index + 1) * TRAIL.stretch + 1);
    const middle = line[Math.floor(line.length / 2)]!;
    return { line, middle, reach: Math.max(...line.map(([x, z]) => Math.hypot(x - middle[0], z - middle[1]))) };
  });
  return (x, z) => {
    const toMiddle = ({ middle }: (typeof stretches)[number]): number => (x - middle[0]) ** 2 + (z - middle[1]) ** 2;
    const atMost = Math.sqrt(stretches.reduce((least, stretch) => Math.min(least, toMiddle(stretch)), Number.POSITIVE_INFINITY));
    return stretches.reduce((least, stretch) => {
      if (toMiddle(stretch) > (least + stretch.reach) ** 2) return least;
      const { line } = stretch;
      return line.reduce((nearest, point, index) => (index ? Math.min(nearest, toSegment([x, z], line[index - 1]!, point)) : nearest), least);
    }, atMost);
  };
}

export function trailFrom(stream: Stream, start: Flat, metres: number): Trail {
  const level = stream(...start);
  const flow = curlOf(stream);
  const points: Flat[] = [start];
  while ((points.length - 1) * TRAIL.step < metres) {
    const [x, z] = points.at(-1)!;
    const [u, v] = flow(x, z);
    const speed = Math.max(Math.hypot(u, v), TRAIL.stillest);
    points.push(onLevel(stream, level, [x + (u / speed) * TRAIL.step, z + (v / speed) * TRAIL.step]));
  }
  return { points, metresTo: metresToLine(points) };
}
