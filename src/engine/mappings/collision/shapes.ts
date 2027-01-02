/** @central The plain bodies things are made of, each a formula in the frame of the thing: a box, a post, an outline turned round an upright line and an outline drawn along a line. An outline is the very list of points the mesh is laid from. `raised` puts on any of them the relief its shape wears, by the same function of a place. */
import { add, distanceBetween, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, hulled, layeredOf, type LayeredBody } from './body.ts';

export type OutlinePoint = readonly [across: number, up: number];
export type Outline = readonly OutlinePoint[];

export const BODY_SHAPES = { slantsBy: 0.5, leastLong: 1e-6 } as const;

export function boxOf(middle: Vec3, half: Vec3, round = 0): LayeredBody {
  return hulled({ low: sub(middle, half), high: add(middle, half) }, ([x, y, z]) => {
    const overX = Math.abs(x - middle[0]) - half[0] + round;
    const overY = Math.abs(y - middle[1]) - half[1] + round;
    const overZ = Math.abs(z - middle[2]) - half[2] + round;
    return Math.hypot(Math.max(0, overX), Math.max(0, overY), Math.max(0, overZ)) + Math.min(0, Math.max(overX, overY, overZ)) - round;
  });
}

export function postOf(from: Vec3, to: Vec3, radius: number): LayeredBody {
  const way = sub(to, from);
  const size = Math.max(1e-9, dot(way, way));
  return bounded(scale(add(from, to), 0.5), Math.sqrt(size) / 2 + radius, (at) => {
    const share = Math.max(0, Math.min(1, dot(sub(at, from), way) / size));
    return distanceBetween(at, add(from, scale(way, share))) - radius;
  });
}

export function cutPostOf(from: Vec3, to: Vec3, radius: number): LayeredBody {
  const post = postOf(from, to, radius);
  const way = scale(sub(to, from), 1 / Math.max(1e-9, distanceBetween(from, to)));
  return bounded(post.middle, post.reach, (at, within) => Math.max(post.outside(at, within), dot(sub(at, to), way), dot(sub(from, at), way)));
}

export function metresFromOutline(outline: Outline, across: number, up: number): number {
  let least = Infinity;
  let isInside = false;
  let from = outline[outline.length - 1]!;
  for (const to of outline) {
    const wayAcross = to[0] - from[0];
    const wayUp = to[1] - from[1];
    const awayAcross = across - from[0];
    const awayUp = up - from[1];
    const share = Math.max(0, Math.min(1, (awayAcross * wayAcross + awayUp * wayUp) / Math.max(1e-12, wayAcross * wayAcross + wayUp * wayUp)));
    const missedAcross = awayAcross - wayAcross * share;
    const missedUp = awayUp - wayUp * share;
    least = Math.min(least, missedAcross * missedAcross + missedUp * missedUp);
    if (from[1] > up !== to[1] > up && awayAcross < (wayAcross * awayUp) / wayUp) isInside = !isInside;
    from = to;
  }
  return Math.sqrt(least) * (isInside ? -1 : 1);
}

interface OutlineBox {
  readonly across: readonly [least: number, most: number];
  readonly up: readonly [least: number, most: number];
}

const spanOf = (values: readonly number[]): readonly [number, number] => [Math.min(...values), Math.max(...values)];
const boxRound = (outline: Outline): OutlineBox => ({ across: spanOf(outline.map(([across]) => across)), up: spanOf(outline.map(([, up]) => up)) });

const ROUND = 2 * Math.PI;

export function flattensAt(sides: number, turn: number): number {
  if (!Number.isFinite(sides)) return 1;
  const side = ROUND / sides;
  return Math.cos(side / 2) / Math.cos((((turn % side) + side) % side) - side / 2);
}

const leastOf = (sides: number): number => (Number.isFinite(sides) ? Math.cos(Math.PI / sides) : 1);

function spunOf(section: Outline, { up, across }: OutlineBox, sides: number): LayeredBody {
  const wide = across[1];
  const slants = leastOf(sides);
  return hulled({ low: [-wide, up[0], -wide], high: [wide, up[1], wide] }, ([x, y, z]) => metresFromOutline(section, Math.sqrt(x * x + z * z) / flattensAt(sides, Math.atan2(z, x)), y) * slants);
}

export const turnedOf = (outline: Outline, sides = Infinity): LayeredBody => spunOf([...outline, ...outline.toReversed().map(([out, high]): OutlinePoint => [-out, high])], boxRound(outline), sides);

export const ringOf = (section: Outline, sides = Infinity): LayeredBody => spunOf(section, boxRound(section), sides);

export function drawnOf(outline: Outline, half: number): LayeredBody {
  const { across, up } = boxRound(outline);
  return hulled({ low: [across[0], up[0], -half], high: [across[1], up[1], half] }, ([x, y, z]) => {
    const [aside, along] = [metresFromOutline(outline, x, y), Math.abs(z) - half];
    return Math.hypot(Math.max(0, aside), Math.max(0, along)) + Math.min(0, Math.max(aside, along));
  });
}

export function raised(body: LayeredBody, most: number, heightAt: (at: Vec3) => number): LayeredBody {
  return layeredOf({
    middle: body.middle,
    reach: body.reach + most,
    layers: [
      { strays: most, outside: body.outside },
      { strays: 0, outside: (at, within) => (body.outside(at, within / BODY_SHAPES.slantsBy + most) - heightAt(at)) * BODY_SHAPES.slantsBy },
    ],
  });
}
