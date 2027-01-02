/** @central Hangs the cloth of every garment that is made of cloth on whoever wears it, the being and everybody else alike. The cloth is moved in a thread of its own (garments/cloth-thread.ts), so no picture ever waits for it: each picture asks for the next places as soon as the last ones have come, with all the time that has passed since, and shows the latest it has. Those are in the frame of the wearer, so a cloth that is a picture old still sits where its wearer is now, and the card keeps it out of the limbs as they stand now. A wearer, known by `who`, has one cloth however often it is seen in a picture, as on both sides of a portal. Where a browser refuses the thread, the page moves the cloth itself. */
import { BODIES, fleshOf, wornFrame } from '../../engine/body/index.ts';
import type { FrameView } from '../../engine/gpu/index.ts';
import { GRAVITY } from '../../engine/gravity/index.ts';
import { geometry, type cloth } from '../../engine/mappings/index.ts';
import { distanceBetween, foundIn, normalize, type Pose, scale, type Vec3 } from '../../engine/math/index.ts';
import { type ClothsAsked, type ClothWearer, collarOn, createWornCloths, type HungNet, limbRows, sizeFor, WORN_CLOTHS } from '../../engine/world/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import clothThread from './cloth-thread.ts?thread';

type Dressed = FrameView['dressed'];
type DressedCopy = Dressed[number];

export interface AroundGarments {
  readonly seconds: number;
  readonly camera: Vec3;
  readonly windAt: (at: Vec3) => Vec3;
}

export interface HangsGarments {
  readonly hang: (dressed: Dressed, around: AroundGarments) => Dressed;
}

const wearsCloth = ({ outfit }: DressedCopy): boolean => outfit.has('poncho');

const within = (frame: Pose, limbs: readonly cloth.Limb[]): readonly cloth.Limb[] => limbs.map((limb) => ({ ...limb, from: foundIn(frame, limb.from), to: foundIn(frame, limb.to) }));

const wearerOf = ({ who, body, bones, pose }: DressedCopy, { camera, windAt }: AroundGarments): ClothWearer => ({
  who,
  body,
  around: { gravity: scale(normalize(pose.pelvis), -GRAVITY), wind: windAt(pose.pelvis), limbs: fleshOf(body, bones), bodies: [], wearer: wornFrame(pose), pins: collarOn(body, bones), pixel: geometry.pixelFrom(Math.max(WORN_CLOTHS.nearest, distanceBetween(pose.pelvis, camera))) },
});

function hungOn(copy: DressedCopy, nets: readonly HungNet[]): DressedCopy {
  const { who, body, bones, pose } = copy;
  const hung = wearsCloth(copy) ? nets.find((each) => each.who === who && each.body === body) : undefined;
  if (!hung) return copy;
  const frame = wornFrame(pose);
  return { ...copy, hangs: { poncho: { net: hung.net, limbs: limbRows(body, within(frame, fleshOf(body, bones))), frame: { ...frame, size: sizeFor(BODIES[body]) } } } };
}

export function createHungGarments(signal: AbortSignal): HangsGarments {
  const asking = createAskedThread<ClothsAsked>(clothThread, signal);
  let inPage: ReturnType<typeof createWornCloths> | undefined;
  let nets: readonly HungNet[] = [];
  let isWaiting = false;
  let movedAt = 0;
  const ask = (asked: ClothsAsked): void => {
    if (inPage) {
      nets = inPage(asked);
      return;
    }
    isWaiting = true;
    asking<readonly HungNet[]>(asked).then((moved) => {
      nets = moved;
    }, () => {
      inPage = createWornCloths();
    }).finally(() => {
      isWaiting = false;
    });
  };
  return {
    hang: (dressed, around) => {
      const wearers = dressed.filter((copy, index) => wearsCloth(copy) && dressed.findIndex(({ who }) => who === copy.who) === index);
      if (!isWaiting && (wearers.length > 0 || nets.length > 0)) {
        ask({ passed: Math.max(0, Math.min(WORN_CLOTHS.longestStep, around.seconds - movedAt)), wearers: wearers.map((copy) => wearerOf(copy, around)) });
        movedAt = around.seconds;
      }
      return dressed.map((copy) => hungOn(copy, nets));
    },
  };
}
