/** @central What of the giants a picture needs: their bones, gliding between steps, what the land they walk on and their own age do to their coat, which level of detail each is drawn at from where the camera stands, the water that runs off their feet, and the shadow of the nearest one. */
import { type CastingBody, GIANT_BONES, type GiantShown } from '../engine/gpu/index.ts';
import { createLevelChoice, GIANT, type GiantAsset, packShedding, SHEDDING_FLOATS } from '../engine/life/index.ts';
import { DUAL_QUATERNION_FLOATS, normalize, type Vec3 } from '../engine/math/index.ts';
import { places } from '../engine/mappings/index.ts';
import type { Giants } from '../engine/physics/index.ts';
import { landPlaceAt, metresFromNearest, OPEN_SPACE, type Planet } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';

export const REFERENCE_PIXELS = 1080;
const FARTHEST_MOVE = 60;
const SHADOW_WITHIN = 420;
const LISTENS = { everySeconds: 1, easesInSeconds: 20 } as const;
const OWN_PLACES: readonly Partial<places.Place>[] = [{ aged: 0.3 }, { aged: -0.25 }];

export interface ShownGiants {
  readonly shown: (stepped: number, blend: number) => readonly GiantShown[];
  readonly shedding: (secondsAgo: number) => Float32Array;
  readonly casting: (eyes: readonly Vec3[]) => readonly CastingBody[];
  readonly look: (eyes: readonly Vec3[], fieldOfView: number, seconds: number) => void;
}

interface PlaceHeard {
  readonly now: () => places.Place;
  readonly step: (at: Vec3, seconds: number) => void;
  readonly forget: () => void;
}

function createPlaceHeard(planet: Planet, own: Partial<places.Place>): PlaceHeard {
  let worn: places.Place | undefined;
  let toldBy: places.Place = places.PLACELESS;
  let silentFor: number = LISTENS.everySeconds;
  return {
    now: () => worn ?? places.handedDown(places.PLACELESS, own),
    step: (at, seconds) => {
      silentFor += seconds;
      if (silentFor >= LISTENS.everySeconds) {
        silentFor = 0;
        toldBy = places.handedDown(landPlaceAt(planet, normalize(at)), own);
      }
      worn = worn ? places.easedToward(worn, toldBy, 1 - Math.exp(-seconds / LISTENS.easesInSeconds)) : toldBy;
    },
    forget: () => {
      worn = undefined;
      silentFor = LISTENS.everySeconds;
    },
  };
}

export function createShownGiants(giants: Giants, asset: GiantAsset, planet: Planet): ShownGiants {
  const size = GIANT_BONES * DUAL_QUATERNION_FLOATS;
  const parts = giants.each.map((giant, index) => ({
    giant,
    fresh: new Float32Array(size),
    glide: createInBetween(size, { stride: DUAL_QUATERNION_FLOATS, turnsAt: 0, farthestMove: FARTHEST_MOVE }),
    choice: createLevelChoice(asset.levels, GIANT.height),
    hears: createPlaceHeard(planet, OWN_PLACES[index] ?? {}),
  }));
  const shedding = new Float32Array(SHEDDING_FLOATS);
  return {
    shedding: (secondsAgo) => packShedding(giants.shedding(secondsAgo), shedding),
    look: (eyes, fieldOfView, seconds) => {
      const pixelsAtOneMetre = REFERENCE_PIXELS / (2 * Math.tan(fieldOfView / 2));
      parts.forEach(({ giant, choice, hears }) => {
        if (!giant.isAwake()) {
          choice.forget();
          hears.forget();
          return;
        }
        choice.step(pixelsAtOneMetre / Math.max(1, metresFromNearest(eyes, giant.middle()) - GIANT.height / 2), seconds);
        hears.step(giant.middle(), seconds);
      });
    },
    shown: (stepped, blend) => parts.map(({ giant, fresh, glide, choice, hears }) => {
      const levels = choice.shown();
      return { levels, clip: OPEN_SPACE, height: GIANT.height, hall: null, place: hears.now(), bones: levels.length > 0 ? glide.mix(giant.bonesInto(fresh), GIANT_BONES, stepped, blend) : fresh };
    }),
    casting: (eyes) => parts.filter(({ giant }) => giant.isAwake() && metresFromNearest(eyes, giant.middle()) < SHADOW_WITHIN).map(({ giant }) => giant.capsules()),
  };
}
