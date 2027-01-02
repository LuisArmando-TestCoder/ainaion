/** @central Finds which of many still things a lens may see. Their balls are laid out once as bare numbers, neighbours side by side, and every few neighbours have one ball round them all, so a whole corner of the world that stands behind the eye is turned away by a single question. Ask this first and everything dearer only of what is left: what is out of the picture needs no haze, no walls and no distance. The order of the things is kept. */
import type { Plane } from './frustum.ts';
import type { Vec3 } from './vec3.ts';

export const BALL_SHELF = { bundle: 16 } as const;

const FLOATS = 4;
const AXES = [0, 1, 2] as const;

export interface Ball {
  readonly middle: Vec3;
  readonly radius: number;
}

export interface BallShelf<Thing> {
  readonly inView: (planes: readonly Plane[]) => readonly Thing[];
}

interface Placed extends Ball {
  readonly index: number;
}

function touches(planes: readonly Plane[], balls: Float64Array, place: number): boolean {
  const at = place * FLOATS;
  const [x, y, z, radius] = [balls[at]!, balls[at + 1]!, balls[at + 2]!, balls[at + 3]!];
  for (const plane of planes) if (!(plane[0] * x + plane[1] * y + plane[2] * z + plane[3] > -radius)) return false;
  return true;
}

function boundsOf(balls: readonly Ball[], axis: number): readonly [number, number] {
  let [least, most] = [Infinity, -Infinity];
  for (const { middle } of balls) {
    least = Math.min(least, middle[axis]!);
    most = Math.max(most, middle[axis]!);
  }
  return [least, most];
}

function bundled(balls: readonly Placed[]): readonly (readonly Placed[])[] {
  if (balls.length <= BALL_SHELF.bundle) return balls.length > 0 ? [balls] : [];
  const spans = AXES.map((axis) => boundsOf(balls, axis)).map(([least, most]) => most - least);
  const longest = spans.indexOf(Math.max(...spans));
  const along = [...balls].sort((one, other) => one.middle[longest]! - other.middle[longest]!);
  const half = Math.ceil(balls.length / 2 / BALL_SHELF.bundle) * BALL_SHELF.bundle;
  return [...bundled(along.slice(0, half)), ...bundled(along.slice(half))];
}

function ballRound(balls: readonly Ball[]): Ball {
  const middle = AXES.map((axis) => boundsOf(balls, axis)).map(([least, most]) => (least + most) / 2) as unknown as Vec3;
  const radius = balls.reduce((most, ball) => Math.max(most, Math.hypot(ball.middle[0] - middle[0], ball.middle[1] - middle[1], ball.middle[2] - middle[2]) + ball.radius), 0);
  return { middle, radius };
}

const numbersOf = (balls: readonly Ball[]): Float64Array => Float64Array.from(balls.flatMap(({ middle, radius }) => [...middle, radius]));

export function shelveBalls<Thing>(things: readonly Thing[], ballOf: (thing: Thing) => Ball): BallShelf<Thing> {
  const bundles = bundled(things.map((thing, index) => ({ ...ballOf(thing), index })));
  const [round, each] = [numbersOf(bundles.map(ballRound)), numbersOf(bundles.flat())];
  const order = Uint32Array.from(bundles.flat(), ({ index }) => index);
  const starts = Uint32Array.from([0, ...bundles.map(({ length }) => length)]);
  for (let place = 1; place < starts.length; place++) starts[place]! += starts[place - 1]!;
  const seen = new Uint32Array(things.length);
  return {
    inView: (planes) => {
      let count = 0;
      for (let bundle = 0; bundle < bundles.length; bundle++) {
        if (!touches(planes, round, bundle)) continue;
        for (let place = starts[bundle]!; place < starts[bundle + 1]!; place++) if (touches(planes, each, place)) seen[count++] = order[place]!;
      }
      return Array.from(seen.subarray(0, count).sort(), (index) => things[index]!);
    },
  };
}
