import { cross, dot, normalize, type Restore, rotateAround, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { upOf, type WalkerState } from '../engine/physics/index.ts';

export const VIEW_FOLLOW = {
  radiansPerSecond: 0.45,
  restSeconds: 1.5,
  movingSpeed: 0.3,
  riding: { radiansPerSecond: 3.4, restSeconds: 0.45 },
  inFlight: { radiansPerSecond: 1.5, restSeconds: 0.6 },
  seated: { radiansPerSecond: 0.75, eases: 0.7, aligned: 0.02 },
} as const;

export type FollowPace = Readonly<Record<'radiansPerSecond' | 'restSeconds', number>>;

export const isMoving = ({ speed }: Pick<WalkerState, 'speed'>): boolean => Math.abs(speed) > VIEW_FOLLOW.movingSpeed;

export interface ViewHeading {
  readonly step: (walker: WalkerState, cameraForward: Vec3, looking: boolean, seconds: number, follows?: FollowPace, seat?: Vec3 | null) => Vec3;
  readonly carry: (through: (direction: Vec3) => Vec3) => void;
  readonly keep: () => Restore;
}

export function createViewHeading(start: Vec3): ViewHeading {
  let heading = start;
  let sinceLook = 0;
  let turnsToView = true;
  return {
    carry: (through) => {
      heading = through(heading);
    },
    keep: () => {
      const kept = { heading, sinceLook, turnsToView };
      return () => ({ heading, sinceLook, turnsToView } = kept);
    },
    step: (walker, cameraForward, looking, seconds, { radiansPerSecond, restSeconds } = VIEW_FOLLOW, seat = null) => {
      const up = upOf(walker);
      heading = normalize(tangentPart(heading, up));
      sinceLook = looking ? 0 : sinceLook + seconds;
      if (seat) {
        if (looking) turnsToView = false;
        const seen = normalize(tangentPart(cameraForward, up));
        const off = Math.atan2(dot(up, cross(seen, seat)), dot(seen, seat));
        if (Math.abs(off) < VIEW_FOLLOW.seated.aligned) turnsToView = false;
        const pace = Math.max(-1, Math.min(1, off / VIEW_FOLLOW.seated.eases)) * VIEW_FOLLOW.seated.radiansPerSecond;
        if (turnsToView) heading = normalize(rotateAround(heading, up, pace * seconds));
        return heading;
      }
      turnsToView = true;
      const settled = sinceLook > restSeconds && isMoving(walker);
      if (!settled) return heading;
      const seen = normalize(tangentPart(cameraForward, up));
      const behind = Math.atan2(dot(up, cross(seen, walker.forward)), dot(seen, walker.forward));
      heading = normalize(rotateAround(heading, up, Math.sin(behind) * radiansPerSecond * seconds));
      return heading;
    },
  };
}
