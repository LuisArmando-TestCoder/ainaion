/** @central Hopping into a boat over its edge, as one hops into an open car. Both hands are on the edge, the knees give, the legs and arms throw the body up, the legs are drawn in and go over first, and he comes down on the seat with his face to the stern. Between the last touch of the ground and the seat the hips fly as anything thrown flies, so gravity and the height of the edge say how long it takes: `flightOf` works that out once, and `hoppingAt` shows any moment of it in the boat's own frame. It may be done over any place of the edge, a side, the transom or the stem. HOP holds the measures. */
import { REST_POSE, SIDES, sideSign, type Side } from '../body/anatomy.ts';
import { HAND_SHAPES } from '../body/hands.ts';
import { add, dot, mix, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { BOARD_KEYS, type BoardingMoment, eased, numberAt, planAt, RAIL_GRIP } from './boarding.ts';
import type { FootGoal, HandGoal, HeldBar, Stance } from './reaching.ts';
import { bracedFoot, ROWER, rowerLean, type RowerReach } from './row.ts';

export const HOP = {
  coils: { lowest: 0.2, leaves: 0.34, dips: 0.17, bends: 0.05 },
  clears: { hips: 0.65, ankles: 0.24, crossing: 0.3, outside: 0.12, looks: 24, tries: 9, step: 0.04 },
  rises: 0.1,
  brakes: 0.16,
  sets: { swiftness: 1.1, coiled: 0.45 },
  legs: { lead: 0.06, drawnUpIn: 0.2, goesOverAfter: 0.02, heel: 0.1, toesUp: 0.45 },
  lean: { starts: 24, coiled: 50, thrown: 36, flying: 28, landing: 44 },
  hands: { apart: 0.19, leaves: 0.2, balanced: 1.1, oarsFrom: 0.3, oarsAt: 1 },
  arms: [0.34, 0.02, 0.2],
  frees: 0.14,
  presses: 0.3,
  sits: 0.12,
  ends: 1.15,
} as const;

export interface HopEdge {
  readonly at: Vec3;
  readonly outward: Vec3;
}

export interface HopWay {
  readonly over: HopEdge;
  readonly hands: Readonly<Record<Side, HopEdge>>;
  readonly stands: Vec3;
  readonly floor: number;
  readonly reach: RowerReach;
  readonly gravity: number;
}

export interface HopFlight {
  readonly leaves: number;
  readonly lands: number;
  readonly seconds: number;
  readonly from: Vec3;
  readonly across: Vec3;
  readonly rises: number;
  readonly falls: number;
}

const ASTERN: Vec3 = [0, 0, -1];
const UP: Vec3 = [0, 1, 0];
const flat = ([x, , z]: Vec3): Vec3 => [x, 0, z];

function thrown(from: number, to: number, leaves: number, arrives: number, seconds: number): number {
  const t = Math.max(0, Math.min(1, seconds));
  const [square, cube] = [t * t, t * t * t];
  return (2 * cube - 3 * square + 1) * from + (cube - 2 * square + t) * leaves + (3 * square - 2 * cube) * to + (cube - square) * arrives;
}

function flightAsHigh(highest: number, from: Vec3, { reach, gravity }: HopWay): HopFlight {
  const { coils, brakes, sets, ends } = HOP;
  const rises = Math.sqrt(2 * gravity * (highest - from[1]));
  const falls = Math.sqrt(2 * gravity * (highest - reach.hips[1]));
  const lands = coils.leaves + (rises + falls) / gravity;
  const across = scale(flat(sub(reach.hips, from)), sets.swiftness / (lands - coils.leaves + brakes));
  return { leaves: coils.leaves, lands, seconds: lands + ends, from, across, rises, falls };
}

export function flightOf(way: HopWay): HopFlight {
  const { over, stands, floor, reach } = way;
  const { coils, clears, rises } = HOP;
  const from: Vec3 = [stands[0], floor + REST_POSE.hipR[1] - coils.bends, stands[2]];
  const least = Math.max(over.at[1] + clears.hips, from[1] + rises, reach.hips[1] + rises);
  const isOver = (flight: HopFlight): boolean => {
    const crosses = Array.from({ length: clears.looks }, (_, look) => flight.leaves + ((flight.lands - flight.leaves) * look) / clears.looks).map((t) => hipsAt(t, way, flight)).find((hips) => dot(sub(hips, over.at), over.outward) < clears.outside);
    return crosses === undefined || crosses[1] > over.at[1] + clears.crossing;
  };
  const tried = Array.from({ length: clears.tries }, (_, higher) => flightAsHigh(least + higher * clears.step, from, way));
  return tried.find(isOver) ?? tried.at(-1)!;
}

function hipsAt(t: number, { reach, gravity }: HopWay, { leaves, lands, from, across, rises }: HopFlight): Vec3 {
  const { coils: { lowest, dips }, sets: { coiled }, brakes } = HOP;
  const springs = leaves - lowest;
  const setsOff = add(from, scale(across, springs * coiled));
  if (t < lowest) return add(from, [0, -dips * eased(t / lowest), 0]);
  if (t < leaves) {
    const share = (t - lowest) / springs;
    const along = thrown(0, springs * coiled, 0, springs, share);
    return add(add(from, scale(across, along)), [0, thrown(-dips, 0, 0, rises * springs, share), 0]);
  }
  const flown = lands + brakes - leaves;
  const share = (t - leaves) / flown;
  const [x, z] = ([0, 2] as const).map((axis) => thrown(setsOff[axis], reach.hips[axis], across[axis] * flown, 0, share)) as [number, number];
  const aloft = Math.min(t, lands) - leaves;
  return [x, from[1] + rises * aloft - (gravity * aloft * aloft) / 2, z];
}

const facingAt = (share: number, inward: Vec3): Vec3 => {
  const turns = Math.atan2(dot([inward[2], 0, -inward[0]], ASTERN), dot(inward, ASTERN));
  return normalize(rotateAround(inward, UP, turns * share));
};

function ankleAt(t: number, stood: Vec3, braced: Vec3, { over }: HopWay, { leaves, lands }: HopFlight): Vec3 {
  const { lead, drawnUpIn, goesOverAfter, heel } = HOP.legs;
  const share = eased((t - leaves - goesOverAfter) / (lands - lead - leaves - goesOverAfter));
  const [outside, inside] = [dot(sub(stood, over.at), over.outward), dot(sub(over.at, braced), over.outward)];
  const isIn = Math.max(0, Math.min(0.75, (outside + heel) / Math.max(heel, outside + inside)));
  const highest = Math.max(stood[1], over.at[1] + HOP.clears.ankles);
  const [x, , z] = mix(stood, braced, share);
  const drawn = stood[1] + (highest - stood[1]) * eased((t - leaves) / drawnUpIn);
  return [x, drawn + (braced[1] - drawn) * eased((share - isIn) / (1 - isIn)), z];
}

export const limbsFree = (t: number, { leaves, lands }: HopFlight): number => eased((t - leaves + HOP.frees / 2) / HOP.frees) * (1 - eased((t - lands + HOP.frees) / HOP.frees));

export function hoppingAt(seconds: number, way: HopWay, flight: HopFlight, bottom: Readonly<Record<Side, Vec3>>): BoardingMoment {
  const { over, hands, reach } = way;
  const { leaves, lands } = flight;
  const t = Math.max(0, Math.min(flight.seconds, seconds));
  const aloft = lands - leaves;
  const hips = hipsAt(t, way, flight);
  const inward = scale(over.outward, -1);
  const facing = facingAt(eased((t - leaves) / aloft), inward);
  const right: Vec3 = [facing[2], 0, -facing[0]];
  const { lean, coils, hands: moves } = HOP;
  const sitting = eased((t - lands) / 0.5);
  const leans = numberAt([[0, lean.starts], [coils.lowest, lean.coiled], [leaves, lean.thrown], [(leaves + lands) / 2, lean.flying], [lands + 0.1, lean.landing], [lands + 0.9, rowerLean(reach)]], t);
  const railed = (side: Side): HandGoal => {
    const { at, outward } = hands[side];
    const bar: HeldBar = { at: add(at, scale(outward, -RAIL_GRIP.inward)), thumbward: normalize(flat(sub(hands[side === 'L' ? 'R' : 'L'].at, at))), radius: RAIL_GRIP.radius, lay: add(scale(outward, -1), [0, -0.25, 0]) };
    return { holds: bar };
  };
  const balance: HandGoal = { free: { fromShoulder: HOP.arms, shape: HAND_SHAPES.easy } };
  const handAt = (side: Side): Stance['hands'][Side] =>
    planAt(railed(side), [{ leaves: leaves + aloft * moves.leaves, arrives: leaves + aloft * moves.balanced, to: balance, around: normalize(add(scale(right, sideSign(side)), [0, -0.5, 0])) }, { leaves: lands + moves.oarsFrom, arrives: lands + moves.oarsAt, to: { holds: reach.grips[side] }, lift: BOARD_KEYS.clearsRail }], t);
  const footAt = (side: Side): FootGoal => {
    const braced = bracedFoot(side, reach.heels);
    const settles = eased((t - lands + 0.2) / 0.3);
    const level = normalize(add(facing, [0, HOP.legs.toesUp * eased((t - leaves) / HOP.legs.drawnUpIn) - 0.35 * eased((t - coils.lowest) / (leaves - coils.lowest)) * (1 - eased((t - leaves) / HOP.legs.drawnUpIn)), 0]));
    const knee = normalize(add(add(facing, [0, 0.5, 0]), scale(right, sideSign(side) * 0.15)));
    return { ankle: ankleAt(t, bottom[side], braced.ankle, way, flight), toes: normalize(mix(level, normalize(braced.toes), settles)), knee: normalize(mix(knee, normalize(braced.knee), settles)) };
  };
  const [L, R] = SIDES.map(footAt) as [FootGoal, FootGoal];
  const pressed = HOP.presses * eased((t - coils.lowest) / (leaves - coils.lowest)) * (1 - eased((t - leaves) / (aloft * moves.leaves)));
  const sat = eased((t - lands) / HOP.sits);
  const on = sat > 0 ? hips : over.at;
  return {
    stance: { hips, facing, lean: leans, turn: 0, hipShare: 0.45 + (ROWER.hipShare - 0.45) * sitting, headShare: ROWER.headShare, feet: { L, R }, hands: { L: handAt('L'), R: handAt('R') } },
    load: { share: Math.max(pressed, sat), across: on[0], along: on[2] },
  };
}
