/** @central Between the controls and the being that climbs: what the keys ask of the climb, which short help to show and for how long, how a great being is made to wait for whoever wants to climb it, and where the menu sets one down. */
import type { ClimbAsk, ClimbReading } from '../engine/physics/index.ts';
import { distanceBetween, type Vec3 } from '../engine/math/index.ts';
import type { Controls } from './input.ts';
import type { CheatPlace } from './cheats.ts';

export const CLIMB_PLAY = {
  shownFor: { climb: 14, grabStone: 8 },
  tiredBelow: 0.3,
  mounts: { 'whale-back': 'whale 0', 'giant-back': 'giant 0' },
  lookUp: -0.12,
  before: { ahead: 70, aside: 9, lookUp: 0.3 },
  heeds: { within: 55, waits: 45, thenLeaves: 40, holdsStillFor: 5 },
} as const;

export type ClimbHelp = 'none' | 'grab' | 'climb' | 'tired' | 'shaking';
export type MountPlace = keyof typeof CLIMB_PLAY.mounts;

export const isMount = (place: CheatPlace): place is MountPlace => place in CLIMB_PLAY.mounts;

export const climbAskOf = ({ move, isUsing }: Pick<Controls, 'move' | 'isUsing'>, view: Vec3): ClimbAsk => ({ ahead: move.ahead, aside: move.aside, view, isFast: move.sprinting, leaps: move.jumping, holdsOn: isUsing });

export interface ClimbHint {
  readonly step: (climb: ClimbReading | null, inReach: 'beast' | 'stone' | null, seconds: number) => ClimbHelp;
}

export function createClimbHint(): ClimbHint {
  let climbedFor = 0;
  let besideStoneFor = 0;
  return {
    step: (climb, inReach, seconds) => {
      climbedFor = climb ? climbedFor + seconds : 0;
      if (!climb && inReach === 'stone') besideStoneFor += seconds;
      if (!climb) return inReach === 'beast' || (inReach === 'stone' && besideStoneFor < CLIMB_PLAY.shownFor.grabStone) ? 'grab' : 'none';
      if (climb.isShaking) return 'shaking';
      if (climb.isTiring && climb.grip < CLIMB_PLAY.tiredBelow) return 'tired';
      return climbedFor < CLIMB_PLAY.shownFor.climb ? 'climb' : 'none';
    },
  };
}

export interface HeedScene {
  readonly being: Vec3;
  readonly feet: readonly Vec3[];
  readonly isOnFoot: boolean;
  readonly isClimbing: boolean;
}

export interface Heeding {
  readonly step: (scene: HeedScene, seconds: number) => Vec3 | null;
}

export function createHeeding(): Heeding {
  const { heeds: HEEDS } = CLIMB_PLAY;
  let waited = 0;
  let climbedFor = 0;
  let leavesFor = 0;
  return {
    step: ({ being, feet, isOnFoot, isClimbing }, seconds) => {
      climbedFor = isClimbing ? climbedFor + seconds : 0;
      leavesFor = isClimbing ? 0 : Math.max(0, leavesFor - seconds);
      if (isClimbing) waited = 0;
      if (isClimbing && climbedFor < HEEDS.holdsStillFor) return being;
      const isNear = isOnFoot && !isClimbing && feet.some((foot) => distanceBetween(foot, being) < HEEDS.within);
      if (!isNear || leavesFor > 0) {
        if (!isNear) waited = 0;
        return null;
      }
      waited += seconds;
      if (waited > HEEDS.waits) [waited, leavesFor] = [0, HEEDS.thenLeaves];
      return being;
    },
  };
}
