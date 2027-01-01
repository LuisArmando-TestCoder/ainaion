/** @central Whether a body stands over its feet. Places are given in the body's own frame, with up as the second number. `weightCentre` is where it balances, `outsideOf` how far a point lies outside everything the feet can hold, `pushedFrom` where the ground would have to push for the weight to move as it does, and `caughtAt` where a foot would have to stand to stop a weight that is already moving. `catchingFoot` picks the foot that steps there: the standing one nearest to the side it falls to, and never so many that too few are left. */
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';

export type Weight = readonly [at: Vec3, share: number];

export interface Standing {
  readonly at: Vec3;
  readonly isDown: boolean;
}

export interface Catching {
  readonly beyond: number;
  readonly farthest: number;
  readonly staysDown: number;
}

export interface CatchStep {
  readonly foot: number;
  readonly by: Vec3;
}

const NOWHERE: Vec3 = [0, 0, 0];

export function weightCentre(weights: readonly Weight[]): Vec3 {
  const whole = weights.reduce((sum, [, share]) => sum + share, 0);
  return scale(weights.reduce<Vec3>((sum, [at, share]) => add(sum, scale(at, share)), NOWHERE), 1 / whole);
}

function nearestOn(from: Vec3, to: Vec3, point: Vec3): Vec3 {
  const along = sub(to, from);
  return add(from, scale(along, Math.max(0, Math.min(1, dot(sub(point, from), along) / Math.max(1e-9, dot(along, along))))));
}

const sideOf = (from: Vec3, to: Vec3, point: Vec3): number => cross(sub(to, from), sub(point, from))[1];

export function outsideOf(corners: readonly Vec3[], point: Vec3): Vec3 {
  const flat = corners.map(([x, , z]): Vec3 => [x, 0, z]);
  const at: Vec3 = [point[0], 0, point[2]];
  const isWithin = flat.some((a, i) => flat.slice(i + 1).some((b, j) => flat.slice(i + j + 2).some((c) => {
    const turns = [sideOf(a, b, at), sideOf(b, c, at), sideOf(c, a, at)];
    return turns.every((turn) => turn > 0) || turns.every((turn) => turn < 0);
  })));
  if (isWithin) return NOWHERE;
  const nearest = flat.flatMap((a, i) => flat.slice(i).map((b) => nearestOn(a, b, at))).reduce((best, next) => (distanceBetween(next, at) < distanceBetween(best, at) ? next : best));
  return sub(at, nearest);
}

export function pushedFrom(centre: Vec3, floor: number, push: Vec3, turning: Vec3, gravity: number): Vec3 {
  const height = centre[1] - floor;
  return [centre[0] - (height * push[0] - turning[2]) / gravity, floor, centre[2] - (height * push[2] + turning[0]) / gravity];
}

export function caughtAt(centre: Vec3, speed: Vec3, gravity: number): Vec3 {
  const falls = Math.sqrt(Math.max(0, centre[1]) / gravity);
  return [centre[0] + speed[0] * falls, 0, centre[2] + speed[2] * falls];
}

export function catchingFoot(feet: readonly Standing[], point: Vec3, { beyond, farthest, staysDown }: Catching): CatchStep | null {
  const down = feet.flatMap(({ at, isDown }, foot) => (isDown ? [{ at, foot }] : []));
  if (down.length <= staysDown) return null;
  const outside = outsideOf(down.map(({ at }) => at), point);
  const metres = length(outside);
  if (metres <= beyond) return null;
  const way = normalize(outside);
  const { foot } = down.reduce((best, next) => (dot(next.at, way) > dot(best.at, way) ? next : best));
  return { foot, by: scale(way, Math.min(farthest, metres + beyond)) };
}
