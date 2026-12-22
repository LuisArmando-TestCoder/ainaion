import { dot, cross, normalize, rotateAround, tangentPart, type Vec3 } from '../engine/math/vec3.ts';
import { upOf, type WalkerState } from '../engine/physics/walker.ts';

export const VIEW_FOLLOW = {
  radiansPerSecond: 0.45,
  restSeconds: 1.5,
  movingSpeed: 0.3,
} as const;

export interface ViewHeading {
  readonly step: (walker: WalkerState, cameraForward: Vec3, looking: boolean, seconds: number) => Vec3;
  readonly carry: (through: (direction: Vec3) => Vec3) => void;
}

export function createViewHeading(start: Vec3): ViewHeading {
  let heading = start;
  let sinceLook = 0;
  return {
    carry: (through) => {
      heading = through(heading);
    },
    step: (walker, cameraForward, looking, seconds) => {
      const up = upOf(walker);
      heading = normalize(tangentPart(heading, up));
      sinceLook = looking ? 0 : sinceLook + seconds;
      const settled = sinceLook > VIEW_FOLLOW.restSeconds && Math.abs(walker.speed) > VIEW_FOLLOW.movingSpeed;
      if (!settled) return heading;
      const seen = normalize(tangentPart(cameraForward, up));
      const behind = Math.atan2(dot(up, cross(seen, walker.forward)), dot(seen, walker.forward));
      heading = normalize(rotateAround(heading, up, Math.sin(behind) * VIEW_FOLLOW.radiansPerSecond * seconds));
      return heading;
    },
  };
}
