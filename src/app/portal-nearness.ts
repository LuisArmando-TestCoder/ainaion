/** @central How the camera closes in on the being near a portal: third person at the outer edge of the range, easing past its shoulder to the being's own eyes at the doorway, by distance to the nearer portal. The eye sits where the body faces, and the look turns slowly from the follow camera's direction to that facing. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, distanceBetween, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import type { PortalPair } from '../engine/world/index.ts';

export const PORTAL_APPROACH = {
  firstPersonWithin: 1.2,
  thirdPersonBeyond: 9,
  eyeHeight: 1.62,
  eyeAhead: 0.18,
  looksAhead: 12,
  roundTheHead: 0.45,
  roundsLate: 3,
  gazeTurnsPerSecond: 1.6,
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

export function towardTheBeingsEyes(pose: CameraPose, being: Vec3, facing: Vec3, gaze: Vec3, share: number): CameraPose {
  if (share <= 0) {
    return pose;
  }
  const eyes = add(being, add(scale(normalize(being), PORTAL_APPROACH.eyeHeight), scale(facing, PORTAL_APPROACH.eyeAhead)));
  const pastTheShoulder = scale(cross(normalize(being), facing), PORTAL_APPROACH.roundTheHead * Math.sin(Math.PI * share ** PORTAL_APPROACH.roundsLate));
  return { ...pose, eye: add(between(pose.eye, eyes, share), pastTheShoulder), target: between(pose.target, add(eyes, scale(gaze, PORTAL_APPROACH.looksAhead)), share) };
}

export interface PortalApproach {
  readonly view: (pose: CameraPose, being: Vec3, facing: Vec3, share: number, seconds: number) => CameraPose;
  readonly carry: (direction: (world: Vec3) => Vec3) => void;
}

export function createPortalApproach(): PortalApproach {
  let gaze: Vec3 | null = null;
  const alongTheGround = (direction: Vec3, being: Vec3): Vec3 => normalize(tangentPart(direction, normalize(being)));
  return {
    view: (pose, being, facing, share, seconds) => {
      const ahead = alongTheGround(facing, being);
      const from = share <= 0 || gaze === null ? alongTheGround(sub(pose.target, pose.eye), being) : gaze;
      const turned = share <= 0 ? 0 : 1 - Math.exp(-PORTAL_APPROACH.gazeTurnsPerSecond * seconds);
      gaze = alongTheGround(between(from, ahead, turned), being);
      return towardTheBeingsEyes(pose, being, ahead, gaze, share);
    },
    carry: (direction) => {
      gaze = gaze === null ? null : direction(gaze);
    },
  };
}
