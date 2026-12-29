/** @central Lays the movement of the being onto the body it wears. The world, its physics and every motion know one skeleton, the one of figure-rig.ts. Another body turns each of its bones exactly as that skeleton does, with its own lengths, and then keeps what the skeleton touches: its soles stand where the skeleton's soles stand, a hand that holds something holds it at the same place, two fingers that pinch something meet at the same point, each body with the fingers it has, and where a limb would be too short the whole body comes nearer. Whatever is taught to the skeleton is therefore taught to every body. */
import { add, distanceBetween, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { buildOf, LIMB, SIDES, sideSign, type BodyPose, type Joint, type Side } from './anatomy.ts';
import { BODIES, type Physique } from './bodies.ts';
import { handSpace, PINCHING, pinchOf } from './book-grip.ts';
import { frameOf, toLocal, toWorld, type FrameName } from './frames.ts';
import { type HandPose, type HandsPose, exchangedShape, turnedBy } from './hands.ts';
import { turnOf } from './skinning.ts';
import { bentToward, solveTwoBone } from './two-bone.ts';

export const FITTING = {
  palmAt: 0.51,
  straightest: 0.998,
  comesNearer: 4,
  kneesAhead: 0.03,
  standsCloser: 0.3,
} as const;

export interface Touching {
  readonly hands: Readonly<Record<Side, number>>;
  readonly feet: number;
  readonly pinching?: Readonly<Record<Side, Pick<HandPose, 'palm' | 'pinches'>>>;
}

export type Fitting = (pose: BodyPose, touching: Touching) => BodyPose;

interface Reach {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly most: number;
  readonly share: number;
}

const UPWARD: Vec3 = [0, 1, 0];
const AHEAD: Vec3 = [0, 0, 1];
const midHip = (pose: BodyPose): Vec3 => mix(pose.hipL, pose.hipR, 0.5);

function nearer(reaches: readonly Reach[]): Vec3 {
  let moved: Vec3 = [0, 0, 0];
  for (let pass = 0; pass < FITTING.comesNearer; pass++) {
    for (const { from, to, most, share } of reaches) {
      const away = sub(to, add(from, moved));
      const far = length(away);
      if (far > most) moved = add(moved, scale(away, (share * (far - most)) / far));
    }
  }
  return moved;
}

export type HandsFitting = (hands: HandsPose) => HandsPose;

export function createHandsFitting(body: Physique): HandsFitting {
  if (body === BODIES.male) return (hands) => hands;
  const ownFingers = (hand: HandPose): HandPose => (hand.pinches ? { ...hand, shape: exchangedShape(hand.shape, PINCHING().shape, pinchOf(body).shape, hand.pinches) } : hand);
  return ({ L, R }) => ({ L: ownFingers(L), R: ownFingers(R) });
}

export function createFitting(body: Physique): Fitting {
  const { rest } = body;
  const skeleton = BODIES.male.rest;
  if (rest === skeleton) return (pose) => pose;
  const between = (from: Joint, to: Joint): Vec3 => sub(rest[to], rest[from]);
  const { thigh, shin, upperArm, forearm, hand } = buildOf(rest).limb;
  const palmsNearer = FITTING.palmAt * (LIMB.hand - hand);
  const closer = FITTING.standsCloser * (skeleton.ankleR[0] - rest.ankleR[0]);
  const lower = 1 - rest.hipR[1] / skeleton.hipR[1];

  return (pose, touching) => {
    const turned = (child: Joint, offset: Vec3): Vec3 => turnedBy(turnOf(pose, child), offset);
    const withFrame = (name: FrameName, offset: Vec3): Vec3 => toWorld(frameOf(pose, name), toLocal(frameOf(skeleton, name), offset));
    const next = (parent: Joint, child: Joint, from: Vec3): Vec3 => add(from, turned(child, between(parent, child)));
    const soleOf = (side: Side): Vec3 => sub(pose[`ankle${side}`], turned(`toe${side}`, scale(UPWARD, skeleton.ankleR[1])));

    const falls = SIDES.reduce<Vec3>((sum, side) => add(sum, scale(sub(soleOf(side), pose[`hip${side}`]), 0.5 * lower * touching.feet)), [0, 0, 0]);
    const middle = add(midHip(pose), falls);
    const ofPelvis = (joint: Joint): Vec3 => add(middle, withFrame('pelvis', sub(rest[joint], midHip(rest))));
    const pelvis = ofPelvis('pelvis');
    const belly = next('pelvis', 'belly', pelvis);
    const chest = next('belly', 'chest', belly);
    const neck = next('chest', 'neck', chest);
    const trunk = { pelvis, belly, chest, neck, head: next('neck', 'head', neck) };

    const limbs = SIDES.map((side) => {
      const [hip, shoulder] = [ofPelvis(`hip${side}`), next('chest', `shoulder${side}`, chest)];
      const [knee, elbow] = [next(`hip${side}`, `knee${side}`, hip), next(`shoulder${side}`, `elbow${side}`, shoulder)];
      const [ankle, wrist] = [next(`knee${side}`, `ankle${side}`, knee), next(`elbow${side}`, `wrist${side}`, elbow)];
      const stands = add(soleOf(side), turned(`toe${side}`, [-sideSign(side) * closer, rest.ankleR[1], 0]));
      const [wristThere, fingers] = [pose[`wrist${side}`], normalize(sub(pose[`hand${side}`], pose[`wrist${side}`]))];
      const pinching = touching.pinching?.[side];
      const grasps = add(wristThere, scale(fingers, palmsNearer));
      const holds = pinching?.pinches ? mix(grasps, handSpace({ wrist: wristThere, fingers, palm: pinching.palm }, side).toWorld(sub(PINCHING().at, pinchOf(body).at)), pinching.pinches) : grasps;
      return { side, hip, knee, ankle, stands, shoulder, elbow, wrist, holds };
    });
    const moved = nearer([
      ...limbs.map(({ side, shoulder, holds }) => ({ from: shoulder, to: holds, most: (upperArm + forearm) * FITTING.straightest, share: touching.hands[side] })),
      ...limbs.map(({ hip, stands }) => ({ from: hip, to: stands, most: (thigh + shin) * FITTING.straightest, share: touching.feet })),
    ]);
    const kept = (at: Vec3): Vec3 => add(at, moved);
    const jointed = limbs.flatMap(({ side, hip, knee, ankle, stands, shoulder, elbow, wrist, holds }) => {
      const [hipAt, shoulderAt] = [kept(hip), kept(shoulder)];
      const ahead = scale(turned(`knee${side}`, AHEAD), FITTING.kneesAhead);
      const leg = solveTwoBone(hipAt, mix(kept(ankle), stands, touching.feet), thigh, shin, add(sub(knee, hip), ahead));
      const arm = solveTwoBone(shoulderAt, mix(kept(wrist), holds, touching.hands[side]), upperArm, forearm, bentToward(shoulder, elbow, wrist));
      return [
        [`hip${side}`, hipAt], [`knee${side}`, leg.middle], [`ankle${side}`, leg.end], [`toe${side}`, next(`ankle${side}`, `toe${side}`, leg.end)],
        [`shoulder${side}`, shoulderAt], [`elbow${side}`, arm.middle], [`wrist${side}`, arm.end], [`hand${side}`, next(`wrist${side}`, `hand${side}`, arm.end)],
      ] as const;
    });
    return { ...Object.fromEntries(Object.entries(trunk).map(([joint, at]) => [joint, kept(at)])), ...Object.fromEntries(jointed) } as BodyPose;
  };
}
