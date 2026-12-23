/** @central Moves the Wendigo's skeleton. Its own clips lead: `gaits` melt into one another and their cycle advances with the ground covered, so a stride never slides. Inverse kinematics then holds each planted toe where it landed and fits both legs to the slope; a damped spring lets the spine, head and arms trail behind turns, starts and footfalls. While it rises or sinks the body moves through the ground. The result is one rigid turn and place per bone in model space, plus the frame that sets it on the planet. */
import { solveTwoBone } from '../body/two-bone.ts';
import { DUAL_QUATERNION_FLOATS, dualQuaternionFromTurn, rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, turnAbout, turnBetween, turnToBasis, undone } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Capsule } from './creature-shape.ts';
import { riseShare, turnedToward, type Carriage, type Door, type Monster } from './monster.ts';
import { onSurface, type Surface } from './surface.ts';
import { blendedPose, boneNamed, contactAt, placedBones, placedFrom, poseAt, WENDIGO_MOTIONS, type PlacedBones, type RigPose, type Skeleton, type WendigoAsset, type WendigoMotion } from './wendigo-rig.ts';

export const WENDIGO = {
  meltSeconds: 1.1,
  sneakyAhead: 0.09,
  settlesPerSecond: 0.16,
  strayMetres: 0.3,
  stepSeconds: 0.55,
  stepLift: 0.16,
  catchUp: 6,
  sagRate: 6,
  headTurnRate: 1,
  headTurnLimit: 1.2,
  springHertz: 0.9,
  springDamping: 0.32,
  leansWithTurn: 0.22,
  leansWithSpeed: 0.12,
  footfallKick: 0.16,
  mostLean: 0.3,
  buriedMetres: 2.3,
  surfacesBy: 0.55,
  standsFrom: 0.3,
} as const;

const STANDING_AT: Readonly<Record<'sad' | 'sneaky', readonly number[]>> = { sad: [0.12, 0.62], sneaky: [0.25] };
const SPRUNG: readonly (readonly [bone: string, gain: number])[] = [['Spine', 0.25], ['Spine1', 0.3], ['Spine2', 0.35], ['Neck', -0.35], ['Head', -0.5], ['LeftArm', 0.9], ['RightArm', 0.9], ['LeftForeArm', 0.7], ['RightForeArm', 0.7], ['LeftHand', 0.5], ['RightHand', 0.5]];
const LIMBS: readonly (readonly [from: string, to: string, fromRadius: number, toRadius: number])[] = [
  ['Hips', 'Spine2', 0.17, 0.2], ['Spine2', 'Head', 0.16, 0.12], ['Head', 'HeadTop_End', 0.14, 0.1],
  ...(['Left', 'Right'] as const).flatMap((side): readonly (readonly [string, string, number, number])[] => [
    [`${side}UpLeg`, `${side}Leg`, 0.13, 0.08], [`${side}Leg`, `${side}Foot`, 0.08, 0.05], [`${side}Foot`, `${side}Toe_End`, 0.06, 0.04],
    [`${side}Shoulder`, `${side}Arm`, 0.1, 0.09], [`${side}Arm`, `${side}ForeArm`, 0.08, 0.06], [`${side}ForeArm`, `${side}Hand`, 0.06, 0.045], [`${side}Hand`, `${side}HandMiddle4`, 0.05, 0.02],
  ]),
];

type Weights = Readonly<Record<WendigoMotion, number>>;

interface Foot {
  readonly toe: Vec3;
  readonly isDown: boolean;
  readonly offset: Vec3;
  readonly step: { readonly from: Vec3; readonly share: number } | null;
}

export interface Seat {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
}

export interface WendigoBody {
  readonly step: (before: Monster, now: Monster, ground: Surface, through: (door: Door) => Carriage, seconds: number) => readonly Vec3[];
  readonly seat: () => Seat;
  readonly bonesOn: (seat: Seat, out: Float32Array) => Float32Array;
  readonly capsules: () => readonly Capsule[];
  readonly toes: () => readonly [Vec3, Vec3];
  readonly head: () => Vec3;
}

const ZERO: Vec3 = [0, 0, 0];
const BLACK: Vec3 = [0, 0, 0];
const SIDES = ['Left', 'Right'] as const;
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const eased = (share: number): number => share * share * (3 - 2 * share);
const wrapped = (share: number): number => share - Math.round(share);

export function seatOf(at: Vec3, heading: Vec3): Seat {
  const up = normalize(at);
  const ahead = normalize(tangentPart(heading, up));
  return { origin: at, right: cross(up, ahead), up, ahead };
}

export function carriedSeat({ origin, right, up, ahead }: Seat, { point, direction }: Carriage): Seat {
  return { origin: point(origin), right: direction(right), up: direction(up), ahead: direction(ahead) };
}

const toWorld = ({ origin, right, up, ahead }: Seat, p: Vec3): Vec3 => add(origin, add(scale(right, p[0]), add(scale(up, p[1]), scale(ahead, p[2]))));
const toModel = ({ origin, right, up, ahead }: Seat, world: Vec3): Vec3 => {
  const offset = sub(world, origin);
  return [dot(offset, right), dot(offset, up), dot(offset, ahead)];
};

function goalWeights(monster: Monster): Weights {
  const isBuried = monster.errand === 'rise' || monster.errand === 'sink';
  const isSneaky = monster.errand === 'summon' || monster.errand === 'enter' || monster.errand === 'leave' || monster.errand === 'close';
  return { sad: isBuried || isSneaky ? 0 : 1, sneaky: isSneaky ? 1 : 0, rise: isBuried ? 1 : 0 };
}

function melted(weights: Weights, goal: Weights, seconds: number): Weights {
  const most = seconds / WENDIGO.meltSeconds;
  const next = WENDIGO_MOTIONS.map((name) => weights[name] + clamped(goal[name] - weights[name], -most, most));
  const total = next.reduce((sum, weight) => sum + weight, 0) || 1;
  return { sad: next[0]! / total, sneaky: next[1]! / total, rise: next[2]! / total };
}

function legsOf(skeleton: Skeleton): readonly Leg[] {
  return SIDES.map((side) => {
    const [hip, knee, ankle, toe, tip] = ['UpLeg', 'Leg', 'Foot', 'ToeBase', 'Toe_End'].map((part) => boneNamed(skeleton, `${side}${part}`)) as [number, number, number, number, number];
    return { hip, knee, ankle, toe, tip, thigh: length(skeleton.lengths[knee]!), shin: length(skeleton.lengths[ankle]!) };
  });
}

interface Leg {
  readonly hip: number;
  readonly knee: number;
  readonly ankle: number;
  readonly toe: number;
  readonly tip: number;
  readonly thigh: number;
  readonly shin: number;
}

function setLeg(skeleton: Skeleton, bones: PlacedBones, turns: readonly Quaternion[], leg: Leg, ankleGoal: Vec3, tilt: Quaternion): void {
  const { hip, knee, ankle, toe, tip } = leg;
  const [root, oldKnee, oldAnkle] = [bones.places[hip]!, bones.places[knee]!, bones.places[ankle]!];
  const pole = sub(oldKnee, mix(root, oldAnkle, 0.5));
  const { middle, end } = solveTwoBone(root, ankleGoal, leg.thigh, leg.shin, pole);
  bones.turns[hip] = joined(turnBetween(sub(oldKnee, root), sub(middle, root)), bones.turns[hip]!);
  bones.turns[knee] = joined(turnBetween(sub(oldAnkle, oldKnee), sub(end, middle)), bones.turns[knee]!);
  bones.turns[ankle] = joined(tilt, bones.turns[ankle]!);
  bones.places[knee] = middle;
  bones.places[ankle] = end;
  placedFrom(skeleton, bones, turns, toe);
  placedFrom(skeleton, bones, turns, tip);
}

function slopeAt(ground: Surface, seat: Seat, world: Vec3): Quaternion {
  const reach = 0.18;
  const ahead = sub(onSurface(ground, add(world, scale(seat.ahead, reach))), onSurface(ground, add(world, scale(seat.ahead, -reach))));
  const right = sub(onSurface(ground, add(world, scale(seat.right, reach))), onSurface(ground, add(world, scale(seat.right, -reach))));
  const normal = normalize(cross(ahead, right));
  return turnBetween([0, 1, 0], [dot(normal, seat.right), dot(normal, seat.up), dot(normal, seat.ahead)]);
}

export function createWendigoBody(asset: WendigoAsset, start: Monster): WendigoBody {
  const { skeleton, motions } = asset;
  const legs = legsOf(skeleton);
  const sprung = SPRUNG.map(([name, gain]) => [boneNamed(skeleton, name), gain] as const);
  const limbs = LIMBS.map(([from, to, fromRadius, toRadius]) => ({ from: boneNamed(skeleton, from), to: boneNamed(skeleton, to), fromRadius, toRadius }));
  const [neck, head] = [boneNamed(skeleton, 'Neck'), boneNamed(skeleton, 'Head')];
  let weights = goalWeights(start);
  let phase = STANDING_AT.sad[0]!;
  let feet: readonly Foot[] = [];
  let sag = 0;
  let face = start.heading;
  let lean: Vec3 = ZERO;
  let leaning: Vec3 = ZERO;
  let seat = seatOf(start.at, start.heading);
  let bones = placedBones(skeleton, poseAt(motions.rise, 0));

  const poseNow = (monster: Monster): RigPose => {
    const shares: Readonly<Record<WendigoMotion, number>> = { sad: phase, sneaky: phase + WENDIGO.sneakyAhead, rise: eased(clamped((riseShare(monster) - WENDIGO.standsFrom) / (1 - WENDIGO.standsFrom), 0, 1)) };
    const used = WENDIGO_MOTIONS.filter((name) => weights[name] > 1e-4);
    return blendedPose(used.map((name) => poseAt(motions[name], shares[name])), used.map((name) => weights[name]));
  };
  const isDownNow = (side: 0 | 1): boolean => weights.rise + weights.sad * contactAt(motions.sad, phase, side) + weights.sneaky * contactAt(motions.sneaky, phase + WENDIGO.sneakyAhead, side) > 0.5;

  const advancePhase = (monster: Monster, seconds: number): void => {
    const stride = (weights.sad * motions.sad.travelled + weights.sneaky * motions.sneaky.travelled) / Math.max(1e-3, weights.sad + weights.sneaky) || motions.sad.travelled;
    phase += (monster.speed * seconds) / stride;
    if (monster.speed > 0.06) return;
    const wanted = STANDING_AT[weights.sneaky > weights.sad ? 'sneaky' : 'sad'].map((share) => wrapped(share - phase)).reduce((best, away) => (Math.abs(away) < Math.abs(best) ? away : best));
    phase += clamped(wanted, -WENDIGO.settlesPerSecond * seconds, WENDIGO.settlesPerSecond * seconds);
  };

  const spring = (before: Monster, now: Monster, landed: number, seconds: number): void => {
    const turning = dot(cross(before.heading, now.heading), normalize(now.at)) / seconds;
    const pushing = (now.speed - before.speed) / seconds;
    const goal: Vec3 = [-WENDIGO.leansWithSpeed * pushing, 0, WENDIGO.leansWithTurn * turning];
    const stiffness = (2 * Math.PI * WENDIGO.springHertz) ** 2;
    const drag = 4 * Math.PI * WENDIGO.springHertz * WENDIGO.springDamping;
    leaning = add(leaning, add(scale(sub(goal, lean), stiffness * seconds), scale(leaning, -drag * seconds)));
    leaning = [leaning[0] + WENDIGO.footfallKick * landed, 0, leaning[2]];
    const next = add(lean, scale(leaning, seconds));
    lean = [clamped(next[0], -WENDIGO.mostLean, WENDIGO.mostLean), 0, clamped(next[2], -WENDIGO.mostLean, WENDIGO.mostLean)];
  };

  const trailed = (pose: RigPose, yaw: number): RigPose => {
    const placed = placedBones(skeleton, pose);
    const turns = [...pose.turns];
    const added = (bone: number, turn: Quaternion): void => {
      const own = placed.turns[bone]!;
      turns[bone] = joined(turns[bone]!, joined(undone(own), joined(turn, own)));
    };
    sprung.forEach(([bone, gain]) => added(bone, joined(turnAbout([1, 0, 0], lean[0] * gain), turnAbout([0, 0, 1], lean[2] * gain))));
    added(neck, turnAbout([0, 1, 0], yaw * 0.45));
    added(head, turnAbout([0, 1, 0], yaw * 0.55));
    return { hips: pose.hips, turns };
  };

  const steppedFoot = (foot: Foot | undefined, side: 0 | 1, wanted: Vec3, isOtherBusy: boolean, ground: Surface, seconds: number): Foot => {
    const isDown = isDownNow(side);
    if (!foot) return { toe: onSurface(ground, wanted), isDown: true, offset: ZERO, step: null };
    if (foot.step) {
      const share = Math.min(1, foot.step.share + seconds / WENDIGO.stepSeconds);
      const flat = onSurface(ground, mix(foot.step.from, wanted, eased(share)), WENDIGO.stepLift * Math.sin(Math.PI * share));
      return share >= 1 ? { toe: onSurface(ground, wanted), isDown: true, offset: ZERO, step: null } : { ...foot, toe: flat, step: { from: foot.step.from, share } };
    }
    if (!isDown) {
      const offset = scale(foot.isDown ? sub(foot.toe, wanted) : foot.offset, Math.exp(-WENDIGO.catchUp * seconds));
      return { toe: add(wanted, offset), isDown: false, offset, step: null };
    }
    if (!foot.isDown) return { toe: onSurface(ground, foot.toe), isDown: true, offset: ZERO, step: null };
    const strayed = distanceBetween(foot.toe, wanted) > WENDIGO.strayMetres;
    return strayed && !isOtherBusy ? { ...foot, step: { from: foot.toe, share: 0 } } : foot;
  };

  const step: WendigoBody['step'] = (before, now, ground, through, seconds) => {
    const hasCrossed = before.errand === 'enter' && now.errand === 'leave' && before.door !== null;
    let was = before;
    if (hasCrossed && before.door) {
      const { point, direction } = through(before.door);
      feet = feet.map((foot) => ({ ...foot, toe: point(foot.toe), offset: direction(foot.offset), step: foot.step && { ...foot.step, from: point(foot.step.from) } }));
      face = direction(face);
      was = { ...before, heading: direction(before.heading) };
    } else if (distanceBetween(before.at, now.at) > 1) {
      feet = [];
      face = now.heading;
      weights = goalWeights(now);
      was = now;
    }
    seat = seatOf(now.at, now.heading);
    weights = melted(weights, goalWeights(now), seconds);
    advancePhase(now, seconds);
    const { up } = seat;
    const looksAt = now.gaze ? turnedToward(now.heading, sub(now.gaze, now.at), up, WENDIGO.headTurnLimit) : now.heading;
    face = turnedToward(face, looksAt, up, WENDIGO.headTurnRate * seconds);
    const yaw = Math.atan2(dot(cross(seat.ahead, face), up), dot(seat.ahead, face));
    const pose = trailed(poseNow(now), yaw);
    const surfaced = eased(clamped(riseShare(now) / WENDIGO.surfacesBy, 0, 1));
    const buried = (1 - surfaced) * WENDIGO.buriedMetres;
    const placed = placedBones(skeleton, { ...pose, hips: [pose.hips[0], pose.hips[1] - buried, pose.hips[2]] });
    if (buried > 0.01) {
      bones = placed;
      feet = [];
      spring(was, now, 0, seconds);
      return [];
    }
    const clipToes = legs.map((leg) => placed.places[leg.toe]!);
    const wasDown = feet.map((foot) => foot.isDown && !foot.step);
    const next: Foot[] = [];
    ([0, 1] as const).forEach((side) => {
      const flat = onSurface(ground, toWorld(seat, [clipToes[side]![0], 0, clipToes[side]![2]]));
      const other = next[0] ?? feet[1];
      const isOtherBusy = other !== undefined && (other.step !== null || !other.isDown);
      next.push(steppedFoot(feet[side], side, flat, isOtherBusy, ground, seconds));
    });
    feet = next;
    const landed = feet.flatMap((foot, side) => (foot.isDown && !foot.step && wasDown[side] === false ? [foot.toe] : []));
    const goals = legs.map((leg, side) => {
      const clipAnkle = placed.places[leg.ankle]!;
      return add(toModel(seat, feet[side]!.toe), sub(clipAnkle, [clipToes[side]![0], 0, clipToes[side]![2]]));
    });
    const lowest = Math.min(0, ...feet.map((foot) => toModel(seat, foot.toe)[1]));
    sag += (lowest - sag) * (1 - Math.exp(-WENDIGO.sagRate * seconds));
    bones = placedBones(skeleton, { ...pose, hips: [pose.hips[0], pose.hips[1] + sag, pose.hips[2]] });
    legs.forEach((leg, side) => setLeg(skeleton, bones, pose.turns, leg, goals[side]!, slopeAt(ground, seat, feet[side]!.toe)));
    spring(was, now, landed.length, seconds);
    return landed;
  };

  return {
    step,
    seat: () => seat,
    bonesOn: (on, out) => {
      const turn = turnToBasis(on.right, on.up, on.ahead);
      skeleton.names.forEach((_, bone) => {
        const own = joined(turn, joined(bones.turns[bone]!, undone(skeleton.bindTurns[bone]!)));
        const place = sub(toWorld(on, bones.places[bone]!), rotateByQuaternion(own, skeleton.bindPlaces[bone]!));
        const { real, dual } = dualQuaternionFromTurn(own, place);
        out.set(real, bone * DUAL_QUATERNION_FLOATS);
        out.set(dual, bone * DUAL_QUATERNION_FLOATS + 4);
      });
      return out;
    },
    capsules: () => limbs.map(({ from, to, fromRadius, toRadius }) => ({ from: toWorld(seat, bones.places[from]!), to: toWorld(seat, bones.places[to]!), fromRadius, toRadius, fromColor: BLACK, toColor: BLACK })),
    toes: () => [toWorld(seat, bones.places[legs[0]!.toe]!), toWorld(seat, bones.places[legs[1]!.toe]!)],
    head: () => toWorld(seat, bones.places[head]!),
  };
}
