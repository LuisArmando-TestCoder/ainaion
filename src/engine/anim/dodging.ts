/** @central How a person gets out of the way of something that flies at them, without taking a step. A posture is five turns of the body away from standing: how far the hips sink, how far the trunk bows, bends sideways and twists, and how far the hips shift over the feet. The spine bows and bends out of one reach: the more of the one, the less is left for the other. `dodgedPose` lays a posture over any pose while the feet stay where they are, the heels coming up in a deep crouch, where an ankle bends no further. `chosenPosture` tries the moves a person knows, listed in KNOWN_MOVES, against every path that comes near, and refines the best until each path clears the flesh by DODGE.margin; a move costs more the farther it goes, the farther it is from the posture he is in, and the worse he would stand on his feet, so the smallest human move wins. A body needs time to move: `Leeway` says where it is and which share of the way to a new posture it still covers before the path arrives, and a posture is judged by how far he gets, so he never changes his mind through the path at the last moment. */
import { LIMB, SIDES, sideSign, type BodyPose, type Joint } from '../body/anatomy.ts';
import type { Frame } from '../body/frames.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { metresBetweenLines } from '../math/capsule.ts';
import { add, cross, dot, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';

export interface Posture {
  readonly sink: number;
  readonly bow: number;
  readonly bend: number;
  readonly twist: number;
  readonly shift: number;
}

export interface FlightPath {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly reach: number;
}

export const AT_EASE: Posture = { sink: 0, bow: 0, bend: 0, twist: 0, shift: 0 };

export const POSTURE_KNOBS = ['sink', 'bow', 'bend', 'twist', 'shift'] as const;

export const POSTURE_RANGE: Readonly<Record<keyof Posture, readonly [least: number, most: number]>> = {
  sink: [0, 0.4],
  bow: [-0.38, 0.85],
  bend: [-0.5, 0.5],
  twist: [-0.7, 0.7],
  shift: [-0.2, 0.2],
};

export const DODGE = {
  margin: 0.16,
  hipsTurn: 0.1,
  hipsGoBack: 0.16,
  hipsGoAgainst: 0.07,
  headKeepsLevel: 0.5,
  armsFollow: 0.4,
  armBraces: 0.7,
  elbowsFold: 1.1,
  straightestLeg: 0.985,
  kneesForward: 0.06,
  heelsRise: { perSink: 2.1, from: 0.085, perBow: 0.35, most: 0.65 },
  costs: { effort: 1, change: 0.7, danger: 900, unsteady: 40 },
  standsWithin: 0.13,
  refines: [0.3, 0.12],
  carriesOn: 2,
} as const;

export const KNOWN_MOVES: Readonly<Record<string, Partial<Posture>>> = {
  stand: {},
  duck: { sink: 0.2, bow: 0.55 },
  crouch: { sink: 0.38, bow: 0.8 },
  leanBack: { sink: 0.12, bow: -0.36 },
  swayLeft: { bend: -0.42, shift: -0.08, sink: 0.05 },
  swayRight: { bend: 0.42, shift: 0.08, sink: 0.05 },
  slipLeft: { bend: -0.38, shift: -0.18, sink: 0.12, twist: 0.45 },
  slipRight: { bend: 0.38, shift: 0.18, sink: 0.12, twist: -0.45 },
  duckLeft: { sink: 0.24, bow: 0.5, bend: -0.4, shift: -0.15 },
  duckRight: { sink: 0.24, bow: 0.5, bend: 0.4, shift: 0.15 },
  bladeLeft: { twist: -0.65, shift: -0.12 },
  bladeRight: { twist: 0.65, shift: 0.12 },
};

const LOWER_TRUNK: readonly Joint[] = ['pelvis', 'belly'];
const UPPER_TRUNK: readonly Joint[] = ['chest', 'neck', 'shoulderL', 'shoulderR'];

const FLESH: readonly (readonly [from: Joint, to: Joint, radius: number])[] = [
  ['neck', 'head', 0.1],
  ['belly', 'chest', 0.13],
  ['chest', 'neck', 0.11],
  ['pelvis', 'belly', 0.13],
  ['shoulderL', 'shoulderR', 0.08],
  ['hipL', 'hipR', 0.11],
  ...SIDES.flatMap((side): (readonly [Joint, Joint, number])[] => [
    [`shoulder${side}`, `elbow${side}`, 0.05],
    [`elbow${side}`, `wrist${side}`, 0.04],
    [`wrist${side}`, `hand${side}`, 0.04],
    [`hip${side}`, `knee${side}`, 0.08],
    [`knee${side}`, `ankle${side}`, 0.055],
  ]),
];

export const isAtEase = (posture: Posture): boolean => POSTURE_KNOBS.every((knob) => Math.abs(posture[knob]) < 1e-4);

const spanOf = (knob: keyof Posture): number => POSTURE_RANGE[knob][1];

export function withinRange(posture: Posture): Posture {
  const held = Object.fromEntries(POSTURE_KNOBS.map((knob) => [knob, Math.max(POSTURE_RANGE[knob][0], Math.min(POSTURE_RANGE[knob][1], posture[knob]))])) as unknown as Posture;
  const spineBent = Math.hypot(held.bow / POSTURE_RANGE.bow[held.bow < 0 ? 0 : 1], held.bend / spanOf('bend'));
  return spineBent <= 1 ? held : { ...held, bow: held.bow / spineBent, bend: held.bend / spineBent };
}

export function dodgedPose(pose: BodyPose, frame: Frame, posture: Posture): BodyPose {
  if (isAtEase(posture)) return pose;
  const { right, up, forward } = frame;
  const { sink, bow, bend, twist, shift } = posture;
  const turned = (v: Vec3, share: number, twisted = share): Vec3 => rotateAround(rotateAround(rotateAround(v, up, twist * twisted), right, bow * share), forward, -bend * share);
  const { perSink, from, perBow, most } = DODGE.heelsRise;
  const rises = Math.max(0, Math.min(most, perSink * (sink - from) - perBow * bow)) * Math.min(1, sink / from);
  const ankleOf = (side: 'L' | 'R'): Vec3 => add(pose[`toe${side}`], rotateAround(sub(pose[`ankle${side}`], pose[`toe${side}`]), right, rises));
  const middle = mix(pose.hipL, pose.hipR, 0.5);
  const aside = shift - Math.sin(bend) * DODGE.hipsGoAgainst;
  const carried = add(middle, add(scale(right, aside), add(scale(forward, -Math.sin(bow) * DODGE.hipsGoBack), scale(up, -sink))));
  const legLength = LIMB.thigh + LIMB.shin;
  const hipAt = (side: 'L' | 'R', centre: Vec3): Vec3 => add(centre, turned(sub(pose[`hip${side}`], middle), 0, DODGE.hipsTurn));
  const settles = Math.max(0, ...SIDES.map((side) => {
    const leg = sub(hipAt(side, carried), ankleOf(side));
    const tall = dot(leg, up);
    const wide = dot(leg, leg) - tall * tall;
    const own = sub(pose[`hip${side}`], pose[`ankle${side}`]);
    const longest = Math.max(DODGE.straightestLeg * legLength, Math.min(legLength, Math.sqrt(dot(own, own))));
    return tall - Math.sqrt(Math.max(0, longest * longest - wide));
  }));
  const hips = add(carried, scale(up, -settles));
  const next: Record<Joint, Vec3> = { ...pose };
  LOWER_TRUNK.forEach((joint) => (next[joint] = add(hips, turned(sub(pose[joint], middle), DODGE.hipsTurn))));
  UPPER_TRUNK.forEach((joint) => (next[joint] = add(next.belly, turned(sub(pose[joint], pose.belly), 1))));
  next.head = add(next.neck, turned(sub(pose.head, pose.neck), 1 - DODGE.headKeepsLevel));
  const folds = DODGE.elbowsFold * Math.min(1, (sink / spanOf('sink')) * 0.7 + Math.abs(bow) * 0.5);
  SIDES.forEach((side) => {
    const [shoulder, elbow, wrist, hand] = [`shoulder${side}`, `elbow${side}`, `wrist${side}`, `hand${side}`] as const;
    const braces = Math.max(0, bend * sideSign(side)) * DODGE.armBraces * sideSign(side);
    const swung = (v: Vec3): Vec3 => rotateAround(turned(v, DODGE.armsFollow, 1), forward, braces);
    const bentRight = turned(right, DODGE.armsFollow, 1);
    const folded = (v: Vec3): Vec3 => rotateAround(swung(v), bentRight, -folds);
    next[elbow] = add(next[shoulder], swung(sub(pose[elbow], pose[shoulder])));
    next[wrist] = add(next[elbow], folded(sub(pose[wrist], pose[elbow])));
    next[hand] = add(next[wrist], folded(sub(pose[hand], pose[wrist])));
    const hip = hipAt(side, hips);
    const [ankle, knee] = [ankleOf(side), pose[`knee${side}`]];
    const kneeward = add(sub(knee, mix(pose[`hip${side}`], pose[`ankle${side}`], 0.5)), scale(forward, DODGE.kneesForward));
    next[`hip${side}`] = hip;
    next[`ankle${side}`] = ankle;
    next[`knee${side}`] = solveTwoBone(hip, ankle, LIMB.thigh, LIMB.shin, kneeward).middle;
  });
  return next;
}

export function clearanceOf(pose: BodyPose, { from, to, reach }: FlightPath): number {
  let least = Infinity;
  for (const [a, b, radius] of FLESH) least = Math.min(least, metresBetweenLines([pose[a], pose[b]], [from, to]) - radius);
  return least - reach;
}

function effortOf(posture: Posture, from: Posture): number {
  return POSTURE_KNOBS.reduce((sum, knob) => sum + ((posture[knob] - from[knob]) / spanOf(knob)) ** 2, 0);
}

function unsteadinessOf(pose: BodyPose, { right }: Frame): number {
  const weight = add(scale(pose.head, 0.12), add(scale(pose.chest, 0.48), scale(pose.pelvis, 0.4)));
  const [left, other] = [dot(pose.ankleL, right), dot(pose.ankleR, right)];
  const over = dot(weight, right);
  return Math.max(0, Math.min(left, other) - over - DODGE.standsWithin, over - Math.max(left, other) - DODGE.standsWithin);
}

export interface Leeway {
  readonly from: Posture;
  readonly aim: Posture;
  readonly reached: number;
}

const FREE: Leeway = { from: AT_EASE, aim: AT_EASE, reached: 1 };

const partWay = (from: Posture, to: Posture, share: number): Posture => Object.fromEntries(POSTURE_KNOBS.map((knob) => [knob, from[knob] + (to[knob] - from[knob]) * share])) as unknown as Posture;

export function chosenPosture(pose: BodyPose, frame: Frame, paths: readonly FlightPath[], { from, aim, reached }: Leeway = FREE): Posture {
  if (paths.length === 0) return AT_EASE;
  const { costs, margin, refines, carriesOn } = DODGE;
  const costOf = (posture: Posture): number => {
    const dodged = dodgedPose(pose, frame, partWay(from, posture, reached));
    const danger = paths.reduce((sum, path) => sum + Math.max(0, margin - clearanceOf(dodged, path)) ** 2, 0);
    return costs.danger * danger + costs.effort * effortOf(posture, AT_EASE) + costs.change * effortOf(posture, aim) + costs.unsteady * unsteadinessOf(dodged, frame);
  };
  const tried = [aim, ...Object.values(KNOWN_MOVES).map((move) => ({ ...AT_EASE, ...move }))].map((posture) => ({ posture, cost: costOf(posture) }));
  const best = tried.sort((a, b) => a.cost - b.cost).slice(0, carriesOn).map((start) => {
    let held = start;
    for (const stride of refines) {
      for (const knob of POSTURE_KNOBS) {
        for (const way of [-1, 1]) {
          const posture = withinRange({ ...held.posture, [knob]: held.posture[knob] + way * stride * spanOf(knob) });
          const cost = costOf(posture);
          if (cost < held.cost) held = { posture, cost };
        }
      }
    }
    return held;
  });
  return best.reduce((least, next) => (next.cost < least.cost ? next : least)).posture;
}

export function standingFrame(position: Vec3, heading: Vec3): Frame {
  const up = normalize(position);
  const forward = normalize(tangentPart(heading, up));
  return { up, forward, right: cross(up, forward) };
}
