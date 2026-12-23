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
