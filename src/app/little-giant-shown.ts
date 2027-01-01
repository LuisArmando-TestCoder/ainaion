/** @central What of the little giant a picture needs: its bones, gliding between steps, once or, halfway through a portal, twice, the light of the hall it stands in when it is under the hill, and its shadow. It fades as it comes back to its friend, and when the camera would otherwise look at it from inside. How far it is counts through an open portal too. */
import { type CastingBody, GIANT_BONES, type GiantShown } from '../engine/gpu/index.ts';
import { createLevelChoice, type GiantAsset, type LevelShown, LITTLE_GIANT } from '../engine/life/index.ts';
import { DUAL_QUATERNION_FLOATS, type Vec3 } from '../engine/math/index.ts';
import { places } from '../engine/mappings/index.ts';
import type { LittleGiant } from '../engine/physics/index.ts';
import { type CaveView, type Colour, metresFromNearest, paintsAt, type PortalPair } from '../engine/world/index.ts';
import { REFERENCE_PIXELS } from './giants-shown.ts';
import { createInBetween } from './in-between.ts';

export const LITTLE_SHOWN = {
  farthest: 160,
  gone: 0.55,
  whole: 1.05,
  farthestMove: 60,
  gallery: [1.85, 1.86, 1.88],
  cave: { middle: 0.8, neon: 0.35, pale: 0.25 },
} as const;

const MOST_COPIES = 2;
const YOUNG = places.handedDown(places.PLACELESS, { aged: -0.7 });

export interface ShownLittleGiant {
  readonly look: (eyes: readonly Vec3[], fieldOfView: number, seconds: number) => void;
  readonly shown: (doors: PortalPair | null, stepped: number, blend: number) => readonly GiantShown[];
  readonly casting: () => readonly CastingBody[];
}

export function hallLight(view: CaveView, at: Vec3): Colour | null {
  const seen = view.seenFrom(at, at);
  if (!seen) return null;
  const { middle, neon, pale } = paintsAt(seen.depth);
  const { cave, gallery } = LITTLE_SHOWN;
  return [0, 1, 2].map((channel) => {
    const own = middle[channel]! * cave.middle + neon[channel]! * cave.neon + pale[channel]! * cave.pale;
    return own + (gallery[channel]! - own) * seen.square;
  }) as unknown as Colour;
}

const sharedOut = (levels: readonly LevelShown[], share: number): readonly LevelShown[] => levels.map(({ level, from, to }) => ({ level, from: from * share, to: to * share }));

export function createShownLittleGiant(little: LittleGiant, asset: GiantAsset, caves: CaveView): ShownLittleGiant {
  const size = GIANT_BONES * DUAL_QUATERNION_FLOATS;
  const copies = Array.from({ length: MOST_COPIES }, () => ({ fresh: new Float32Array(size), glide: createInBetween(size, { stride: DUAL_QUATERNION_FLOATS, turnsAt: 0, farthestMove: LITTLE_SHOWN.farthestMove }) }));
  const choice = createLevelChoice(asset.levels, LITTLE_GIANT.height);
  let clearOfEye = 1;
  let isNear = false;
  const share = (): number => (isNear ? little.presence() * clearOfEye : 0);
  return {
    look: (eyes, fieldOfView, seconds) => {
      const at = little.at();
      isNear = at !== null && metresFromNearest(eyes, at) < LITTLE_SHOWN.farthest;
      if (!isNear || little.presence() === 0) {
        choice.forget();
        return;
      }
      const nearest = Math.min(...little.capsules().flatMap(({ from, to }) => [metresFromNearest(eyes, from), metresFromNearest(eyes, to)]));
      clearOfEye = Math.max(0, Math.min(1, (nearest - LITTLE_SHOWN.gone) / (LITTLE_SHOWN.whole - LITTLE_SHOWN.gone)));
      choice.step(REFERENCE_PIXELS / (2 * Math.tan(fieldOfView / 2)) / Math.max(0.5, nearest), seconds);
    },
    shown: (doors, stepped, blend) => {
      const at = little.at();
      if (!at || share() === 0) return [];
      return little.copies(doors).map((copy, index) => {
        const { fresh, glide } = copies[index]!;
        const bones = glide.mix(little.bonesOn(copy, fresh), GIANT_BONES, stepped, blend);
        return { levels: sharedOut(choice.shown(), share()), bones, clip: copy.clip, height: LITTLE_GIANT.height, place: YOUNG, hall: hallLight(caves, copy.passage ? copy.passage.point(at) : at) };
      });
    },
    casting: () => (share() > 0.5 ? [little.capsules()] : []),
  };
}
