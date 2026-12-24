/** @central The being's two points of view and the switch between them. Third person is the follow camera untouched; first person puts the eye at the being's own eyes, looking where the body faces. The menu or V toggles between them, and the camera eases over, passing beside the head and never through it. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';

export const POINT_OF_VIEW = {
  switchSeconds: 0.7,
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

const between = (a: Vec3, b: Vec3, share: number): Vec3 => add(a, scale(add(b, scale(a, -1)), share));

export function towardTheBeingsEyes(pose: CameraPose, being: Vec3, facing: Vec3, gaze: Vec3, share: number, lowered = 0): CameraPose {
  if (share <= 0) {
    return pose;
  }
  const eyes = add(being, add(scale(normalize(being), POINT_OF_VIEW.eyeHeight), scale(facing, POINT_OF_VIEW.eyeAhead)));
  const pastTheShoulder = scale(cross(normalize(being), facing), POINT_OF_VIEW.roundTheHead * Math.sin(Math.PI * share ** POINT_OF_VIEW.roundsLate));
  return { ...pose, eye: add(between(pose.eye, eyes, share), pastTheShoulder), target: between(pose.target, add(eyes, scale(sub(gaze, scale(normalize(being), lowered)), POINT_OF_VIEW.looksAhead)), share) };
}

export interface PointOfView {
  readonly toggle: () => void;
  readonly isFirstPerson: () => boolean;
  readonly view: (pose: CameraPose, being: Vec3, facing: Vec3, seconds: number, lowered?: number) => CameraPose;
  readonly carry: (direction: (world: Vec3) => Vec3) => void;
}

export function createPointOfView(): PointOfView {
  let gaze: Vec3 | null = null;
  let firstPerson = false;
  let switched = 0;
  const alongTheGround = (direction: Vec3, being: Vec3): Vec3 => normalize(tangentPart(direction, normalize(being)));
  return {
    toggle: () => {
      firstPerson = !firstPerson;
    },
    isFirstPerson: () => firstPerson,
    view: (pose, being, facing, seconds, lowered) => {
      const step = seconds / POINT_OF_VIEW.switchSeconds;
      switched = Math.min(1, Math.max(0, switched + (firstPerson ? step : -step)));
      const share = eased(switched);
      const ahead = alongTheGround(facing, being);
      const from = share <= 0 || gaze === null ? alongTheGround(sub(pose.target, pose.eye), being) : gaze;
      const turned = share <= 0 ? 0 : 1 - Math.exp(-POINT_OF_VIEW.gazeTurnsPerSecond * seconds);
      gaze = alongTheGround(between(from, ahead, turned), being);
      return towardTheBeingsEyes(pose, being, ahead, gaze, share, lowered);
    },
    carry: (direction) => {
      gaze = gaze === null ? null : direction(gaze);
    },
  };
}
