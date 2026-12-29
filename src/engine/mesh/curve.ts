/** @central How a line through a few points becomes a round one. `roundedLine` runs a spline through the points, so it still passes through each of them but turns gently in between. `neededPoints` then names only the points a bend needs: no two pieces it leaves meet at more than the angle asked for, and what is straight costs nothing, unless `longest` asks for a ring every so many girths, for wood that is to be moulded afterwards. A vertex shader can move points but never add any, so a bend is only as round as the line it is given. */
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface Line {
  readonly points: readonly Vec3[];
  readonly girths: readonly number[];
}

const THICKENS = 0.35;
const SLENDER = 0.4;
export const degrees = (angle: number): number => (angle * Math.PI) / 180;

const splined = ([before, from, to, after]: readonly [Vec3, Vec3, Vec3, Vec3], share: number): Vec3 => {
  const [square, cube] = [share * share, share ** 3];
  const weights = [-cube + 2 * square - share, 3 * cube - 5 * square + 2, -3 * cube + 4 * square + share, cube - square];
  return [before, from, to, after].reduce<Vec3>((sum, point, index) => add(sum, scale(point, weights[index]! / 2)), [0, 0, 0]);
};

export function roundedLine({ points, girths }: Line, each: number): Line {
  const at = (index: number): Vec3 => points[Math.max(0, Math.min(points.length - 1, index))]!;
  const places = Array.from({ length: (points.length - 1) * each + 1 }, (_, step) => ({ piece: Math.min(points.length - 2, Math.floor(step / each)), step }));
  return {
    points: places.map(({ piece, step }) => splined([at(piece - 1), at(piece), at(piece + 1), at(piece + 2)], step / each - piece)),
    girths: places.map(({ piece, step }) => girths[piece]! + (girths[piece + 1]! - girths[piece]!) * (step / each - piece)),
  };
}

export function roundedRing(ring: readonly Vec3[], each: number): readonly Vec3[] {
  const at = (index: number): Vec3 => ring[(index + ring.length) % ring.length]!;
  return ring.flatMap((_, piece) => Array.from({ length: each }, (_, step) => splined([at(piece - 1), at(piece), at(piece + 1), at(piece + 2)], step / each)));
}

export const turnBetween = (one: Vec3, other: Vec3): number => Math.acos(Math.max(-1, Math.min(1, dot(normalize(one), normalize(other)))));

export function softenedLine(points: readonly Vec3[], times: number): readonly Vec3[] {
  if (times === 0) return points;
  return softenedLine(points.map((point, index) => (index === 0 || index === points.length - 1 ? point : add(scale(point, 0.5), scale(add(points[index - 1]!, points[index + 1]!), 0.25)))), times - 1);
}

export function neededPoints({ points, girths }: Line, mostTurn: number, longest = Infinity): readonly number[] {
  const kept = [0];
  let turned = 0;
  let gone = 0;
  const stout = SLENDER * girths.reduce((most, girth) => Math.max(most, girth), 0);
  for (let index = 1; index < points.length - 1; index++) {
    turned += turnBetween(sub(points[index]!, points[index - 1]!), sub(points[index + 1]!, points[index]!));
    gone += length(sub(points[index]!, points[index - 1]!));
    const [last, next] = [girths[kept.at(-1)!]!, girths[index + 1]!];
    if (turned < mostTurn && gone < longest * Math.max(girths[index]!, stout) && Math.abs(next - last) < (THICKENS + mostTurn / 2) * Math.max(next, last)) continue;
    kept.push(index);
    turned = 0;
    gone = 0;
  }
  return [...kept, points.length - 1];
}

export function sharpestTurn(points: readonly Vec3[]): number {
  const pieces = points.slice(1).map((point, index) => sub(point, points[index]!)).filter((piece) => length(piece) > 1e-6);
  return Math.max(0, ...pieces.slice(1).map((piece, index) => turnBetween(pieces[index]!, piece)));
}
