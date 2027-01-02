/** @central A body posed by what it touches. A stance says where the hips are, which way the body faces, how far it leans, where the feet stand and what each hand holds or reaches for; the limbs are solved from that, so feet and hands are exactly where they are put as long as the limbs are long enough. A hand that goes from above its shoulder to below it swings `around` it, never through it. Any frame will do, with y up: a boat's own, for one. */
import { smoothstep } from '../math/smoothstep.ts';
import { bendHingeBy, elbowAim, hingeBend, JOINT_LIMITS, limitExcess, type JointLimit } from '../body/joint-limits.ts';
import { LIMB, REST_POSE, sideSign, SIDES, type BodyPose, type Joint, type Side } from '../body/anatomy.ts';
import { gripAround, handOnBar, type BarToHold } from '../body/grip.ts';
import { blendedShape, HAND_SHAPES, type HandPose, type HandShape, type HandsPose } from '../body/hands.ts';
import { solveTwoBone, type TwoBone } from '../body/two-bone.ts';
import { add, cross, length, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

export interface HeldBar extends BarToHold {
  readonly lay?: Vec3;
}

export interface FreeHand {
  readonly fromShoulder: Vec3;
  readonly shape: HandShape;
  readonly hand?: Vec3;
}

export type HandGoal = { readonly holds: HeldBar } | { readonly free: FreeHand };

export interface HandPlan {
  readonly from: HandGoal;
  readonly to: HandGoal;
  readonly share: number;
  readonly lift?: Vec3;
  readonly around?: Vec3;
}

export interface FootGoal {
  readonly ankle: Vec3;
  readonly toes: Vec3;
  readonly knee: Vec3;
}

export interface Roll {
  readonly trunk: number;
  readonly head: number;
}

export interface Stance {
  readonly hips: Vec3;
  readonly facing: Vec3;
  readonly lean: number;
  readonly turn: number;
  readonly roll?: Roll;
  readonly hipShare: number;
  readonly headShare: number;
  readonly nod?: number;
  readonly elbows?: Vec3;
  readonly feet: Readonly<Record<Side, FootGoal>>;
  readonly hands: Readonly<Record<Side, HandPlan>>;
}

export interface Reached {
  readonly pose: BodyPose;
  readonly hands: HandsPose;
}

export const REACHING = { elbowPole: [0.75, -1, -0.45], opensHand: 1, opensFirst: 0.12, liftsOff: 0.085, foldsRound: 0.3, laysHand: 1.2, freeHand: [0, -0.35, 1], swivels: 1.5, swivelSteps: 10, swivelCost: 40, swivelBlends: 25 } as const;

const DEGREE = Math.PI / 180;
const RIGHT: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const FORWARD: Vec3 = [0, 0, 1];
const LEVEL: Roll = { trunk: 0, head: 0 };
const REST_MID_HIP: Vec3 = [0, REST_POSE.hipR[1], REST_POSE.hipR[2]];

interface PlacedHand {
  readonly wrist: Vec3;
  readonly hand: Vec3;
  readonly palm: Vec3;
  readonly shape: HandShape;
  readonly held: number;
}

type Faced = (local: Vec3) => Vec3;

function facedBy(facing: Vec3): Faced {
  const right = cross(UP, facing);
  return ([x, y, z]) => add(add(scale(right, x), scale(UP, y)), scale(facing, z));
}

function handFor(goal: HandGoal, side: Side, shoulder: Vec3, pole: Vec3, faced: Faced): PlacedHand {
  const sign = sideSign(side);
  const forearmTo = (wrist: Vec3): Vec3 => normalize(sub(wrist, solveTwoBone(shoulder, wrist, LIMB.upperArm, LIMB.forearm, pole).middle));
  if ('free' in goal) {
    const { fromShoulder, shape, hand } = goal.free;
    const wrist = add(shoulder, faced([fromShoulder[0] * sign, fromShoulder[1], fromShoulder[2]]));
    return { wrist, hand: hand ? faced(hand) : normalize(add(scale(forearmTo(wrist), 1.6), faced(REACHING.freeHand))), palm: faced([-sign * 0.5, -1, 0]), shape, held: 0.6 };
  }
  const { holds } = goal;
  const { lay } = holds;
  const wristward = (wrist: Vec3): Vec3 => (lay ? normalize(add(forearmTo(wrist), scale(lay, REACHING.laysHand))) : forearmTo(wrist));
  return { ...handOnBar(holds, side, wristward, lay ?? normalize(sub(holds.at, shoulder))), shape: gripAround(holds.radius).shape, held: 1 };
}

export function sweptRound(shoulder: Vec3, from: Vec3, to: Vec3, way: Vec3, share: number): Vec3 {
  const [a, b] = [sub(from, shoulder), sub(to, shoulder)];
  const direction = mix(mix(normalize(a), way, share), mix(way, normalize(b), share), share);
  return add(shoulder, scale(normalize(direction), (length(a) + (length(b) - length(a)) * share) * (1 - REACHING.foldsRound * Math.sin(Math.PI * share))));
}

function handAlong(plan: HandPlan, side: Side, shoulder: Vec3, pole: Vec3, faced: Faced): PlacedHand {
  const { from, to, share, lift = UP, around } = plan;
  if (share <= 0) return handFor(from, side, shoulder, pole, faced);
  if (share >= 1) return handFor(to, side, shoulder, pole, faced);
  const [a, b] = [handFor(from, side, shoulder, pole, faced), handFor(to, side, shoulder, pole, faced)];
  const away = Math.sin(Math.PI * share);
  const gone = Math.max(0, Math.min(1, (share - REACHING.opensFirst) / (1 - 2 * REACHING.opensFirst)));
  const travelled = gone * gone * (3 - 2 * gone);
  return {
    wrist: around ? sweptRound(shoulder, a.wrist, b.wrist, around, travelled) : add(mix(a.wrist, b.wrist, travelled), scale(lift, Math.sqrt(away) * REACHING.liftsOff)),
    hand: normalize(mix(a.hand, b.hand, share)),
    palm: normalize(mix(a.palm, b.palm, share)),
    shape: blendedShape(blendedShape(a.shape, b.shape, share), HAND_SHAPES.open, Math.min(1, away * 3) * REACHING.opensHand),
    held: a.held + (b.held - a.held) * share,
  };
}

type Limbs = Record<Joint, Vec3>;

function limitsAround(...pivots: readonly Joint[]): readonly JointLimit[] {
  return JOINT_LIMITS.filter(({ pivot }) => pivots.includes(pivot));
}

const LEG_LIMITS = { L: limitsAround('hipL', 'kneeL', 'ankleL'), R: limitsAround('hipR', 'kneeR', 'ankleR') };
export const ARM_LIMITS = { L: limitsAround('shoulderL', 'elbowL', 'wristL'), R: limitsAround('shoulderR', 'elbowR', 'wristR') };

function withinAnkle(limbs: Limbs, side: Side): Limbs {
  const limit = LEG_LIMITS[side].find(({ pivot }) => pivot === `ankle${side}`);
  if (limit?.kind !== 'hinge') return limbs;
  const bend = hingeBend(limbs, limit);
  if (bend !== null) bendHingeBy(limbs, limit, Math.max(limit.min, Math.min(limit.max, bend)) - bend);
  return limbs;
}

export function inComfort(root: Vec3, end: Vec3, bones: readonly [number, number], pole: Vec3, limits: readonly JointLimit[], withLimb: (bent: TwoBone) => Limbs, strikes: (bent: TwoBone) => number = () => 0): TwoBone {
  const along = normalize(sub(end, root));
  const bentBy = (swivel: number): TwoBone => solveTwoBone(root, end, bones[0], bones[1], rotateAround(pole, along, swivel));
  const strainOf = (swivel: number): number => {
    const bent = bentBy(swivel);
    const pose = withLimb(bent);
    return strikes(bent) + limits.reduce((sum, limit) => sum + limitExcess(pose, limit) ** 2, 0) + REACHING.swivelCost * swivel ** 2;
  };
  const { swivels, swivelSteps, swivelBlends } = REACHING;
  const tried = Array.from({ length: 2 * swivelSteps + 1 }, (_, step) => {
    const swivel = (step / swivelSteps - 1) * swivels;
    return { swivel, strain: strainOf(swivel) };
  });
  const least = Math.min(...tried.map(({ strain }) => strain));
  const weighed = tried.map(({ swivel, strain }) => ({ swivel, weight: Math.exp((least - strain) / swivelBlends) }));
  const total = weighed.reduce((sum, { weight }) => sum + weight, 0);
  return bentBy(weighed.reduce((sum, { swivel, weight }) => sum + swivel * weight, 0) / total);
}

type Trunk = Pick<Stance, 'hips' | 'facing' | 'lean' | 'turn' | 'roll' | 'hipShare'>;

function trunkOf({ hips, facing, lean, turn, roll = LEVEL, hipShare }: Trunk) {
  const faced = facedBy(facing);
  const swung = (joint: Joint, share: number, from: Vec3, at: Vec3, rolled = roll.trunk * share, nods = 0): Vec3 => add(at, faced(rotateAround(rotateAround(rotateAround(sub(REST_POSE[joint], from), UP, turn * DEGREE * share), RIGHT, (lean * share + nods) * DEGREE), FORWARD, rolled * DEGREE)));
  const hipped = (joint: Joint): Vec3 => swung(joint, hipShare, REST_MID_HIP, hips);
  const belly = hipped('belly');
  return { faced, swung, hipped, belly, upper: (joint: Joint): Vec3 => swung(joint, 1, REST_POSE.belly, belly) };
}

export const shoulderOf = (trunk: Trunk, side: Side): Vec3 => trunkOf(trunk).upper(`shoulder${side}`);

function elbowLettingGo(plan: HandPlan, side: Side, trunk: BodyPose, pole: Vec3, faced: Faced): Vec3 {
  if (!plan.around) return pole;
  const shoulder = trunk[`shoulder${side}`];
  const held = handFor(plan.from, side, shoulder, pole, faced);
  const arm = solveTwoBone(shoulder, held.wrist, LIMB.upperArm, LIMB.forearm, pole);
  const holding = { ...trunk, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end };
  const goes = handAlong(plan, side, shoulder, pole, faced).wrist;
  return elbowAim(holding, side, sub(goes, shoulder), 1 - smoothstep(0, 1, plan.share));
}

export function reachedPose(stance: Stance): Reached {
  const { feet } = stance;
  const { faced, swung, hipped, belly, upper } = trunkOf(stance);
  const neck = upper('neck');
  const held = {} as Record<Side, HandPose>;
  const trunk = { pelvis: hipped('pelvis'), belly, chest: upper('chest'), neck, head: swung('head', stance.headShare, REST_POSE.neck, neck, stance.roll?.head, stance.nod), hipL: hipped('hipL'), hipR: hipped('hipR'), shoulderL: upper('shoulderL'), shoulderR: upper('shoulderR') } as Limbs;
  const limbs = SIDES.flatMap((side): readonly (readonly [Joint, Vec3])[] => {
    const shoulder = upper(`shoulder${side}`);
    const [across, down, back] = stance.elbows ?? REACHING.elbowPole;
    const pole = elbowLettingGo(stance.hands[side], side, trunk as unknown as BodyPose, faced([sideSign(side) * across, down, back]), faced);
    const placed = handAlong(stance.hands[side], side, shoulder, pole, faced);
    const handFrom = (wrist: Vec3): Vec3 => add(wrist, scale(placed.hand, LIMB.hand));
    const arm = inComfort(shoulder, placed.wrist, [LIMB.upperArm, LIMB.forearm], pole, ARM_LIMITS[side], ({ middle, end }) => ({ ...trunk, [`elbow${side}`]: middle, [`wrist${side}`]: end, [`hand${side}`]: handFrom(end) }));
    held[side] = { shape: placed.shape, palm: placed.palm, held: placed.held };
    const hip = hipped(`hip${side}`);
    const { ankle, toes, knee } = feet[side];
    const toesFrom = (heel: Vec3): Vec3 => add(heel, scale(normalize(toes), LIMB.foot));
    const leg = inComfort(hip, ankle, [LIMB.thigh, LIMB.shin], knee, LEG_LIMITS[side], ({ middle, end }) => withinAnkle({ ...trunk, [`knee${side}`]: middle, [`ankle${side}`]: end, [`toe${side}`]: toesFrom(end) }, side));
    const stood = withinAnkle({ ...trunk, [`knee${side}`]: leg.middle, [`ankle${side}`]: leg.end, [`toe${side}`]: toesFrom(leg.end) }, side);
    return [
      [`shoulder${side}`, shoulder], [`elbow${side}`, arm.middle], [`wrist${side}`, arm.end], [`hand${side}`, handFrom(arm.end)],
      [`hip${side}`, hip], [`knee${side}`, leg.middle], [`ankle${side}`, leg.end], [`toe${side}`, stood[`toe${side}`]],
    ];
  });
  const pose = { ...trunk, ...Object.fromEntries(limbs) } as BodyPose;
  return { pose, hands: held };
}
