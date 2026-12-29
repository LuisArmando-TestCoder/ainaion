/** @central How the being comes into the first picture. The camera already stands where it will stay, looking at an empty point on the floor. The being walks in from behind it, close past the lens, to that point, and the camera lifts its gaze towards where the whales will be. Once the being stands still there, the person is given control. */
import { cross, distanceBetween, dot, normalize, add, rotateAround, scale, smoothstep, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { intentToward, type WalkerIntent, type WalkerState } from '../engine/physics/index.ts';
import type { CameraPose } from './follow-camera.ts';
import { type Look } from './steering.ts';

export const ENTRANCE = {
  behind: 6.2,
  aside: 0.8,
  pace: 1.1,
  leads: 1.3,
  stopsWithin: 0.45,
  gazesDown: 0.3,
  lifts: [0.3, 0.92],
  settles: 0.5,
  stillBelow: 0.05,
} as const;

export interface Entrance {
  readonly start: Vec3;
  readonly mark: Vec3;
  readonly facing: Vec3;
  readonly setsOut: Vec3;
  readonly look: Look;
  readonly intent: (walker: WalkerState) => WalkerIntent;
  readonly step: (walker: WalkerState, seconds: number) => void;
  readonly isOver: () => boolean;
  readonly seen: (pose: CameraPose, being: Vec3) => CameraPose;
}

export function createEntrance(mark: Vec3, toward: Vec3, look: Look): Entrance {
  const up = normalize(mark);
  const facing = normalize(tangentPart(toward, up));
  const setsOut = rotateAround(facing, up, look.aside);
  const start = add(mark, sub(scale(setsOut, -ENTRANCE.behind), scale(cross(setsOut, up), ENTRANCE.aside)));
  const leftOf = (at: Vec3): number => dot(sub(mark, at), facing);
  const wholeWay = distanceBetween(start, mark);
  let stillFor = 0;
  const hasReached = (walker: WalkerState): boolean => leftOf(walker.position) < ENTRANCE.stopsWithin;
  return {
    start,
    mark,
    facing,
    setsOut,
    look,
    intent: (walker) => {
      if (hasReached(walker)) return { forward: 0, turn: 0 };
      const leads = add(mark, scale(facing, ENTRANCE.leads - leftOf(walker.position)));
      return intentToward(normalize(tangentPart(sub(leads, walker.position), normalize(walker.position))), ENTRANCE.pace, walker);
    },
    step: (walker, seconds) => {
      stillFor = hasReached(walker) && Math.abs(walker.speed) < ENTRANCE.stillBelow ? stillFor + seconds : 0;
    },
    isOver: () => stillFor >= ENTRANCE.settles,
    seen: (pose, being) => {
      const [from, to] = ENTRANCE.lifts;
      const down = ENTRANCE.gazesDown * (1 - smoothstep(from, to, 1 - distanceBetween(being, mark) / wholeWay));
      const gaze = sub(pose.target, pose.eye);
      return { ...pose, target: add(pose.eye, rotateAround(gaze, normalize(cross(gaze, pose.up)), -down)) };
    },
  };
}
