/** @central What of the giants a picture needs: their bones, gliding between steps, which level of detail each is drawn at from where the camera stands, the water that runs off their feet, and the shadow of the nearest one. */
import { STEP_SECONDS } from '../engine/clock/index.ts';
import { type CastingBody, GIANT_BONES, type GiantShown } from '../engine/gpu/index.ts';
import { createLevelChoice, GIANT, type GiantAsset, packShedding, SHEDDING_FLOATS } from '../engine/life/index.ts';
import { DUAL_QUATERNION_FLOATS, type Vec3 } from '../engine/math/index.ts';
import type { Giants } from '../engine/physics/index.ts';
import { metresFromNearest, OPEN_SPACE } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';

export const REFERENCE_PIXELS = 1080;
const FARTHEST_MOVE = 60;
const SHADOW_WITHIN = 420;

export interface ShownGiants {
  readonly shown: (stepped: number, blend: number) => readonly GiantShown[];
  readonly shedding: (blend: number) => Float32Array;
  readonly casting: (eyes: readonly Vec3[]) => readonly CastingBody[];
  readonly look: (eyes: readonly Vec3[], fieldOfView: number, seconds: number) => void;
}

export function createShownGiants(giants: Giants, asset: GiantAsset): ShownGiants {
  const size = GIANT_BONES * DUAL_QUATERNION_FLOATS;
  const parts = giants.each.map((giant) => ({
    giant,
    fresh: new Float32Array(size),
    glide: createInBetween(size, { stride: DUAL_QUATERNION_FLOATS, turnsAt: 0, farthestMove: FARTHEST_MOVE }),
    choice: createLevelChoice(asset.levels, GIANT.height),
  }));
  const shedding = new Float32Array(SHEDDING_FLOATS);
  return {
    shedding: (blend) => packShedding(giants.shedding((1 - blend) * STEP_SECONDS), shedding),
    look: (eyes, fieldOfView, seconds) => {
      const pixelsAtOneMetre = REFERENCE_PIXELS / (2 * Math.tan(fieldOfView / 2));
      parts.forEach(({ giant, choice }) => {
        if (!giant.isAwake()) choice.forget();
        else choice.step(pixelsAtOneMetre / Math.max(1, metresFromNearest(eyes, giant.middle()) - GIANT.height / 2), seconds);
      });
    },
    shown: (stepped, blend) => parts.map(({ giant, fresh, glide, choice }) => {
      const levels = choice.shown();
      return { levels, clip: OPEN_SPACE, height: GIANT.height, hall: null, bones: levels.length > 0 ? glide.mix(giant.bonesInto(fresh), GIANT_BONES, stepped, blend) : fresh };
    }),
    casting: (eyes) => parts.filter(({ giant }) => giant.isAwake() && metresFromNearest(eyes, giant.middle()) < SHADOW_WITHIN).map(({ giant }) => giant.capsules()),
  };
}
