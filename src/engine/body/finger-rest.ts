/** @central Fingers that rest on a surface. A finger that lies on something folds just so far that its flesh meets it, each finger by itself, as the legs of a spider each find their own footing, though all of them stay part of one hand. `fingerFold` says how far a finger folds to reach a surface that lies `deep` metres under the line of the wrist, from bent a little back against a flat wall to curled round a hollow, and `restingHand` makes a whole hand of five such depths. The folds are worked out once, from the bones and the flesh of the hand, so asking costs nothing. */
import { FINGER_FLESH, FINGERS, HAND_REST, type Finger } from './hand-rig.ts';
import { foldedFinger, HAND_SHAPES, movedBy, WRIST_AT_REST, type FingerFold, type HandShape } from './hands.ts';

export const FINGER_REST = {
  curls: { least: -0.35, most: 1 },
  perCurl: [0.9, 0.75, 0.45],
  bends: [0, 0.1, 0.08],
  thumb: { lifted: -0.75, lowered: 0.6 },
  samples: 28,
} as const;

export type FingerDepths = Readonly<Record<Finger, number>>;

interface Folded {
  readonly fold: FingerFold;
  readonly across: number;
}

const curledBy = (curl: number): FingerFold => FINGER_REST.perCurl.map((per, joint) => FINGER_REST.bends[joint]! + per * (joint === 0 ? curl : Math.max(0, curl))) as unknown as FingerFold;

function foldedAt(finger: Finger, share: number): Folded {
  if (finger === 'thumb') return { fold: HAND_SHAPES.open.thumb, across: FINGER_REST.thumb.lifted + (FINGER_REST.thumb.lowered - FINGER_REST.thumb.lifted) * share };
  const { least, most } = FINGER_REST.curls;
  return { fold: curledBy(least + (most - least) * share), across: 0 };
}

const shapeOf = (finger: Finger, { fold, across }: Folded): HandShape => ({ ...HAND_SHAPES.open, across, [finger]: fold });

export function fingerDepth(finger: Finger, shape: HandShape): number {
  const bones = foldedFinger(finger, shape);
  return Math.max(...bones.map((bone, phalanx) => WRIST_AT_REST[1] - movedBy(bone, HAND_REST[finger][phalanx + 1]!)[1] + FINGER_FLESH[finger][phalanx]!));
}

function depthsOf(finger: Finger): readonly number[] {
  let deepest = -Infinity;
  return Array.from({ length: FINGER_REST.samples + 1 }, (_, sample) => (deepest = Math.max(deepest, fingerDepth(finger, shapeOf(finger, foldedAt(finger, sample / FINGER_REST.samples))))));
}

const DEPTHS = Object.fromEntries(FINGERS.map((finger) => [finger, depthsOf(finger)])) as Readonly<Record<Finger, readonly number[]>>;

function shareAt(finger: Finger, deep: number): number {
  const depths = DEPTHS[finger];
  const above = depths.findIndex((depth) => depth >= deep);
  if (above <= 0) return above < 0 ? 1 : 0;
  const [low, high] = [depths[above - 1]!, depths[above]!];
  return (above - 1 + (deep - low) / (high - low)) / FINGER_REST.samples;
}

export const reachOfFinger = (finger: Finger): { readonly least: number; readonly most: number } => ({ least: DEPTHS[finger][0]!, most: DEPTHS[finger].at(-1)! });

export const fingerFold = (finger: Finger, deep: number): FingerFold => foldedAt(finger, shareAt(finger, deep)).fold;

export function restingHand(depths: FingerDepths): HandShape {
  const folds = Object.fromEntries(FINGERS.map((finger) => [finger, fingerFold(finger, depths[finger])])) as Record<Finger, FingerFold>;
  return { ...folds, across: foldedAt('thumb', shareAt('thumb', depths.thumb)).across };
}
