/** @central A giant's leg: three bones that fold by one number. Folding turns the joints against each other in the way that leg bends, knees ahead and hocks behind, so the reach from hip to ankle shrinks smoothly and there is always exactly one answer, with no joint that can flip. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { joined, NO_TURN, turnAbout, turnBetween } from '../../math/quaternion.ts';
import { STILL_MOVES } from '../../mappings/rigging/still-moves.ts';
import { add, distanceBetween, length, sub, type Vec3 } from '../../math/vec3.ts';

const ACROSS: Vec3 = [0, 0, 1];
const MOST_FOLD = 2.2;
const LEAST_FOLD = -0.6;
const STRAIGHTENING_SAMPLES = 60;

export interface LegShape {
  readonly upper: Vec3;
  readonly middle: Vec3;
  readonly lower: Vec3;
  readonly bend: readonly [middle: number, lower: number];
}

export interface Leg {
  readonly shape: LegShape;
  readonly straightest: number;
  readonly reach: number;
}

export interface FoldedLeg {
  readonly turns: readonly [upper: Quaternion, middle: Quaternion, lower: Quaternion];
  readonly fold: number;
}

function foldedTurns({ bend }: LegShape, fold: number): readonly [Quaternion, Quaternion] {
  return [turnAbout(ACROSS, bend[0] * fold), turnAbout(ACROSS, (bend[0] + bend[1]) * fold)];
}

function ankleOf(shape: LegShape, fold: number): Vec3 {
  const [middle, lower] = foldedTurns(shape, fold);
  return add(shape.upper, add(rotateByQuaternion(middle, shape.middle), rotateByQuaternion(lower, shape.lower)));
}

export function createLeg(shape: LegShape): Leg {
  const folds = Array.from({ length: STRAIGHTENING_SAMPLES + 1 }, (_, sample) => LEAST_FOLD + (sample / STRAIGHTENING_SAMPLES) * (0.4 - LEAST_FOLD));
  const straightest = folds.reduce((best, fold) => (length(ankleOf(shape, fold)) > length(ankleOf(shape, best)) ? fold : best));
  return { shape, straightest, reach: length(ankleOf(shape, straightest)) };
}

export function foldLeg(leg: Leg, body: Quaternion, hip: Vec3, ankle: Vec3, halvings: number = STILL_MOVES.mostHalvings): FoldedLeg {
  const wanted = distanceBetween(hip, ankle);
  let [open, shut] = [leg.straightest, MOST_FOLD];
  for (let step = 0; step < halvings; step++) {
    const fold = (open + shut) / 2;
    if (length(ankleOf(leg.shape, fold)) > wanted) open = fold;
    else shut = fold;
  }
  const fold = (open + shut) / 2;
  const [middle, lower] = foldedTurns(leg.shape, fold);
  const aim = joined(turnBetween(rotateByQuaternion(body, ankleOf(leg.shape, fold)), sub(ankle, hip)), body);
  return { turns: [joined(aim, NO_TURN), joined(aim, middle), joined(aim, lower)], fold };
}
