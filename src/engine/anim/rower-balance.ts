/** @central A rower who keeps the balance in a boat that drifts, heels or is knocked. The hull's tilt and the way it speeds up say which way the weight is felt, and the shared counterweight solver (mappings/rigging/counterweight.ts) says how far the weight has come off the seat. All limbs answer together: the trunk comes over the other way, the head stays upright, the knees swing across over the braced feet, and when the boat is left to drift and heels too far for that, the hand on the high side lets go of its oar and the arm goes out as a counterweight. The limbs give each other room by their own distance fields (body/limbs-apart.ts). Everything goes on springs that never swing past, and a boat that lies level leaves the rower as they were. The frame is the boat's own, with the rower's face to the stern. */
import { blendedShape, HAND_SHAPES, type HandPose } from '../body/hands.ts';
import { type BodyPose, type Joint, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import { roomFor } from '../body/limbs-apart.ts';
import { armWeight, massCentre } from '../body/mass-centre.ts';
import { counterweighed, type Springiness, type Sprung, sprungTo, sprungToward, upUnder } from '../mappings/rigging/index.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { withArmToward } from './free-arm.ts';
import { type FootGoal, type Reached, reachedPose, type Stance } from './reaching.ts';
import { rowerStance, type RowerReach } from './row.ts';

export const ROWER_BALANCE = {
  feels: { rate: 10, damping: 1.1, hardest: 12, fastest: 0.6, foresees: 0.18 },
  trunk: { rate: 9, damping: 1.1, comesOver: 0.19, most: 17 },
  knees: { perDegree: 0.06 },
  feet: { comeIn: 0.15, lift: 0.03, flatter: 0.55 },
  head: 0.7,
  arms: { rate: 6.5, damping: 1.1, from: 0.014, fully: 0.034, far: 0.5, outward: 1.1, elbow: 0.035, wrist: 0.03 },
  busy: 0.4,
  drifts: { rate: 2.5, damping: 1.1 },
  kneeRadius: 0.05,
} as const;

const ELBOW_BELOW: Vec3 = [0, -0.87, -0.5];
const NOWHERE: Vec3 = [0, 0, 0];
const STILL: Sprung<Vec3> = { value: NOWHERE, speed: NOWHERE };
const AT_NOTHING: Sprung<number> = { value: 0, speed: 0 };
const DEGREES = 180 / Math.PI;

export interface RowerBalance {
  readonly felt: Sprung<Vec3>;
  readonly trunk: Sprung<Vec3>;
  readonly drifts: Sprung<number>;
  readonly frees: Readonly<Record<Side, Sprung<number>>>;
  readonly arms: Readonly<Record<Side, Sprung<Vec3>>>;
  readonly knees: Readonly<Record<Side, Sprung<Vec3>>>;
  readonly up: Vec3 | null;
  readonly pose: BodyPose | null;
}

export interface HullFeel {
  readonly up: Vec3;
  readonly speedsUp: Vec3;
  readonly gravity: number;
  readonly isDrifting: boolean;
}

export interface Balanced {
  readonly balance: RowerBalance;
  readonly reached: Reached;
  readonly shifts: Vec3;
}

const portward = (side: Side): number => -sideSign(side);
const outOf = (side: Side): Vec3 => [portward(side), 0, 0];
export const SEATED_STILL: RowerBalance = { felt: STILL, trunk: STILL, drifts: AT_NOTHING, frees: { L: AT_NOTHING, R: AT_NOTHING }, arms: { L: { value: outOf('L'), speed: NOWHERE }, R: { value: outOf('R'), speed: NOWHERE } }, knees: { L: STILL, R: STILL }, up: null, pose: null };

const forSides = <Made>(made: (side: Side) => Made): Readonly<Record<Side, Made>> => ({ L: made('L'), R: made('R') });
const armJoints = (side: Side): readonly Joint[] => [`shoulder${side}`, `elbow${side}`, `wrist${side}`];
const legJoints = (side: Side): readonly Joint[] => [`hip${side}`, `knee${side}`, `ankle${side}`];
const held = (value: Vec3, most: number): Vec3 => scale(value, Math.min(1, most / Math.max(1e-9, length(value))));
const gently = (degrees: number): number => ROWER_BALANCE.trunk.most * Math.tanh(degrees / ROWER_BALANCE.trunk.most);
const eased = (sprung: Sprung<Vec3>, goal: Vec3, spring: Springiness, seconds: number): Sprung<Vec3> => sprungToward(sprung, goal, spring, seconds);

function roomForArm(pose: BodyPose | null, side: Side): Vec3 {
  if (!pose) return NOWHERE;
  const { elbow, wrist } = ROWER_BALANCE.arms;
  return add(roomFor(pose, `elbow${side}`, elbow, armJoints(side)), roomFor(pose, `wrist${side}`, wrist, armJoints(side)));
}

function drawnIn({ ankle, toes, knee }: FootGoal, share: number): FootGoal {
  const { comeIn, lift, flatter } = ROWER_BALANCE.feet;
  return { ankle: add(ankle, [0, lift * Math.sin(Math.PI * Math.min(1, share)), comeIn * share]), toes: [toes[0], toes[1] * (1 - flatter * share), toes[2]], knee };
}

function stanceOf(rest: Stance, { trunk, knees, drifts }: RowerBalance, up: Vec3): Stance {
  const perMetre = DEGREES / ROWER_BALANCE.trunk.comesOver;
  const rolls = gently(trunk.value[0] * perMetre);
  return {
    ...rest,
    lean: rest.lean - gently(trunk.value[2] * perMetre),
    roll: { trunk: rolls, head: Math.atan2(up[0], up[1]) * DEGREES * ROWER_BALANCE.head },
    feet: forSides((side) => {
      const { ankle, toes, knee } = drawnIn(rest.feet[side], drifts.value);
      return { ankle, toes, knee: add(knee, add([rolls * ROWER_BALANCE.knees.perDegree, 0, 0], knees[side].value)) };
    }),
  };
}

const facedAbout = (pose: BodyPose): BodyPose => Object.fromEntries(Object.entries(pose).map(([joint, [x, y, z]]) => [joint, [-x, y, -z]])) as unknown as BodyPose;

function withFreeArms({ pose, hands }: Reached, { frees, arms }: RowerBalance): Reached {
  const freed = SIDES.filter((side) => frees[side].value > 1e-4);
  if (freed.length === 0) return { pose, hands };
  const share = (side: Side): number => Math.min(1, frees[side].value);
  const spread = freed.reduce((now, side) => {
    const [x, y, z] = normalize(arms[side].value);
    return withArmToward(now, { side, toward: [-x, y, -z] }, share(side), ELBOW_BELOW);
  }, facedAbout(pose));
  const open = (side: Side): HandPose => ({ ...hands[side], shape: blendedShape(hands[side].shape, HAND_SHAPES.open, share(side)), held: hands[side].held * (1 - share(side)) });
  return { pose: facedAbout(spread), hands: { ...hands, ...Object.fromEntries(freed.map((side) => [side, open(side)])) } };
}

export function balancedRower(before: RowerBalance, reach: RowerReach, { up, speedsUp, gravity, isDrifting }: HullFeel, seconds: number): Balanced {
  const { feels, trunk, arms, busy, drifts, kneeRadius } = ROWER_BALANCE;
  const rest = rowerStance(reach);
  const seated = reachedPose(rest).pose;
  const centre = massCentre(seated);
  const drifting = sprungTo(before.drifts, isDrifting ? 1 : 0, drifts, seconds);
  const felt = eased(before.felt, held(speedsUp, feels.hardest), feels, seconds);
  const upTurns = held(scale(sub(up, before.up ?? up), 1 / seconds), feels.fastest);
  const weightGoes = upUnder(normalize(add(up, scale(upTurns, feels.foresees))), felt.value, gravity);
  const support = { over: [centre[0], reach.hips[1], centre[2]] as Vec3, up: weightGoes };
  const wholly = counterweighed([[centre, 1]], [], support).left;
  const frees = forSides((side) => sprungTo(before.frees[side], isDrifting ? smoothstep(arms.from, arms.fully, -wholly[0] * portward(side)) : 0, arms, seconds));
  const limbs = SIDES.map((side) => {
    const { arm, rest: others } = armWeight(seated, side);
    const weighs = arm.weighs * frees[side].value;
    const hangs = scale(sub(centre, scale(others[0], others[1])), frees[side].value);
    return { pivot: seated[`shoulder${side}`], weighs, reaches: arm.reaches, hangs };
  });
  const stays = 1 - limbs.reduce((sum, { weighs }) => sum + weighs, 0);
  const without = scale(limbs.reduce<Vec3>((sum, { hangs }) => sub(sum, hangs), centre), 1 / stays);
  const { toward, left } = counterweighed([[without, stays]], limbs, support);
  const share = busy + (1 - busy) * drifting.value;
  const balance: RowerBalance = {
    felt,
    frees,
    drifts: drifting,
    trunk: eased(before.trunk, scale(left, -share), trunk, seconds),
    arms: forSides((side) => eased(before.arms[side], add(normalize(add(toward[SIDES.indexOf(side)]!, scale(outOf(side), arms.outward))), scale(roomForArm(before.pose, side), 1 / arms.far)), arms, seconds)),
    knees: forSides((side) => eased(before.knees[side], before.pose ? scale(roomFor(before.pose, `knee${side}`, kneeRadius, legJoints(side)), 4) : NOWHERE, trunk, seconds)),
    up,
    pose: null,
  };
  const reached = withFreeArms(reachedPose(stanceOf(rest, balance, weightGoes)), balance);
  return { balance: { ...balance, pose: reached.pose }, reached, shifts: sub(massCentre(reached.pose), centre) };
}
