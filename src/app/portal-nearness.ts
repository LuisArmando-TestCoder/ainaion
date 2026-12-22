/** @central How the camera closes in on the being near a portal: third person at the outer edge of the range, easing past its shoulder to the being's own eyes at the doorway, by distance to the nearer portal. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, distanceBetween, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import type { PortalPair } from '../engine/world/index.ts';

export const PORTAL_APPROACH = {
  firstPersonWithin: 1.2,
  thirdPersonBeyond: 9,
  eyeHeight: 1.62,
  eyeAhead: 0.18,
  looksAhead: 12,
  roundTheHead: 0.45,
  roundsLate: 3,
} as const;

function eased(share: number): number {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
}

export function firstPersonShare(pair: PortalPair | null, being: Vec3): number {
  if (pair === null) {
    return 0;
  }
  const nearest = Math.min(distanceBetween(being, pair.near.origin), distanceBetween(being, pair.far.origin));
  return 1 - eased((nearest - PORTAL_APPROACH.firstPersonWithin) / (PORTAL_APPROACH.thirdPersonBeyond - PORTAL_APPROACH.firstPersonWithin));
}

const between = (a: Vec3, b: Vec3, share: number): Vec3 => add(a, scale(add(b, scale(a, -1)), share));

export function towardTheBeingsEyes(pose: CameraPose, being: Vec3, heading: Vec3, share: number): CameraPose {
  if (share <= 0) {
    return pose;
  }
  const eyes = add(being, add(scale(normalize(being), PORTAL_APPROACH.eyeHeight), scale(heading, PORTAL_APPROACH.eyeAhead)));
  const pastTheShoulder = scale(cross(normalize(being), heading), PORTAL_APPROACH.roundTheHead * Math.sin(Math.PI * share ** PORTAL_APPROACH.roundsLate));
  return { ...pose, eye: add(between(pose.eye, eyes, share), pastTheShoulder), target: between(pose.target, add(eyes, scale(heading, PORTAL_APPROACH.looksAhead)), share) };
}
