/** @central An arm told by its joints instead of by its points. Where the elbow and the wrist are says nothing of how the arm is twisted about its own length, so a hand can be wrung right round without any point looking wrong. Seven turns say it all, in radians: the upper arm swings `ahead` and `out` from hanging, it turns inward in the shoulder (`inward`), the elbow bends (`bend`), the forearm turns the palm down (`palmDown`, 0 with the thumb up), and the wrist bends toward the palm and toward the thumb. ARM_RANGE is how far each may go in a person. `reachedArm` looks for the turns that lay a hand on a bar and only ever looks inside that range, so a pose no arm could take is never even considered; what lies out of reach it comes as near as it can. Because each range is a plain span, any mixture of two arms that are within it is within it too, and that is how an arm travels from one hold to the next. `pressedArm` lays a palm on a wall and prefers an arm at ease to one at the ends of its range, `laidArm` keeps an arm that lies over a `Brink` out of the edge under it, and `clearedArm` keeps an arm that moves toward a wall on this side of it. */
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { LIMB, type Limbs, REST_POSE, SIDES, sideSign, type BodyPose, type Side } from './anatomy.ts';
import { frameOf, orthogonalTo, toLocal, toWorld, type Frame } from './frames.ts';
import { gripAround, type BarToHold } from './grip.ts';
import { WRIST_AT_REST } from './hands.ts';

export const ARM_TURNS = ['ahead', 'out', 'inward', 'bend', 'palmDown', 'toPalm', 'toThumb'] as const;
export type ArmTurn = (typeof ARM_TURNS)[number];
export type ArmTurns = Readonly<Record<ArmTurn, number>>;

const DEGREE = Math.PI / 180;

export const ARM_RANGE: Readonly<Record<ArmTurn, readonly [least: number, most: number]>> = {
  ahead: [-55 * DEGREE, 165 * DEGREE],
  out: [-40 * DEGREE, 150 * DEGREE],
  inward: [-75 * DEGREE, 90 * DEGREE],
  bend: [0, 145 * DEGREE],
  palmDown: [-85 * DEGREE, 80 * DEGREE],
  toPalm: [-65 * DEGREE, 70 * DEGREE],
  toThumb: [-35 * DEGREE, 22 * DEGREE],
};

export const REACHING_ARM = {
  bendsTowards: [-1, -0.6, 0.4],
  straight: [8, 28],
  steps: 12,
  nudge: 1e-4,
  damping: 1e-3,
  brinkClear: 0.03,
  bold: 0.5,
  cares: { place: 60, line: 8, ease: 0.12, pivots: 1, clear: 120, facing: 5, strained: 4, raised: 40 },
  strainedFrom: { ahead: 0.65, out: 0.65, inward: 0.65, bend: 0.65, palmDown: 0.65, toPalm: 0.65, toThumb: 0.3 },
  startsAfresh: { above: 0.8, easierBy: 0.6 },
  elbowClear: 0.06,
  elbowInward: 0.08,
  straightest: 0.975,
} as const;

const HALF_RANGE = Object.fromEntries(ARM_TURNS.map((turn) => [turn, (ARM_RANGE[turn][1] - ARM_RANGE[turn][0]) / 2])) as Readonly<Record<ArmTurn, number>>;
const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const REST_ARM = normalize(sub(REST_POSE.elbowR, REST_POSE.shoulderR));
const AHEAD = normalize(orthogonalTo([0, 0, 1], REST_ARM));
const OUT = normalize(orthogonalTo(orthogonalTo([1, 0, 0], REST_ARM), AHEAD));

const mirroredFor = (side: Side, [x, y, z]: Vec3): Vec3 => [x * sideSign(side), y, z];
const turnAbout = (axis: Vec3, from: Vec3, to: Vec3): number => Math.atan2(dot(axis, cross(from, to)), dot(from, to));
const wrapped = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

function carriedAlong(from: Vec3, to: Vec3, v: Vec3): Vec3 {
  const hinge = cross(from, to);
  const sine = length(hinge);
  return sine < 1e-9 ? v : rotateAround(v, scale(hinge, 1 / sine), Math.atan2(sine, dot(from, to)));
}

export type ArmLengths = Pick<Limbs, 'upperArm' | 'forearm' | 'hand'>;

export interface PlacedArm {
  readonly elbow: Vec3;
  readonly wrist: Vec3;
  readonly hand: Vec3;
  readonly fingers: Vec3;
  readonly palm: Vec3;
}

export function placedArm(chest: Frame, shoulder: Vec3, side: Side, turns: ArmTurns, limb: ArmLengths = LIMB): PlacedArm {
  const sign = sideSign(side);
  const swung = Math.hypot(turns.ahead, turns.out);
  const aside: Vec3 = swung < 1e-9 ? AHEAD : add(scale(AHEAD, turns.ahead / swung), scale(OUT, turns.out / swung));
  const upper = toWorld(chest, mirroredFor(side, add(scale(REST_ARM, Math.cos(swung)), scale(aside, Math.sin(swung)))));
  const easy = normalize(orthogonalTo(toWorld(chest, mirroredFor(side, REACHING_ARM.bendsTowards)), upper));
  const inner = rotateAround(easy, upper, sign * turns.inward);
  const forearm = rotateAround(upper, scale(inner, sign), turns.bend);
  const facing = rotateAround(inner, forearm, sign * turns.palmDown);
  const thumb = scale(cross(forearm, facing), -sign);
  const bent = add(scale(forearm, Math.cos(turns.toPalm)), scale(facing, Math.sin(turns.toPalm)));
  const fingers = add(scale(bent, Math.cos(turns.toThumb)), scale(thumb, Math.sin(turns.toThumb)));
  const elbow = add(shoulder, scale(upper, limb.upperArm));
  const wrist = add(elbow, scale(forearm, limb.forearm));
  return { elbow, wrist, hand: add(wrist, scale(fingers, limb.hand)), fingers, palm: carriedAlong(forearm, fingers, facing) };
}

const ARM_CHAIN = SIDES.flatMap((side) => ([`elbow${side}`, `wrist${side}`, `hand${side}`] as const).map((joint) => ({ joint, shoulder: `shoulder${side}` as const })));

export const withArmsOf = (body: BodyPose, armed: BodyPose): BodyPose => ({
  ...body, ...Object.fromEntries(ARM_CHAIN.map(({ joint, shoulder }) => [joint, add(body[shoulder], sub(armed[joint], armed[shoulder]))])),
}) as BodyPose;

export function armTurns(pose: BodyPose, side: Side, palm: Vec3): ArmTurns {
  const sign = sideSign(side);
  const chest = frameOf(pose, 'chest');
  const [upper, forearm, fingers] = [normalize(sub(pose[`elbow${side}`], pose[`shoulder${side}`])), normalize(sub(pose[`wrist${side}`], pose[`elbow${side}`])), normalize(sub(pose[`hand${side}`], pose[`wrist${side}`]))];
  const local = mirroredFor(side, toLocal(chest, upper));
  const aside = orthogonalTo(local, REST_ARM);
  const swung = Math.atan2(length(aside), dot(local, REST_ARM));
  const heading = length(aside) < 1e-9 ? 0 : swung / length(aside);
  const easy = normalize(orthogonalTo(toWorld(chest, mirroredFor(side, REACHING_ARM.bendsTowards)), upper));
  const hinge = scale(cross(upper, forearm), sign);
  const bend = Math.atan2(length(hinge), dot(upper, forearm));
  const facing = normalize(orthogonalTo(carriedAlong(fingers, forearm, normalize(orthogonalTo(palm, fingers))), forearm));
  const whole = sign * turnAbout(forearm, carriedAlong(upper, forearm, easy), facing);
  const seen = bend < 1e-4 ? 0 : sign * turnAbout(upper, easy, normalize(hinge));
  const [least, most] = REACHING_ARM.straight;
  const t = clamp((bend / DEGREE - least) / (most - least), 0, 1);
  const known = t * t * (3 - 2 * t);
  const end = whole > 0 ? 1 : 0;
  const shared = (whole * ARM_RANGE.inward[end]) / (ARM_RANGE.inward[end] + ARM_RANGE.palmDown[end]);
  const inward = seen * known + shared * (1 - known);
  return {
    ahead: dot(aside, AHEAD) * heading,
    out: dot(aside, OUT) * heading,
    inward,
    bend,
    palmDown: wrapped(whole - inward),
    toPalm: Math.atan2(dot(fingers, facing), dot(fingers, forearm)),
    toThumb: Math.asin(clamp(dot(fingers, scale(cross(forearm, facing), -sign)), -1, 1)),
  };
}

export function armTwist(pose: BodyPose, side: Side, palm: Vec3): number {
  const { inward, palmDown } = armTurns(pose, side, palm);
  return inward + palmDown;
}

const beyond = (value: number, [least, most]: readonly [number, number]): number => Math.max(0, value - most, least - value);

export function armExcess(turns: ArmTurns): { readonly turn: ArmTurn; readonly degrees: number } {
  const swingShare = Math.hypot(turns.ahead / ARM_RANGE.ahead[turns.ahead < 0 ? 0 : 1], turns.out / ARM_RANGE.out[turns.out < 0 ? 0 : 1]);
  const swing = swingShare <= 1 ? 0 : Math.hypot(turns.ahead, turns.out) * (1 - 1 / swingShare);
  const all = ARM_TURNS.map((turn) => ({ turn, degrees: (turn === 'ahead' || turn === 'out' ? swing : beyond(turns[turn], ARM_RANGE[turn])) / DEGREE }));
  return all.reduce((worst, next) => (next.degrees > worst.degrees ? next : worst));
}

export function withinRange(turns: ArmTurns): ArmTurns {
  const kept = Object.fromEntries(ARM_TURNS.map((turn) => [turn, clamp(turns[turn], ...ARM_RANGE[turn])])) as Record<ArmTurn, number>;
  const share = Math.hypot(kept.ahead / ARM_RANGE.ahead[kept.ahead < 0 ? 0 : 1], kept.out / ARM_RANGE.out[kept.out < 0 ? 0 : 1]);
  if (share <= 1) return kept;
  return { ...kept, ahead: kept.ahead / share, out: kept.out / share };
}

export function mixedTurns(from: ArmTurns, to: ArmTurns, share: number): ArmTurns {
  return Object.fromEntries(ARM_TURNS.map((turn) => [turn, from[turn] + (to[turn] - from[turn]) * share])) as unknown as ArmTurns;
}

export function barInHand({ wrist, fingers, palm }: PlacedArm, side: Side, radius: number): { readonly at: Vec3; readonly thumbward: Vec3 } {
  const { bar, along } = gripAround(radius);
  const back = scale(palm, -1);
  const thumb = scale(cross(fingers, back), sideSign(side));
  const carried = ([x, y, z]: Vec3): Vec3 => add(add(scale(fingers, x), scale(back, y)), scale(thumb, z));
  return { at: add(wrist, carried(sub(bar, WRIST_AT_REST))), thumbward: carried(along) };
}

function solved(matrix: number[][], wanted: number[]): number[] {
  const size = wanted.length;
  for (let column = 0; column < size; column++) {
    for (let row = column + 1; row < size; row++) {
      const share = matrix[row]![column]! / matrix[column]![column]!;
      for (let k = column; k < size; k++) matrix[row]![k]! -= share * matrix[column]![k]!;
      wanted[row]! -= share * wanted[column]!;
    }
  }
  for (let row = size - 1; row >= 0; row--) {
    for (let k = row + 1; k < size; k++) wanted[row]! -= matrix[row]![k]! * wanted[k]!;
    wanted[row]! /= matrix[row]![row]!;
  }
  return wanted;
}

export interface ArmSearch {
  readonly chest: Frame;
  readonly shoulder: Vec3;
  readonly side: Side;
  readonly easy: ArmTurns;
  readonly from?: ArmTurns;
  readonly ease?: number;
  readonly leastBend?: number;
  readonly limb?: ArmLengths;
}

export interface ArmReach extends ArmSearch {
  readonly bar: BarToHold;
}

export interface HandLie {
  readonly wrist: Vec3;
  readonly fingers: Vec3;
  readonly palm: Vec3;
}

export interface Wall {
  readonly at: Vec3;
  readonly normal: Vec3;
}

export interface Brink {
  readonly face: Wall;
  readonly top: Wall;
}

export interface PalmPress {
  readonly palmAt: number;
  readonly at: Vec3;
  readonly fingers: Vec3;
  readonly palm: Vec3;
  readonly wall: Wall;
}

const cared = (misses: readonly number[], care: number): readonly number[] => misses.map((miss) => miss * care);

export function reachedArm({ bar, ...search }: ArmReach): ArmTurns {
  const { place, line } = REACHING_ARM.cares;
  return searchedArm(search, (arm) => {
    const held = barInHand(arm, search.side, bar.radius);
    return [...cared(sub(held.at, bar.at), place), ...cared(sub(held.thumbward, bar.thumbward), line)];
  });
}

const metresOff = (point: Vec3, { at, normal }: Wall): number => dot(sub(point, at), normal);

export function laidArm({ lie, brink, line = REACHING_ARM.cares.line, ...search }: ArmSearch & { readonly lie: HandLie; readonly brink?: Brink | undefined; readonly line?: number }): ArmTurns {
  const { cares: { place, clear }, brinkClear } = REACHING_ARM;
  const intoBrink = (point: Vec3): number => (brink ? clear * Math.max(0, brinkClear - Math.max(metresOff(point, brink.face), metresOff(point, brink.top))) : 0);
  return searchedArm(search, ({ elbow, wrist, hand, fingers, palm }) => [...cared(sub(wrist, lie.wrist), place), ...cared(sub(fingers, lie.fingers), line), ...cared(sub(palm, lie.palm), line), ...[elbow, wrist, hand].map(intoBrink)]);
}

const strainOf = (turns: ArmTurns): readonly number[] => ARM_TURNS.map((turn) => Math.max(0, turns[turn] / ARM_RANGE[turn][turns[turn] < 0 ? 0 : 1] - REACHING_ARM.strainedFrom[turn]));

export function pressedArm({ press: { at, palmAt, fingers: aim, palm: facing, wall }, isSettled, ...search }: ArmSearch & { readonly press: PalmPress; readonly isSettled: boolean }): ArmTurns {
  const { cares: { place, facing: flat, pivots, clear, strained, raised }, elbowClear, elbowInward, straightest, startsAfresh } = REACHING_ARM;
  const { upperArm, forearm } = search.limb ?? LIMB;
  const tooStraight = (wrist: Vec3): number => clear * Math.max(0, distanceBetween(wrist, search.shoulder) - straightest * (upperArm + forearm));
  const aboveShoulder = (elbow: Vec3): number => raised * Math.max(0, dot(sub(elbow, search.shoulder), search.chest.up));
  const acrossBody = (elbow: Vec3): number => clear * Math.max(0, -sideSign(search.side) * dot(sub(elbow, search.shoulder), search.chest.right) - elbowInward);
  const intoWall = (point: Vec3, room: number): number => clear * Math.max(0, room - dot(sub(point, wall.at), wall.normal));
  const missedBy: MissedBy = ({ elbow, wrist, hand, fingers, palm }, turns) => [...cared(strainOf(turns), strained), aboveShoulder(elbow), acrossBody(elbow), tooStraight(wrist), intoWall(elbow, elbowClear), intoWall(hand, 0), ...cared(sub(add(wrist, scale(fingers, palmAt)), at), place), ...cared(sub(fingers, aim), pivots), ...cared(sub(palm, facing), flat)];
  const onward = searchArm(search, missedBy);
  if (isSettled || onward.cost < startsAfresh.above) return onward.turns;
  const afresh = searchArm({ ...search, from: search.easy }, missedBy);
  return afresh.cost < onward.cost * startsAfresh.easierBy ? afresh.turns : onward.turns;
}

export function clearedArm({ chest, shoulder, side, easy, from = easy, limb }: ArmSearch, moved: ArmTurns, wall: Wall): ArmTurns {
  const depthsOf = ({ elbow, wrist, hand }: PlacedArm): Vec3 => [elbow, wrist, hand].map((joint) => Math.max(0, -dot(sub(joint, wall.at), wall.normal))) as unknown as Vec3;
  const before = depthsOf(placedArm(chest, shoulder, side, from, limb));
  const deeper = (arm: PlacedArm): Vec3 => depthsOf(arm).map((depth, joint) => Math.max(0, depth - before[joint]!)) as unknown as Vec3;
  if (length(deeper(placedArm(chest, shoulder, side, moved, limb))) === 0) return moved;
  return searchedArm({ chest, shoulder, side, easy: moved, ease: 1, ...(limb && { limb }) }, (arm) => cared(deeper(arm), REACHING_ARM.cares.clear));
}

type MissedBy = (arm: PlacedArm, turns: ArmTurns) => readonly number[];

const searchedArm = (search: ArmSearch, missedBy: MissedBy): ArmTurns => searchArm(search, missedBy).turns;

function searchArm({ chest, shoulder, side, easy, from = easy, ease = REACHING_ARM.cares.ease, leastBend = ARM_RANGE.bend[0], limb }: ArmSearch, missedBy: MissedBy): { readonly turns: ArmTurns; readonly cost: number } {
  const { steps, nudge, damping, bold } = REACHING_ARM;
  const missesOf = (turns: ArmTurns): number[] => [...missedBy(placedArm(chest, shoulder, side, turns, limb), turns), ...ARM_TURNS.map((turn) => ((turns[turn] - easy[turn]) / HALF_RANGE[turn]) * ease)];
  const costOf = (misses: readonly number[]): number => misses.reduce((sum, miss) => sum + miss * miss, 0);
  const allowed = (turns: ArmTurns): ArmTurns => ({ ...withinRange(turns), bend: clamp(turns.bend, leastBend, ARM_RANGE.bend[1]) });
  const rangeOf = (turn: ArmTurn): readonly [least: number, most: number] => (turn === 'bend' ? [leastBend, ARM_RANGE.bend[1]] : ARM_RANGE[turn]);
  let turns = allowed(from);
  let misses = missesOf(turns);
  let damped: number = damping;
  for (let step = 0; step < steps; step++) {
    const slopes = ARM_TURNS.map((turn) => missesOf({ ...turns, [turn]: turns[turn] + nudge }).map((miss, index) => (miss - misses[index]!) / nudge));
    const downhill = slopes.map((slope) => -slope.reduce((sum, value, index) => sum + value * misses[index]!, 0));
    const free = ARM_TURNS.map((_, index) => index).filter((index) => {
      const [least, most] = rangeOf(ARM_TURNS[index]!);
      const value = turns[ARM_TURNS[index]!];
      return !((value <= least + 1e-9 && downhill[index]! < 0) || (value >= most - 1e-9 && downhill[index]! > 0));
    });
    const matrix = free.map((a) => free.map((b) => slopes[a]!.reduce((sum, value, index) => sum + value * slopes[b]![index]!, 0) * (a === b ? 1 + damped : 1) + (a === b ? damped : 0)));
    const move = solved(matrix, free.map((index) => downhill[index]!));
    const largest = Math.max(1e-12, ...move.map(Math.abs));
    const gentle = Math.min(1, bold / largest);
    const moved: Record<ArmTurn, number> = { ...turns };
    free.forEach((index, order) => { moved[ARM_TURNS[index]!] += move[order]! * gentle; });
    const next = allowed(moved);
    const missed = missesOf(next);
    if (costOf(missed) < costOf(misses)) {
      [turns, misses, damped] = [next, missed, damped / 4];
      if (largest < 1e-5) break;
    } else damped = Math.max(damped, 1e-4) * 12;
  }
  return { turns, cost: costOf(misses) };
}

export const withArm = (pose: BodyPose, side: Side, { elbow, wrist, hand }: PlacedArm): BodyPose => ({ ...pose, [`elbow${side}`]: elbow, [`wrist${side}`]: wrist, [`hand${side}`]: hand });
