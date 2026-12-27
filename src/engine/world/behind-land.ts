/** @central Tells whether solid land hides a whole portal from an eye. Lines of sight can all be blocked while a corner still shows, so none is asked. Instead the cone from the eye round the whole door or globe is cut square across at many distances, and the portal counts as hidden only when one whole cut, widened by a margin, lies in solid ground. A tunnel, a cave mouth or a low ridge leaves a gap in every cut, and then the portal is drawn. BEHIND_LAND holds how finely the cuts are asked. */
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type Portal, portalReach } from './portal.ts';
import type { Solid } from './voxel-volume.ts';

export const BEHIND_LAND = { cuts: 48, spacing: 0.4, margin: 0.4 } as const;

const NEARLY_ABOVE = 1e-6;

const spread = (half: number): readonly number[] => {
  const steps = Math.ceil((2 * half) / BEHIND_LAND.spacing);
  return Array.from({ length: steps + 1 }, (_, step) => half - (2 * half * step) / steps);
};

export function isBehindLand(portal: Portal, eye: Vec3, isLand: Solid): boolean {
  const toward = sub(portal.origin, eye);
  const away = length(toward);
  const ball = portalReach(portal);
  if (away <= ball) return false;
  const reach = ball / Math.sqrt(1 - (ball / away) ** 2);
  const ahead = scale(toward, 1 / away);
  const upward = tangentPart(normalize(portal.origin), ahead);
  const up = dot(upward, upward) > NEARLY_ABOVE ? normalize(upward) : anyPerpendicular(ahead);
  const right = cross(ahead, up);
  const isWall = (share: number): boolean => {
    const middle = add(eye, scale(toward, share));
    const steps = spread(reach * share + BEHIND_LAND.margin);
    return steps.every((above) => steps.every((across) => isLand(add(middle, add(scale(up, above), scale(right, across))))));
  };
  return Array.from({ length: BEHIND_LAND.cuts }, (_, cut) => (cut + 0.5) / BEHIND_LAND.cuts).some(isWall);
}
