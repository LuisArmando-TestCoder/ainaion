/** @central Bodies made of bodies. `together` keeps many parts in a tree of balls, so a hall of a thousand pieces asks only the few near the point, nearest first, and stops in the first that holds it. `hollowed` takes one body out of another, as a doorway out of a wall. `placed` stands a body somewhere, turned and sized; `carried` is the same for a thing that is bent on its way into the world, with the formula that brings a point back. */
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody } from './body.ts';

export interface Standing {
  readonly at: Vec3;
  readonly ahead: Vec3;
  readonly up: Vec3;
  readonly size: number;
}

export interface Carrying {
  readonly middle: Vec3;
  readonly reach: number;
  readonly back: (at: Vec3) => Vec3;
  readonly shrinks: number;
}

interface Knot {
  readonly middle: Vec3;
  readonly reach: number;
  readonly body?: LayeredBody;
  readonly parts?: readonly [Knot, Knot];
}

const AXES = [0, 1, 2] as const;

function ballRound(one: Knot, other: Knot): Pick<Knot, 'middle' | 'reach'> {
  const apart = distanceBetween(one.middle, other.middle);
  if (apart + other.reach <= one.reach) return one;
  if (apart + one.reach <= other.reach) return other;
  const reach = (apart + one.reach + other.reach) / 2;
  return { middle: add(one.middle, scale(sub(other.middle, one.middle), (reach - one.reach) / apart)), reach };
}

function knotOf(bodies: readonly LayeredBody[]): Knot {
  const [first] = bodies;
  if (bodies.length === 1) return { middle: first!.middle, reach: first!.reach, body: first! };
  const spans = AXES.map((axis) => Math.max(...bodies.map(({ middle }) => middle[axis])) - Math.min(...bodies.map(({ middle }) => middle[axis])));
  const axis = AXES[spans.indexOf(Math.max(...spans))]!;
  const sorted = bodies.toSorted((one, other) => one.middle[axis] - other.middle[axis]);
  const half = Math.ceil(sorted.length / 2);
  const parts = [knotOf(sorted.slice(0, half)), knotOf(sorted.slice(half))] as const;
  const { middle, reach } = ballRound(...parts);
  return { middle, reach, parts };
}

const toBall = ({ middle, reach }: Knot, [x, y, z]: Vec3): number => Math.sqrt((x - middle[0]) ** 2 + (y - middle[1]) ** 2 + (z - middle[2]) ** 2) - reach;

function leastOutside(knot: Knot, at: Vec3, fine: number, least: number): number {
  if (knot.body) return Math.min(least, knot.body.outside(at, fine, least));
  const one = knot.parts![0];
  const other = knot.parts![1];
  const toOne = toBall(one, at);
  const toOther = toBall(other, at);
  const isOneNearer = toOne < toOther;
  if (Math.min(toOne, toOther) >= least) return least;
  const found = leastOutside(isOneNearer ? one : other, at, fine, least);
  return found < 0 || Math.max(toOne, toOther) >= found ? found : leastOutside(isOneNearer ? other : one, at, fine, found);
}

export function together(bodies: readonly LayeredBody[]): LayeredBody {
  if (bodies.length === 0) return { middle: [0, 0, 0], reach: 0, outside: () => Infinity };
  const root = knotOf(bodies);
  return bounded(root.middle, root.reach, (at, fine, within) => leastOutside(root, at, fine, within));
}

export const hollowed = (body: LayeredBody, hole: LayeredBody): LayeredBody => bounded(body.middle, body.reach, (at, fine, within) => Math.max(body.outside(at, fine, within), -hole.outside(at, fine)));

export const carried = (body: LayeredBody, { middle, reach, back, shrinks }: Carrying): LayeredBody => bounded(middle, reach, (at, fine, within) => body.outside(back(at), fine / shrinks, within / shrinks) * shrinks);

export function placed(body: LayeredBody, { at: foot, ahead, up, size }: Standing): LayeredBody {
  const aside = normalize(cross(up, ahead));
  const out = ([x, y, z]: Vec3): Vec3 => add(foot, scale(add(add(scale(ahead, x), scale(up, y)), scale(aside, z)), size));
  return carried(body, {
    middle: out(body.middle),
    reach: body.reach * size,
    shrinks: size,
    back: (at) => {
      const away = scale(sub(at, foot), 1 / size);
      return [dot(away, ahead), dot(away, up), dot(away, aside)];
    },
  });
}
