/** @central The plain bodies things are made of, each a formula in the frame of the thing: a box, a post, an outline turned round an upright line and an outline drawn along a line. An outline is the very list of points the mesh is laid from. `raised` puts on any of them the relief its shape wears, by the same function of a place. */
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { bounded, layeredOf, type LayeredBody } from './body.ts';

export type OutlinePoint = readonly [across: number, up: number];
export type Outline = readonly OutlinePoint[];

export const BODY_SHAPES = { slantsBy: 0.5 } as const;

export function boxOf(middle: Vec3, half: Vec3, round = 0): LayeredBody {
  return bounded(middle, length(half), ([x, y, z]) => {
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
  let [least, isInside] = [Infinity, false];
  outline.forEach(([toAcross, toUp], index) => {
    const [fromAcross, fromUp] = outline[(index + outline.length - 1) % outline.length]!;
    const [wayAcross, wayUp] = [toAcross - fromAcross, toUp - fromUp];
    const share = Math.max(0, Math.min(1, ((across - fromAcross) * wayAcross + (up - fromUp) * wayUp) / Math.max(1e-12, wayAcross ** 2 + wayUp ** 2)));
    least = Math.min(least, (across - fromAcross - wayAcross * share) ** 2 + (up - fromUp - wayUp * share) ** 2);
    if (fromUp > up !== toUp > up && across < fromAcross + (wayAcross * (up - fromUp)) / wayUp) isInside = !isInside;
  });
  return Math.sqrt(least) * (isInside ? -1 : 1);
}

interface OutlineBox {
  readonly across: readonly [least: number, most: number];
  readonly up: readonly [least: number, most: number];
}

const spanOf = (values: readonly number[]): readonly [number, number] => [Math.min(...values), Math.max(...values)];
const boxRound = (outline: Outline): OutlineBox => ({ across: spanOf(outline.map(([across]) => across)), up: spanOf(outline.map(([, up]) => up)) });
const middleOf = ([least, most]: readonly [number, number]): number => (least + most) / 2;
const halfOf = ([least, most]: readonly [number, number]): number => (most - least) / 2;

export function turnedOf(outline: Outline): LayeredBody {
  const { across, up } = boxRound(outline);
  const whole: Outline = [...outline, ...outline.toReversed().map(([out, high]): OutlinePoint => [-out, high])];
  return bounded([0, middleOf(up), 0], Math.hypot(across[1], halfOf(up)), ([x, y, z]) => metresFromOutline(whole, Math.hypot(x, z), y));
}

export function drawnOf(outline: Outline, half: number): LayeredBody {
  const { across, up } = boxRound(outline);
  const middle: Vec3 = [middleOf(across), middleOf(up), 0];
  return bounded(middle, Math.hypot(halfOf(across), halfOf(up), half), ([x, y, z]) => {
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
