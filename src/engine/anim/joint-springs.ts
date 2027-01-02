/** @central Every joint of the being is a spring that carries the weight above it. `stepJointSprings` takes how hard the ground stops the weight, in multiples of what it weighs at rest, and lets each spring give and swing back at its own pace, so the trunk folds first and the head and arms follow. `compressed` bends the body by them around an unmoved weight; near the end of a joint's range the last `cushion` degrees grow ever stiffer, so a joint is pressed toward its limit and never strikes it. All measures are shares of the body's own limbs and ranges. Every spring swings less each time and comes to rest where the pose itself holds the joint. */
import { arranged, armBonesOf, footPlaceOf, type ArmBones } from '../body/arranged.ts';
import { LIMB, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { bendingRoom } from '../body/joint-limits.ts';
import { massCentre } from '../body/mass-centre.ts';
import { cushioned } from '../math/cushion.ts';
import { add, distanceBetween, mix, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from './second-order.ts';

export const JOINT_SPRINGS = {
  spine: { motion: { frequency: 2, damping: 0.6, response: 0 }, degreesPerWeight: 5 },
  neck: { motion: { frequency: 2.5, damping: 0.55, response: 0 }, degreesPerWeight: 3 },
  shoulder: { motion: { frequency: 1.8, damping: 0.55, response: 0 }, degreesPerWeight: 4 },
  elbow: { motion: { frequency: 2.2, damping: 0.55, response: 0 }, degreesPerWeight: 5.5 },
} as const satisfies Record<string, { readonly motion: Motion; readonly degreesPerWeight: number }>;

export const LEG_SPRING = { motion: { frequency: 2.4, damping: 0.55, response: 0 }, legsPerWeight: 0.012 } as const;
export const SPRING_CUSHION = { degrees: 25, legs: 0.14, shortestLeg: 0.47, heaviest: 9, heavyFrom: 4, kneesAhead: 0.005, settledWithin: 0.02 } as const;

type Sprung = keyof typeof JOINT_SPRINGS;

export interface JointSprings {
  readonly bent: Readonly<Record<Sprung, SecondOrder>>;
  readonly sunk: SecondOrder;
}

export interface Bearing {
  readonly share: number;
  readonly onFeet: number;
  readonly freeArms: number;
  readonly doHipsTurn?: boolean;
}

const STILL = settleAt([0, 0, 0]);
const SPRUNG = Object.keys(JOINT_SPRINGS) as readonly Sprung[];
const RIGHT: Vec3 = [1, 0, 0];
const AHEAD: Vec3 = [0, 0, 1];
const LEG = LIMB.thigh + LIMB.shin;
const DEGREE = Math.PI / 180;

export const RELAXED: JointSprings = { bent: { spine: STILL, neck: STILL, shoulder: STILL, elbow: STILL }, sunk: STILL };

const isSettled = ({ bent, sunk }: JointSprings): boolean => [...Object.values(bent), sunk].every(({ value, velocity }) => Math.abs(value[0]) < SPRING_CUSHION.settledWithin && Math.abs(velocity[0]) < SPRING_CUSHION.settledWithin);

export function stepJointSprings(springs: JointSprings, load: number, seconds: number): JointSprings {
  if (load === 0 && isSettled(springs)) return RELAXED;
  const { heaviest, heavyFrom } = SPRING_CUSHION;
  const felt = cushioned(load, heaviest, heaviest - heavyFrom);
  const pressed = (spring: SecondOrder, motion: Motion, perWeight: number): SecondOrder => stepSecondOrder(spring, motion, [felt * perWeight, 0, 0], seconds);
  const bent = Object.fromEntries(SPRUNG.map((name) => [name, pressed(springs.bent[name], JOINT_SPRINGS[name].motion, JOINT_SPRINGS[name].degreesPerWeight)])) as Record<Sprung, SecondOrder>;
  return { bent, sunk: pressed(springs.sunk, LEG_SPRING.motion, LEG_SPRING.legsPerWeight * LEG) };
}

function bendOf(pose: BodyPose, pivot: Joint, spring: SecondOrder, share: number): number {
  const wish = spring.value[0] * share;
  const { ahead, back } = bendingRoom(pose, pivot);
  return cushioned(wish, wish > 0 ? ahead : back, SPRING_CUSHION.degrees) * DEGREE;
}

function pressedArm(base: BodyPose, side: Side, { bent }: JointSprings, share: number): ArmBones {
  const swing = bendOf(base, `shoulder${side}`, bent.shoulder, share);
  const bend = swing + bendOf(base, `elbow${side}`, bent.elbow, share);
  const { upperArm, forearm, hand } = armBonesOf(base, side);
  return { upperArm: rotateAround(upperArm, RIGHT, -swing), forearm: rotateAround(forearm, RIGHT, -bend), hand: rotateAround(hand, RIGHT, -bend) };
}

function sinkOf(base: BodyPose, { sunk }: JointSprings, { share, onFeet }: Bearing): number {
  const shortest = Math.min(...SIDES.map((side) => distanceBetween(base[`hip${side}`], base[`ankle${side}`])));
  return cushioned(sunk.value[0] * share * onFeet, shortest - SPRING_CUSHION.shortestLeg * LEG, SPRING_CUSHION.legs * LEG);
}

function kneeAim(base: BodyPose, side: Side): Vec3 {
  return add(sub(base[`knee${side}`], mix(base[`hip${side}`], base[`ankle${side}`], 0.5)), scale(AHEAD, SPRING_CUSHION.kneesAhead));
}

export function compressed(base: BodyPose, springs: JointSprings, bearing: Bearing): BodyPose {
  const { share, freeArms } = bearing;
  if (share <= 0 || springs === RELAXED) return base;
  const { spine, neck } = springs.bent;
  const arms = Object.fromEntries(SIDES.map((side) => [side, pressedArm(base, side, springs, share * freeArms)])) as Record<Side, ArmBones>;
  return arranged(base, {
    feet: { L: footPlaceOf(base, 'L'), R: footPlaceOf(base, 'R') },
    lean: bendOf(base, 'belly', spine, share),
    nod: bendOf(base, 'neck', neck, share),
    arms: (_, side) => arms[side],
    centre: sub(massCentre(base), [0, sinkOf(base, springs, bearing), 0]),
    knees: (side) => kneeAim(base, side),
    doHipsTurn: bearing.doHipsTurn === true,
  });
}
