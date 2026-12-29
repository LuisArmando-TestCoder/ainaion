/** @central Moves the Wendigo's skeleton. Its own clips lead: `gaits` melt into one another and their cycle advances with the ground covered, so a stride never slides. Inverse kinematics then holds each planted foot where it landed, toe and heel, and fits both legs to the slope. The body never spins on its feet: when it wants to face elsewhere its head looks there first and its chest follows, one foot after the other steps around in the rhythm of the walk, its weight goes over the foot that stands, and the hips are pulled round by the feet, as heavy as they are; a damped spring lets the spine, head and arms trail behind turns, starts and footfalls. While it rises or sinks the body moves through the ground. The result is one rigid turn and place per bone in model space, plus the frame that sets it on the planet. */
import type { Restore } from '../math/restore.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { DUAL_QUATERNION_FLOATS, dualQuaternionFromTurn, rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { joined, turnAbout, turnBetween, turnToBasis, undone } from '../math/quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Capsule } from './creature-shape.ts';
import { riseShare, turnedToward, type Carriage, type Door, type Monster } from './monster.ts';
import { onSurface, type Surface } from './surface.ts';
import { blendedPose, boneNamed, contactAt, placedBones, placedFrom, poseAt, WENDIGO_MOTIONS, type PlacedBones, type RigPose, type Skeleton, type WendigoAsset, type WendigoMotion } from './wendigo-rig.ts';

export const WENDIGO = {
  meltSeconds: 1.1,
  sneakyAhead: 0.09,
  settlesPerSecond: 0.16,
  strayMetres: 0.3,
  stepSeconds: 0.72,
  stepLift: 0.13,
  catchUp: 6,
  sagRate: 6,
  crouchRate: 16,
  deepestCrouch: 0.24,
  straightestLeg: 0.995,
  headTurnRate: 1.3,
  chestTwist: 0.5,
  stepYaw: 0.42,
  settleYaw: 0.16,
  hipsHertz: 0.62,
  hipsDamping: 0.85,
  walksAt: 0.28,
  stillBelow: 0.06,
  weightShift: 0.45,
  weightRate: 5,
  kneeTwist: 0.5,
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
  readonly ahead: Vec3;
  readonly isDown: boolean;
  readonly offset: Vec3;
  readonly step: { readonly from: Vec3; readonly ahead: Vec3; readonly share: number } | null;
}

export interface Seat {
  readonly origin: Vec3;
  readonly right: Vec3;
  readonly up: Vec3;
  readonly ahead: Vec3;
}

export interface Sole {
  readonly toe: Vec3;
  readonly ankle: Vec3;
  readonly isPlanted: boolean;
}

export interface WendigoBody {
  readonly step: (before: Monster, now: Monster, ground: Surface, through: (door: Door) => Carriage, seconds: number) => readonly Vec3[];
  readonly seat: () => Seat;
  readonly bonesOn: (seat: Seat, out: Float32Array) => Float32Array;
  readonly capsules: () => readonly Capsule[];
  readonly toes: () => readonly [Vec3, Vec3];
  readonly soles: () => readonly Sole[];
  readonly head: () => Vec3;
  readonly keep: () => Restore;
}

const ZERO: Vec3 = [0, 0, 0];
const BLACK: Vec3 = [0, 0, 0];
const UP: Vec3 = [0, 1, 0];
const SIDES = ['Left', 'Right'] as const;
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const eased = (share: number): number => share * share * (3 - 2 * share);
const yawFrom = (from: Vec3, to: Vec3, up: Vec3): number => Math.atan2(dot(cross(from, to), up), dot(from, to));
const wrapped = (share: number): number => share - Math.round(share);

export const buriedMetres = (monster: Monster): number => (1 - eased(clamped(riseShare(monster) / WENDIGO.surfacesBy, 0, 1))) * WENDIGO.buriedMetres;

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
  const isBuried = monster.errand === 'rise' || monster.errand === 'sink' || monster.errand === 'turn';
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

interface Stance {
  readonly toe: Vec3;
  readonly ahead: Vec3;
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

function setLeg(skeleton: Skeleton, bones: PlacedBones, turns: readonly Quaternion[], leg: Leg, ankleGoal: Vec3, tilt: Quaternion, yaw: number): void {
  const { hip, knee, ankle, toe, tip } = leg;
  const [root, oldKnee, oldAnkle] = [bones.places[hip]!, bones.places[knee]!, bones.places[ankle]!];
  const pole = rotateAround(sub(oldKnee, mix(root, oldAnkle, 0.5)), UP, yaw * WENDIGO.kneeTwist);
  const { middle, end } = solveTwoBone(root, ankleGoal, leg.thigh, leg.shin, pole);
  bones.turns[hip] = joined(turnBetween(sub(oldKnee, root), sub(middle, root)), bones.turns[hip]!);
  bones.turns[knee] = joined(turnBetween(sub(oldAnkle, oldKnee), sub(end, middle)), bones.turns[knee]!);
  bones.turns[ankle] = joined(tilt, joined(turnAbout(UP, yaw), bones.turns[ankle]!));
  bones.places[knee] = middle;
  bones.places[ankle] = end;
  placedFrom(skeleton, bones, turns, toe);
  placedFrom(skeleton, bones, turns, tip);
}

function overreach(hip: Vec3, ankle: Vec3, reach: number): number {
  const aside = Math.hypot(hip[0] - ankle[0], hip[2] - ankle[2]);
  return hip[1] - ankle[1] - Math.sqrt(Math.max(0, (reach * WENDIGO.straightestLeg) ** 2 - aside ** 2));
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
  const back = ['Spine', 'Spine1', 'Spine2'].map((name) => boneNamed(skeleton, name));
  const standingToes = legs.map(({ toe }): Vec3 => {
    const moments = STANDING_AT.sad.map((share) => placedBones(skeleton, poseAt(motions.sad, share)).places[toe]!);
    return scale(moments.reduce(add), 1 / moments.length);
  });
  let weights = goalWeights(start);
  let phase = STANDING_AT.sad[0]!;
  let feet: readonly Foot[] = [];
  let sag = 0;
  let face = start.heading;
  let lean: Vec3 = ZERO;
  let leaning: Vec3 = ZERO;
  let hips = start.heading;
  let hipsRate = 0;
  let crouch = 0;
  let striding = 0;
  let weight: Vec3 = ZERO;
  let seat = seatOf(start.at, start.heading);
  let bones = placedBones(skeleton, poseAt(motions.rise, 0));

  const poseNow = (monster: Monster): RigPose => {
    const shares: Readonly<Record<WendigoMotion, number>> = { sad: phase, sneaky: phase + WENDIGO.sneakyAhead, rise: eased(clamped((riseShare(monster) - WENDIGO.standsFrom) / (1 - WENDIGO.standsFrom), 0, 1)) };
    const used = WENDIGO_MOTIONS.filter((name) => weights[name] > 1e-4);
    return blendedPose(used.map((name) => poseAt(motions[name], shares[name])), used.map((name) => weights[name]));
  };
  const isDownNow = (side: 0 | 1): boolean => weights.rise + weights.sad * contactAt(motions.sad, phase, side) + weights.sneaky * contactAt(motions.sneaky, phase + WENDIGO.sneakyAhead, side) > 0.5;

  const advancePhase = (monster: Monster, seconds: number): void => {
    if (feet.some((foot) => foot.step)) {
      phase += (0.5 * seconds) / WENDIGO.stepSeconds;
      return;
    }
    const stride = (weights.sad * motions.sad.travelled + weights.sneaky * motions.sneaky.travelled) / Math.max(1e-3, weights.sad + weights.sneaky) || motions.sad.travelled;
    phase += (monster.speed * seconds) / stride;
    if (monster.speed > WENDIGO.stillBelow) return;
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
    const chest = yaw * WENDIGO.chestTwist;
    back.forEach((bone) => added(bone, turnAbout(UP, chest / back.length)));
    added(neck, turnAbout(UP, (yaw - chest) * 0.45));
    added(head, turnAbout(UP, (yaw - chest) * 0.55));
    return { hips: pose.hips, turns };
  };

  const steppedFoot = (foot: Foot | undefined, side: 0 | 1, wanted: Stance, isOtherStepping: boolean, ground: Surface, seconds: number): Foot => {
    const landedAt = (toe: Vec3, ahead: Vec3): Foot => ({ toe: onSurface(ground, toe), ahead, isDown: true, offset: ZERO, step: null });
    if (!foot) return landedAt(wanted.toe, wanted.ahead);
    if (foot.step) {
      const { from, ahead } = foot.step;
      const share = Math.min(1, foot.step.share + seconds / WENDIGO.stepSeconds);
      const up = normalize(wanted.toe);
      const turned = turnedToward(ahead, wanted.ahead, up, Math.abs(yawFrom(ahead, wanted.ahead, up)) * eased(share));
      if (share >= 1) return landedAt(wanted.toe, wanted.ahead);
      return { ...foot, toe: onSurface(ground, mix(from, wanted.toe, eased(share)), WENDIGO.stepLift * Math.sin(Math.PI * share)), ahead: turned, step: { from, ahead, share } };
    }
    if (isOtherStepping) return foot.isDown ? foot : landedAt(foot.toe, foot.ahead);
    if (!isDownNow(side)) {
      const keeps = Math.exp(-WENDIGO.catchUp * seconds);
      const offset = scale(foot.isDown ? sub(foot.toe, wanted.toe) : foot.offset, keeps);
      const up = normalize(wanted.toe);
      return { toe: add(wanted.toe, offset), ahead: turnedToward(foot.ahead, wanted.ahead, up, Math.abs(yawFrom(foot.ahead, wanted.ahead, up)) * (1 - keeps)), isDown: false, offset, step: null };
    }
    return foot.isDown ? foot : landedAt(foot.toe, foot.ahead);
  };

  const swingsNext = (): 0 | 1 => {
    const mid = phase + 0.25;
    const down = ([0, 1] as const).map((side) => weights.sad * contactAt(motions.sad, mid, side) + weights.sneaky * contactAt(motions.sneaky, mid + WENDIGO.sneakyAhead, side));
    return down[0]! < down[1]! ? 0 : 1;
  };

  const begunStep = (stances: readonly Stance[], isTurning: boolean): readonly Foot[] => {
    if (feet.length < 2 || feet.some((foot) => foot.step || !foot.isDown)) return feet;
    const misplaced = feet.map((foot, side) => {
      const { toe, ahead } = stances[side]!;
      return Math.max(Math.abs(yawFrom(foot.ahead, ahead, normalize(toe))) / (isTurning ? WENDIGO.stepYaw : WENDIGO.settleYaw), distanceBetween(foot.toe, toe) / WENDIGO.strayMetres);
    });
    if (Math.max(...misplaced) < 1) return feet;
    const natural = swingsNext();
    const chosen = misplaced[natural]! > 0.6 * Math.max(...misplaced) ? natural : 1 - natural;
    return feet.map((foot, side) => (side === chosen ? { ...foot, step: { from: foot.toe, ahead: foot.ahead, share: 0 } } : foot));
  };

  const turnedHips = (now: Monster, seconds: number): void => {
    const up = normalize(now.at);
    const byFeet = feet.length < 2 ? now.heading : normalize(tangentPart(add(feet[0]!.ahead, feet[1]!.ahead), up));
    const walking = clamped(now.speed / WENDIGO.walksAt, 0, 1);
    const goal = yawFrom(hips, byFeet, up) * (1 - walking) + yawFrom(hips, now.heading, up) * walking;
    const pace = 2 * Math.PI * WENDIGO.hipsHertz * (1 + walking);
    const torque = pace * pace * goal - 2 * WENDIGO.hipsDamping * pace * hipsRate;
    hipsRate += torque * seconds;
    hips = normalize(tangentPart(rotateAround(hips, up, hipsRate * seconds), up));
  };

  const step: WendigoBody['step'] = (before, now, ground, through, seconds) => {
    const hasCrossed = before.errand === 'enter' && now.errand === 'leave' && before.door !== null;
    let was = before;
    if (hasCrossed && before.door) {
      const { point, direction } = through(before.door);
      feet = feet.map((foot) => ({ ...foot, toe: point(foot.toe), ahead: direction(foot.ahead), offset: direction(foot.offset), step: foot.step && { ...foot.step, from: point(foot.step.from), ahead: direction(foot.step.ahead) } }));
      face = direction(face);
      hips = direction(hips);
      was = { ...before, heading: direction(before.heading) };
    } else if (distanceBetween(before.at, now.at) > 1) {
      feet = [];
      face = now.heading;
      hips = now.heading;
      hipsRate = 0;
      weights = goalWeights(now);
      was = now;
    }
    turnedHips(now, seconds);
    seat = seatOf(now.at, hips);
    weights = melted(weights, goalWeights(now), seconds);
    advancePhase(now, seconds);
    const { up } = seat;
    const looksAt = now.gaze ? turnedToward(now.heading, sub(now.gaze, now.at), up, WENDIGO.headTurnLimit) : now.heading;
    face = turnedToward(face, looksAt, up, WENDIGO.headTurnRate * seconds);
    const yaw = clamped(yawFrom(seat.ahead, face, up), -WENDIGO.headTurnLimit, WENDIGO.headTurnLimit);
    const pose = trailed(poseNow(now), yaw);
    const buried = buriedMetres(now);
    const placed = placedBones(skeleton, { ...pose, hips: [pose.hips[0], pose.hips[1] - buried, pose.hips[2]] });
    if (buried > 0.01) {
      bones = placed;
      feet = [];
      spring(was, now, 0, seconds);
      return [];
    }
    const clipToes = legs.map((leg) => placed.places[leg.toe]!);
    const wasDown = feet.map((foot) => foot.isDown && !foot.step);
    const mostChange = seconds / WENDIGO.stepSeconds;
    striding = clamped(striding + clamped(now.speed > WENDIGO.stillBelow ? 1 : -1, -mostChange, mostChange), 0, 1);
    const goalSeat = seatOf(now.at, now.heading);
    const stances = clipToes.map((clipToe, side) => mix(standingToes[side]!, clipToe, eased(striding))).map((toe): Stance => ({ toe: onSurface(ground, toWorld(goalSeat, [toe[0], 0, toe[2]])), ahead: goalSeat.ahead }));
    feet = begunStep(stances, Math.abs(yawFrom(before.heading, now.heading, up)) > 1e-5);
    const next = ([0, 1] as const).map((side) => steppedFoot(feet[side], side, stances[side]!, feet[1 - side]?.step != null, ground, seconds));
    feet = next;
    const landed = feet.flatMap((foot, side) => (foot.isDown && !foot.step && wasDown[side] === false ? [foot.toe] : []));
    const yaws = feet.map((foot) => yawFrom(seat.ahead, foot.ahead, up));
    const tilts = feet.map((foot) => slopeAt(ground, seat, foot.toe));
    const goals = legs.map((leg, side) => {
      const sole = rotateByQuaternion(tilts[side]!, rotateAround(sub(clipToes[side]!, placed.places[leg.ankle]!), UP, yaws[side]!));
      return sub(add(toModel(seat, feet[side]!.toe), [0, clipToes[side]![1], 0]), sole);
    });
    const lifted = feet.findIndex((foot) => foot.step);
    const standing = lifted < 0 ? ZERO : toModel(seat, feet[1 - lifted]!.toe);
    weight = mix(weight, [standing[0] * WENDIGO.weightShift, 0, standing[2] * WENDIGO.weightShift], 1 - Math.exp(-WENDIGO.weightRate * seconds));
    const lowest = Math.min(0, ...feet.map((foot) => toModel(seat, foot.toe)[1]));
    sag += (lowest - sag) * (1 - Math.exp(-WENDIGO.sagRate * seconds));
    const lowered = (by: number): PlacedBones => placedBones(skeleton, { ...pose, hips: [pose.hips[0] + weight[0], pose.hips[1] + sag - by, pose.hips[2] + weight[2]] });
    const upright = lowered(0);
    const wantedCrouch = Math.max(0, ...legs.map((leg, side) => (feet[side]!.isDown && !feet[side]!.step ? overreach(upright.places[leg.hip]!, goals[side]!, leg.thigh + leg.shin) : 0)));
    crouch += (Math.min(wantedCrouch, WENDIGO.deepestCrouch) - crouch) * (1 - Math.exp(-WENDIGO.crouchRate * seconds));
    bones = crouch > 1e-4 ? lowered(crouch) : upright;
    legs.forEach((leg, side) => setLeg(skeleton, bones, pose.turns, leg, goals[side]!, tilts[side]!, yaws[side]!));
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
    soles: () => legs.map((leg, side) => ({ toe: toWorld(seat, bones.places[leg.toe]!), ankle: toWorld(seat, bones.places[leg.ankle]!), isPlanted: feet[side] !== undefined && feet[side].isDown && !feet[side].step })),
    head: () => toWorld(seat, bones.places[head]!),
    keep: () => {
      const kept = { weights, phase, feet, sag, face, lean, leaning, hips, hipsRate, crouch, striding, weight, seat, bones };
      return () => ({ weights, phase, feet, sag, face, lean, leaning, hips, hipsRate, crouch, striding, weight, seat, bones } = kept);
    },
  };
}
