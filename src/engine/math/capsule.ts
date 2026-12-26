/** @central A capsule: everything within `radius` of the line between two points. */
import { add, distanceBetween, dot, scale, sub, type Vec3 } from './vec3.ts';

export interface Capsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radius: number;
}

export function nearestOn({ from, to }: Pick<Capsule, 'from' | 'to'>, point: Vec3): Vec3 {
  const line = sub(to, from);
  const size = dot(line, line);
  const share = size > 0 ? Math.max(0, Math.min(1, dot(sub(point, from), line) / size)) : 0;
  return add(from, scale(line, share));
}

export function gapTo(capsule: Capsule, point: Vec3): number {
  return distanceBetween(point, nearestOn(capsule, point)) - capsule.radius;
}

export function metresBetweenLines([a, b]: readonly [Vec3, Vec3], [c, d]: readonly [Vec3, Vec3]): number {
  const [first, second, apart] = [sub(b, a), sub(d, c), sub(a, c)];
  const [own, other, both] = [dot(first, first), dot(second, second), dot(first, second)];
  const skew = own * other - both * both;
  const clamp = (share: number): number => Math.max(0, Math.min(1, share));
  const guess = skew > 1e-12 ? clamp((both * dot(second, apart) - dot(first, apart) * other) / skew) : 0;
  const onSecond = clamp(other > 0 ? (both * guess + dot(second, apart)) / other : 0);
  const onFirst = clamp(own > 0 ? (both * onSecond - dot(first, apart)) / own : 0);
  return distanceBetween(add(a, scale(first, onFirst)), add(c, scale(second, onSecond)));
}
