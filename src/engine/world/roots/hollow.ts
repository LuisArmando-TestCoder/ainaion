/** @central Rooms inside the thin roots. A hollow swells a bulb of stone beside a root one walks on, opens a room of the wished size in it, and joins it to the root by a way in and, farther along, a way back out. The plan names the hollows; a plan without any leaves the stone as it is. */
import { smoothMax, smoothMin } from '../noise.ts';
import type { Root, Spot } from './root-plan.ts';

export const HOLLOW = { opening: { inside: 0.4, beyond: 5, soft: 0.5 }, shell: 2.6, soft: 0.6, passage: { half: 1.6, tall: 2.9, shell: 2.3 }, doorAt: 0.45, sillAt: 0.9, apart: 1.5 } as const;

export interface Opening {
  readonly toward: number;
  readonly half: number;
  readonly tall: number;
  readonly sill: number;
}

export interface Hollow {
  readonly door: Spot;
  readonly heart: Spot;
  readonly exit: Spot;
  readonly radius: number;
  readonly tall: number;
  readonly opening: Opening | undefined;
}

export interface HollowWish {
  readonly from: number;
  readonly to: number;
  readonly side: 1 | -1;
  readonly radius: number;
  readonly tall: number;
  readonly opening?: Opening;
}

const footingOf = ({ points, lawn }: Root, share: number): { readonly at: Spot; readonly girth: number; readonly along: readonly [number, number] } => {
  const place = Math.max(0, Math.min(points.length - 1.001, share * (points.length - 1)));
  const index = Math.floor(place);
  const [one, two, part] = [points[index]!, points[index + 1]!, place - index];
  const girth = one.girth + (two.girth - one.girth) * part;
  const at = [0, 1, 2].map((axis) => one.at[axis]! + (two.at[axis]! - one.at[axis]!) * part);
  const [x, z] = [two.at[0] - one.at[0], two.at[2] - one.at[2]];
  const size = Math.hypot(x, z);
  return { at: [at[0]!, at[1]! + girth * (lawn ?? 0), at[2]!], girth, along: [x / size, z / size] };
};

export function hollowBeside(root: Root, { from, to, side, radius, tall, opening }: HollowWish): Hollow {
  const [first, middle, last] = [from, (from + to) / 2, to].map((share) => footingOf(root, share)) as [ReturnType<typeof footingOf>, ReturnType<typeof footingOf>, ReturnType<typeof footingOf>];
  const beside = ({ at, along }: typeof first, metres: number): Spot => [at[0] + along[1] * side * metres, at[1], at[2] - along[0] * side * metres];
  return { door: beside(first, first.girth * HOLLOW.doorAt), heart: beside(middle, middle.girth + HOLLOW.shell + radius + HOLLOW.apart), exit: beside(last, last.girth * HOLLOW.doorAt), radius, tall, opening };
}

const passageFrom = (a: Spot, b: Spot, x: number, y: number, z: number, half: number, tall: number, under: number): number => {
  const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
  const share = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz)));
  const aside = Math.hypot(x - a[0] - dx * share, z - a[2] - dz * share);
  const rise = y - (a[1] + (b[1] - a[1]) * share);
  return Math.max(Math.hypot(aside / half, Math.max(0, rise - tall + half) / half) * half - half, -rise - under);
};

const roomFrom = ({ heart, radius, tall }: Hollow, x: number, y: number, z: number, shell: number): number => {
  const rise = y - heart[1];
  const [wide, high] = [radius + shell, tall + shell];
  const round = Math.hypot((x - heart[0]) / wide, Math.max(0, rise) / high, (z - heart[2]) / wide);
  return Math.max((round - 1) * Math.min(wide, high), -rise - shell);
};

const openingFrom = ({ heart, radius, opening }: Hollow, x: number, y: number, z: number): number => {
  if (!opening) return Infinity;
  const { inside, beyond } = HOLLOW.opening;
  const { toward, half, tall, sill } = opening;
  const [dx, dz, rise] = [x - heart[0], z - heart[2], y - heart[1]];
  const [ahead, aside] = [dx * Math.sin(toward) + dz * Math.cos(toward), dx * Math.cos(toward) - dz * Math.sin(toward)];
  const wide = half + 0.3 * Math.max(0, ahead - radius);
  return Math.max(Math.hypot(aside, Math.max(0, rise - tall + half)) - wide, sill - rise, radius * inside - ahead, ahead - radius - HOLLOW.shell - beyond);
};

const sillOf = ({ heart, radius }: Hollow, end: Spot): Spot => {
  const share = (radius * HOLLOW.sillAt) / Math.hypot(end[0] - heart[0], end[2] - heart[2]);
  return [heart[0] + (end[0] - heart[0]) * share, heart[1], heart[2] + (end[2] - heart[2]) * share];
};

const inFrom = (end: Spot, heart: Spot, metres: number): Spot => {
  const share = metres / Math.hypot(heart[0] - end[0], heart[2] - end[2]);
  return [end[0] + (heart[0] - end[0]) * share, end[1] + (heart[1] - end[1]) * share, end[2] + (heart[2] - end[2]) * share];
};

export function hollowed(hollows: readonly Hollow[], outside: (x: number, y: number, z: number) => number): (x: number, y: number, z: number) => number {
  if (hollows.length === 0) return outside;
  const { shell, soft, passage } = HOLLOW;
  const balls = hollows.map((hollow) => ({ hollow, ends: [hollow.door, hollow.exit].map((end) => ({ end, sill: sillOf(hollow, end) })), reach: Math.max(...[hollow.door, hollow.exit].map((end) => Math.hypot(end[0] - hollow.heart[0], end[1] - hollow.heart[1], end[2] - hollow.heart[2])), hollow.radius, hollow.tall) + shell + 8 }));
  return (x, y, z) => {
    let metres = outside(x, y, z);
    for (const { hollow, ends, reach } of balls) {
      const { heart } = hollow;
      if (Math.hypot(x - heart[0], y - heart[1], z - heart[2]) > reach) continue;
      const ways = (wider: number, starts: number): number => {
        const [half, tall] = [passage.half + wider, passage.tall + wider];
        return Math.min(...ends.map(({ end, sill }) => passageFrom(inFrom(end, sill, starts), sill, x, y, z, half, tall, wider)));
      };
      const solid = smoothMin(roomFrom(hollow, x, y, z, shell), ways(passage.shell, 2 * passage.half + passage.shell), soft);
      const air = Math.min(smoothMin(roomFrom(hollow, x, y, z, 0), openingFrom(hollow, x, y, z), HOLLOW.opening.soft), ways(0, 0));
      metres = smoothMax(smoothMin(metres, solid, soft), -air, soft / 2);
    }
    return metres;
  };
}
