/** @central A body without a will, as fifteen rigid bodies of the one world hung together at its joints. It is made from any pose, with the speed every joint had, whenever a body goes limp, and is taken away when it gets up; nothing stays behind. The joints bend as far as JOINT_LIMITS lets a living body bend, and rub a little, since even slack muscles do. The bones meet boats, boards and stones and never each other. LIMP_BODY says what each part weighs, how hard its joint rubs, and how many degrees a slack limb swings ahead at most, which is less than one that is lifted. Whoever needs the pose reads it from the turns of the bones, so no bone ever stretches. `tighten` gives it back a share of its muscles: every joint is drawn toward a wanted pose, as stiffly and as strongly as that share says, from 0, a wreck, to 1, a body that does what it wants; `pulls` is the most each joint can do, in newton metres. A `Manner` says whom the bones meet, what slows them and which of them feel no land. */
import { CONTACT_RADIUS, JOINTS, SIDES, type BodyPose, type Joint } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { hingeOf, JOINT_LIMITS, swingRange, type HingeLimit, type SwingLimit } from '../body/joint-limits.ts';
import { type Quaternion, rotateByQuaternion } from '../math/dual-quaternion.ts';
import { joined, NO_TURN, turnBetween, turnToBasis, undone } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { floatOn } from './buoyancy.ts';
import { flowingWorld } from './floating.ts';
import type { Blow } from './heavy-things.ts';
import type { Impact, RagdollState } from './ragdoll.ts';
import { type BodyId, capsule, type Drag, type JointId, type JointPlan, type Lean, NO_LAND, type RigidStep } from './rigid/index.ts';
import { landOf, MATTERS, type RigidBodies, type RigidLayer } from './rigid-bodies.ts';
import { createShiftingLand } from './rigid-land.ts';
import { gravityOf, type Ground } from './walker.ts';

interface Bone {
  readonly pivot: Joint;
  readonly holds: readonly Joint[];
  readonly shape: readonly (readonly [Joint, Joint])[];
  readonly kilograms: number;
  readonly rubs: number;
  readonly twists: number;
  readonly pulls: number;
}

const bone = (pivot: Joint, end: Joint, kilograms: number, rubs: number, twists: number, pulls: number): Bone => ({ pivot, holds: [end], shape: [[pivot, end]], kilograms, rubs, twists, pulls });

const BONES_OF_A_BODY: readonly Bone[] = [
  { pivot: 'pelvis', holds: ['belly', 'hipL', 'hipR'], shape: [['hipL', 'hipR'], ['pelvis', 'belly']], kilograms: 12, rubs: 0, twists: 0, pulls: 0 },
  { pivot: 'belly', holds: ['chest', 'neck', 'shoulderL', 'shoulderR'], shape: [['belly', 'chest'], ['shoulderL', 'shoulderR'], ['chest', 'neck']], kilograms: 24, rubs: 14, twists: 0.5, pulls: 220 },
  bone('neck', 'head', 5, 2.5, 0.9, 40),
  ...SIDES.flatMap((side) => [
    bone(`hip${side}`, `knee${side}`, 8, 9, 0.5, 200),
    bone(`knee${side}`, `ankle${side}`, 3.5, 4, 0, 150),
    bone(`ankle${side}`, `toe${side}`, 1.2, 1.5, 0, 90),
    bone(`shoulder${side}`, `elbow${side}`, 2.2, 3, 0.9, 90),
    bone(`elbow${side}`, `wrist${side}`, 1.4, 1.5, 0, 70),
    bone(`wrist${side}`, `hand${side}`, 0.5, 0.4, 1, 12),
  ]),
];

export const LIMP_BODY = {
  bones: BONES_OF_A_BODY,
  drag: { through: 0.12, turning: 1.2, touching: 1.6 },
  fastestSpin: 12,
  flailsAtMost: 9,
  floats: 1.6,
  spreads: 0.4,
  heardFrom: 0.6,
  startsFreer: 0.05,
  bendsAhead: 100,
  muscle: { hertz: 5, damping: 0.8 },
} as const;

export interface Manner {
  readonly layer: RigidLayer;
  readonly drag: Drag;
  readonly bendsAhead: number;
  readonly feelsNoLand: readonly Joint[];
}

const AS_A_WRECK: Manner = { layer: 'limb', drag: LIMP_BODY.drag, bendsAhead: LIMP_BODY.bendsAhead, feelsNoLand: [] };
const KILOGRAMS = LIMP_BODY.bones.reduce((sum, { kilograms }) => sum + kilograms, 0);
const DEGREE = Math.PI / 180;
const FAR_AROUND = 90;
const boneOf = Object.fromEntries(LIMP_BODY.bones.flatMap((each) => each.holds.map((joint) => [joint, each]))) as Readonly<Record<Joint, Bone>>;
const ROOT = LIMP_BODY.bones[0]!;
const ALONG: Vec3 = [1, 0, 0];

const eachJoint = (make: (joint: Joint) => Vec3): BodyPose => Object.fromEntries(JOINTS.map((joint) => [joint, make(joint)])) as BodyPose;
const angleBetween = (one: Vec3, other: Vec3): number => Math.atan2(length(cross(one, other)), dot(one, other));
const freeEnough = (most: number, from: Vec3, along: Vec3): number => Math.max(most, angleBetween(from, along) + LIMP_BODY.startsFreer);

type JointShape = Omit<JointPlan, 'one' | 'other' | 'at'>;

function swingJoint({ rubs, twists }: Bone, limit: SwingLimit, pose: BodyPose, bendsAhead: number): JointShape {
  const { rest, front, side } = swingRange(pose, limit);
  const along = normalize(sub(pose[limit.child], pose[limit.pivot]));
  const forward = Math.min(limit.forward, bendsAhead);
  const [lean, wide] = [((forward - limit.backward) / 2) * DEGREE, ((forward + limit.backward) / 2) * DEGREE];
  const middle = add(scale(rest, Math.cos(lean)), scale(front, Math.sin(lean)));
  const outward = limit.side === 'L' ? scale(side, -1) : side;
  const sideways = ([[outward, limit.inward], [scale(outward, -1), limit.outward]] as const).filter(([, most]) => most < FAR_AROUND);
  const leans = sideways.map(([from, most]): Lean => ({ from, along, swing: freeEnough((FAR_AROUND + most) * DEGREE, from, along) }));
  return { axis: middle, otherAxis: along, swing: freeEnough(wide, middle, along), twist: [-twists, twists], leans, rubs };
}

function bentJoint({ rubs }: Bone, limit: HingeLimit, pose: BodyPose): JointShape {
  const hinge = hingeOf(pose, limit);
  const upper = normalize(sub(pose[limit.pivot], pose[limit.parent]));
  if (!hinge) return { axis: upper, otherAxis: normalize(sub(pose[limit.child], pose[limit.pivot])), swing: limit.max * DEGREE, twist: [-1, 1], rubs };
  const ends = [limit.min, limit.max].map((degrees) => limit.sign * (degrees - hinge.bend) * DEGREE);
  const { startsFreer } = LIMP_BODY;
  return { axis: hinge.axis, swing: startsFreer, twist: [Math.min(-startsFreer, ...ends), Math.max(startsFreer, ...ends)], rubs };
}

function jointAt(each: Bone, pose: BodyPose, bendsAhead: number): JointShape {
  const limit = JOINT_LIMITS.find(({ pivot }) => pivot === each.pivot)!;
  if (limit.kind === 'swing') return swingJoint(each, limit, pose, bendsAhead);
  if (limit.kind === 'hinge') return bentJoint(each, limit, pose);
  const [upper, along] = [normalize(sub(pose[limit.pivot], pose[limit.parent])), normalize(sub(pose[limit.child], pose[limit.pivot]))];
  return { axis: upper, otherAxis: along, swing: freeEnough(limit.halfAngle * DEGREE, upper, along), twist: [-each.twists, each.twists], rubs: each.rubs };
}

function spinOf({ pivot, holds: [end, other] }: Bone, pose: BodyPose, velocity: BodyPose): Vec3 {
  const [along, moves] = [sub(pose[end!], pose[pivot]), sub(velocity[end!], velocity[pivot])];
  const swings = scale(cross(along, moves), 1 / dot(along, along));
  if (!other) return swings;
  const axis = normalize(along);
  const arm = tangentPart(sub(pose[other], pose[pivot]), axis);
  const twists = dot(cross(arm, sub(velocity[other], velocity[pivot])), axis) / Math.max(1e-6, dot(arm, arm));
  return add(swings, scale(axis, twists));
}

const FRAMED = { pelvis: 'pelvis', belly: 'chest' } as const;
const isFramed = (pivot: Joint): pivot is keyof typeof FRAMED => pivot in FRAMED;

function turnOfFrame(pose: BodyPose, pivot: keyof typeof FRAMED): Quaternion {
  const { right, up, forward } = frameOf(pose, FRAMED[pivot]);
  return turnToBasis(right, up, forward);
}

function turnsToward(wanted: BodyPose, from: BodyPose): ReadonlyMap<Joint, Quaternion> {
  const turns = new Map<Joint, Quaternion>();
  LIMP_BODY.bones.forEach(({ pivot, holds: [end] }) => {
    if (isFramed(pivot)) return turns.set(pivot, joined(turnOfFrame(wanted, pivot), undone(turnOfFrame(from, pivot))));
    const held = turns.get(boneOf[pivot].pivot)!;
    return turns.set(pivot, joined(turnBetween(rotateByQuaternion(held, sub(from[end!], from[pivot])), sub(wanted[end!], wanted[pivot])), held));
  });
  return turns;
}

const atMost = (vector: Vec3, most: number): Vec3 => scale(vector, Math.min(1, most / Math.max(1e-9, length(vector))));

interface Limb {
  readonly bone: Bone;
  readonly body: BodyId;
  readonly local: ReadonlyMap<Joint, Vec3>;
}

interface Muscle {
  readonly bone: Bone;
  readonly joint: JointId;
  readonly rests: readonly [one: Quaternion, other: Quaternion];
}

export interface LimpBody {
  readonly begin: (pose: BodyPose, velocity: BodyPose, manner?: Manner) => void;
  readonly tighten: (wanted: BodyPose, share: number) => void;
  readonly boneTo: (joint: Joint) => BodyId;
  readonly strike: (blow: Blow) => void;
  readonly feel: (ground: Ground) => void;
  readonly follow: (step: RigidStep) => void;
  readonly now: () => RagdollState;
  readonly impacts: () => readonly Impact[];
  readonly beneath: () => readonly BodyId[];
  readonly end: () => void;
}

export function createLimpBody(rigid: RigidBodies): LimpBody {
  const { land, follow: follows } = createShiftingLand();
  let limbs: readonly Limb[] = [];
  let muscles: readonly Muscle[] = [];
  let begun: BodyPose | null = null;
  let heard: readonly Impact[] = [];

  const end = (): void => {
    limbs.forEach(({ body }) => rigid.remove(body));
    [limbs, muscles, heard, begun] = [[], [], [], null];
  };

  const now = (): RagdollState => {
    const motions = new Map(limbs.map(({ bone: { pivot }, body }) => [pivot, rigid.motion(body)]));
    const local = new Map(limbs.map((limb) => [limb.bone.pivot, limb.local]));
    const pose = {} as Record<Joint, Vec3>;
    pose[ROOT.pivot] = motions.get(ROOT.pivot)!.at;
    LIMP_BODY.bones.forEach(({ pivot, holds }) => holds.forEach((joint) => (pose[joint] = add(pose[pivot], rotateByQuaternion(motions.get(pivot)!.turn, local.get(pivot)!.get(joint)!)))));
    const velocity = eachJoint((joint) => {
      const { velocity: moves, spin, at } = motions.get(joint === ROOT.pivot ? joint : boneOf[joint].pivot)!;
      return add(moves, cross(spin, sub(pose[joint], at)));
    });
    const touching = new Set(limbs.filter(({ body }) => rigid.isTouching(body)).flatMap(({ bone: { holds } }) => holds));
    return { pose, velocity, touching };
  };

  return {
    begin: (pose, velocity, { layer, drag, bendsAhead, feelsNoLand } = AS_A_WRECK) => {
      end();
      begun = pose;
      const drift = scale(LIMP_BODY.bones.reduce<Vec3>((sum, { pivot, kilograms }) => add(sum, scale(velocity[pivot], kilograms)), [0, 0, 0]), 1 / KILOGRAMS);
      limbs = LIMP_BODY.bones.map((each) => {
        const { pivot, holds, shape, kilograms } = each;
        const local = new Map([pivot, ...holds].map((joint) => [joint, sub(pose[joint], pose[pivot])]));
        const parts = shape.map(([from, to]) => capsule(local.get(from)!, local.get(to)!, (CONTACT_RADIUS[from] + CONTACT_RADIUS[to]) / 2));
        const body = rigid.add({
          motion: 'dynamic', layer, matter: MATTERS.flesh, parts, kilograms, drag, land: feelsNoLand.includes(pivot) ? NO_LAND : land,
          at: pose[pivot], turn: NO_TURN,
          velocity: add(drift, atMost(sub(velocity[pivot], drift), LIMP_BODY.flailsAtMost)),
          spin: atMost(spinOf(each, pose, velocity), LIMP_BODY.fastestSpin),
        });
        return { bone: each, body, local };
      });
      const bodyOf = new Map(limbs.map(({ bone: { pivot }, body }) => [pivot, body]));
      muscles = limbs.filter(({ bone: { pivot } }) => pivot !== ROOT.pivot).map(({ bone: each, body }): Muscle => {
        const held = boneOf[each.pivot].pivot;
        const shape = jointAt(each, pose, bendsAhead);
        const joint = rigid.join({ ...shape, one: bodyOf.get(held)!, other: body, at: pose[each.pivot] });
        return { bone: each, joint, rests: [turnBetween(ALONG, shape.axis), turnBetween(ALONG, shape.otherAxis ?? shape.axis)] };
      });
    },
    tighten: (wanted, share) => {
      if (!begun) return;
      const turns = turnsToward(wanted, begun);
      const { hertz, damping } = LIMP_BODY.muscle;
      muscles.forEach(({ bone: { pivot, pulls }, joint, rests: [one, other] }) => {
        const toward = joined(undone(joined(turns.get(boneOf[pivot].pivot)!, one)), joined(turns.get(pivot)!, other));
        rigid.drive(joint, share > 0 ? { toward, hertz: hertz * share, damping, strongest: pulls * share } : undefined);
      });
    },
    boneTo: (joint) => limbs.find(({ bone }) => bone === boneOf[joint])!.body,
    strike: ({ at, way, speed, gives }) => {
      const { pose } = now();
      const nearness = limbs.map(({ bone: { pivot, holds } }) => Math.exp(-((Math.min(...[pivot, ...holds].map((joint) => distanceBetween(pose[joint], at))) / LIMP_BODY.spreads) ** 2)));
      const struck = limbs.reduce((sum, { bone: { kilograms } }, index) => sum + kilograms * nearness[index]!, 0);
      limbs.forEach(({ body, bone: { kilograms } }, index) => rigid.strike(body, scale(way, kilograms * Math.min(speed, ((gives * KILOGRAMS) / Math.max(1e-6, struck)) * nearness[index]!))));
    },
    feel: (ground) => {
      follows(landOf(ground));
      const water = flowingWorld(() => ground);
      limbs.forEach(({ body, bone: { kilograms, holds }, local }) => floatOn(rigid, body, { kilograms, feels: [scale(local.get(holds[0]!)!, 0.5)], lifts: LIMP_BODY.floats }, water, gravityOf(ground, rigid.motion(body).at)));
    },
    follow: ({ impacts }) => {
      if (limbs.length === 0) return;
      const { pose } = now();
      heard = limbs.flatMap(({ body, bone: { holds } }) => {
        const hardest = Math.max(0, ...impacts.filter(({ one, other }) => one === body || other === body).map(({ speed }) => speed));
        return hardest > LIMP_BODY.heardFrom ? [{ joint: holds[0]!, position: pose[holds[0]!], speed: hardest }] : [];
      });
    },
    now,
    impacts: () => heard,
    beneath: () => {
      const own = new Set(limbs.map(({ body }) => body));
      return [...new Set(limbs.flatMap(({ body }) => rigid.touching(body)))].filter((id) => !own.has(id));
    },
    end,
  };
}
