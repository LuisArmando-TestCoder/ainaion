/** @central Getting into a rowing boat the way a person does. Both hands take the rail, the knees bend, the arms and a spring from the bottom bring the hips up, and the being twists round to sit on the rail with its face to the stern while the boat heels under it. One knee comes up and that foot goes over and finds the floor, then the other, and with a hand on the far rail the hips slide low across onto the seat. Then the feet are braced and the hands take the oars. Everything is keyed against seconds in the boat's own frame, mirrored for the side one comes from, and getting out is the same thing backwards. */
import { LIMB, REST_POSE, type Side } from '../body/anatomy.ts';
import { HAND_SHAPES } from '../body/hands.ts';
import { add, mix, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { REACHING, type FootGoal, type HandGoal, type HandPlan, type HeldBar, type Stance } from './reaching.ts';
import { bracedFoot, ROWER, rowerLean, type RowerReach } from './row.ts';

type Track<Value> = readonly (readonly [at: number, value: Value])[];

export const BOARD_KEYS = {
  seconds: 6.4,
  standsAt: 0.3,
  offBottom: 1.05,
  rides: 1.5,
  hipsInStand: { across: 1.03, bends: 0.05, highest: 0.56, lowest: -0.29, dips: 0.1, lowestDip: -0.28 },
  hips: [[1.5, [0.86, 0.56, 0.3]], [2, [0.8, 0.68, 0.28]], [2.45, [0.69, 0.615, 0.25]], [3.6, [0.66, 0.61, 0.22]], [4.2, [0.5, 0.57, 0.16]], [4.9, [0.12, 0.42, 0.1]]],
  seated: 5.4,
  facing: [[1.2, 0], [2, 55], [2.45, 100], [3, 98], [3.6, 90]],
  lean: [[0, 14], [0.85, 32], [1.5, 48], [1.75, 62], [2, 64], [2.45, 62], [3, 61], [3.8, 56], [4.3, 32], [4.9, 34], [5.4, 26]],
  leansAtLast: 6.1,
  press: { from: 0.85, to: 1.7, easiestRise: 0.5 },
  leansOver: { from: 0.02, to: 0.48 },
  pressingElbows: [1, -0.15, -0.75],
  leadFoot: [[1.5, [1, -0.12, 0.38]], [2, [0.98, -0.02, 0.2]], [2.45, [0.93, 0.06, -0.04]], [2.8, [0.84, 0.42, -0.26]], [3.1, [0.66, 0.63, -0.36]], [3.5, [0.22, 0.255, -0.32]], [4.8, [0.22, 0.255, -0.32]]],
  trailFoot: [[1.5, [1.04, -0.1, 0.2]], [2, [1.06, -0.02, 0.06]], [2.45, [0.98, 0.02, -0.08]], [3.15, [0.96, 0.05, -0.12]], [3.55, [0.86, 0.42, -0.26]], [3.85, [0.66, 0.63, -0.38]], [4.3, [0.32, 0.25, -0.4]], [5.1, [0.32, 0.25, -0.4]]],
  footSettles: 0.35,
  leadRail: 0.12,
  trailRail: -0.28,
  sideRail: 0.04,
  reachesOver: [0, 1.7, 0],
  clearsRail: [0, 2.8, 0],
} as const satisfies Record<string, unknown>;

export const RAIL_GRIP = { radius: 0.048, inward: 0.012, under: 0 } as const;

export type Rail = (along: number) => { readonly out: number; readonly high: number };

export interface BoardingWay {
  readonly rail: Rail;
  readonly side: 1 | -1;
  readonly bottom: Readonly<Record<Side, Vec3>>;
  readonly reach: RowerReach;
}

export interface BoardingMoment {
  readonly stance: Stance;
  readonly load: { readonly share: number; readonly across: number; readonly along: number };
}

const DEGREE = Math.PI / 180;
const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
export const eased = (share: number): number => clamp01(share) ** 2 * (3 - 2 * clamp01(share));

function along<Value>(track: Track<Value>, at: number, slopeOf: (from: Value, to: Value, per: number) => Value, join: (values: readonly Value[], weights: readonly number[]) => Value): Value {
  const last = track.length - 1;
  if (at <= track[0]![0]) return track[0]![1];
  if (at >= track[last]![0]) return track[last]![1];
  const next = track.findIndex(([when]) => when > at);
  const [[from, a], [to, b]] = [track[next - 1]!, track[next]!];
  const span = to - from;
  const slopeAt = (index: number): Value => {
    const [before, after] = [track[Math.max(0, index - 1)]!, track[Math.min(last, index + 1)]!];
    return slopeOf(before[1], after[1], index === 0 || index === last ? 0 : 1 / (after[0] - before[0]));
  };
  const t = (at - from) / span;
  return join([a, slopeAt(next - 1), b, slopeAt(next)], [2 * t ** 3 - 3 * t ** 2 + 1, (t ** 3 - 2 * t ** 2 + t) * span, -2 * t ** 3 + 3 * t ** 2, (t ** 3 - t ** 2) * span]);
}

export const numberAt = (track: Track<number>, at: number): number => along(track, at, (from, to, per) => (to - from) * per, (values, weights) => values.reduce((sum, value, index) => sum + value * weights[index]!, 0));
const placeAt = (track: Track<Vec3>, at: number): Vec3 => along<Vec3>(track, at, (from, to, per) => scale(add(to, scale(from, -1)), per), (values, weights) => values.reduce<Vec3>((sum, value, index) => add(sum, scale(value, weights[index]!)), [0, 0, 0]));

export function railBar(rail: Rail, side: 1 | -1, z: number, thumbToBow: boolean): HeldBar {
  const { out, high } = rail(z);
  return { at: [side * (out - RAIL_GRIP.inward), high - RAIL_GRIP.under, z], thumbward: [0, 0, thumbToBow ? 1 : -1], radius: RAIL_GRIP.radius };
}

interface HandMove {
  readonly leaves: number;
  readonly arrives: number;
  readonly to: HandGoal;
  readonly lift?: Vec3;
  readonly around?: Vec3;
}

export function planAt(first: HandGoal, moves: readonly HandMove[], at: number): HandPlan {
  let from = first;
  for (const { leaves, arrives, to, lift, around } of moves) {
    if (at < arrives) return { from, to, ...(lift && { lift }), ...(around && { around }), share: eased((at - leaves) / (arrives - leaves)) };
    from = to;
  }
  return { from, to: from, share: 1 };
}

export const leadOf = (side: 1 | -1): Side => (side > 0 ? 'R' : 'L');

function standingHips(bottom: BoardingWay['bottom']): Vec3 {
  const { across, bends, highest, lowest } = BOARD_KEYS.hipsInStand;
  const ankles = (bottom.L[1] + bottom.R[1]) / 2;
  const legs = REST_POSE.hipR[1] - LIMB.ankleHeight;
  return [across, Math.max(lowest, Math.min(highest, ankles + legs - bends)), BOARD_KEYS.standsAt];
}

export function paceOfPress(seconds: number, bottom: BoardingWay['bottom']): number {
  const { from, to, easiestRise } = BOARD_KEYS.press;
  if (seconds < from || seconds > to) return 1;
  return Math.min(1, easiestRise / (BOARD_KEYS.hips[0][1][1] - standingHips(bottom)[1] + BOARD_KEYS.hipsInStand.dips));
}

export function boardingAt(seconds: number, { side, bottom, reach, rail }: BoardingWay): BoardingMoment {
  const t = Math.max(0, Math.min(BOARD_KEYS.seconds, seconds));
  const outboard = ([x, y, z]: Vec3): Vec3 => [side * x, y, z];
  const [lead, trail] = [leadOf(side), leadOf(-side as 1 | -1)];
  const stand = standingHips(bottom);
  const dipped: Vec3 = [stand[0], Math.max(BOARD_KEYS.hipsInStand.lowestDip, stand[1] - BOARD_KEYS.hipsInStand.dips), stand[2]];
  const hips = outboard(placeAt([[0, stand], [0.85, dipped], ...BOARD_KEYS.hips, [BOARD_KEYS.seated, reach.hips]], t));
  const turned = numberAt(BOARD_KEYS.facing, t) * DEGREE;
  const facing: Vec3 = [-side * Math.cos(turned), 0, -Math.sin(turned)];
  const { from, to } = BOARD_KEYS.leansOver;
  const lean = numberAt([...BOARD_KEYS.lean, [BOARD_KEYS.leansAtLast, rowerLean(reach)]], t) * Math.max(eased((hips[1] - from) / (to - from)), eased((t - BOARD_KEYS.rides + 0.2) / 0.4));
  const elbows = mix(BOARD_KEYS.pressingElbows, REACHING.elbowPole, eased((t - 1.7) / 0.5));
  const inboard: Vec3 = [-side, -0.25, 0];
  const railed = (z: number, thumbToBow: boolean): HandGoal => ({ holds: { ...railBar(rail, side, BOARD_KEYS.standsAt + z, thumbToBow), lay: inboard } });
  const sideRail = (which: 1 | -1): HandGoal => ({ holds: { ...railBar(rail, which, BOARD_KEYS.sideRail, false), lay: [which, -0.35, 0] } });
  const balance: HandGoal = { free: { fromShoulder: [0.22, -0.24, 0.26], shape: HAND_SHAPES.easy } };
  const hands = {
    [lead]: planAt(railed(BOARD_KEYS.leadRail, false), [{ leaves: 1.62, arrives: 2.3, to: balance }, { leaves: 4.3, arrives: 4.95, to: sideRail(-side as 1 | -1), lift: outboard(BOARD_KEYS.reachesOver) }, { leaves: 5.2, arrives: 6.1, to: { holds: reach.grips[lead] }, lift: outboard(BOARD_KEYS.clearsRail) }], t),
    [trail]: planAt(railed(BOARD_KEYS.trailRail, true), [{ leaves: 3.75, arrives: 4.3, to: balance }, { leaves: 5.1, arrives: 6, to: { holds: reach.grips[trail] } }], t),
  } as Stance['hands'];
  const footOf = (which: Side, track: Track<Vec3>): FootGoal => {
    const braced = bracedFoot(which, reach.heels);
    const from = track[track.length - 1]!;
    const settles = eased((t - from[0]) / BOARD_KEYS.footSettles);
    const stood = bottom[which];
    const lifts = eased((t - BOARD_KEYS.offBottom) / (BOARD_KEYS.rides - BOARD_KEYS.offBottom));
    const flown = outboard(placeAt(track, t));
    const ankle = add(settles > 0 ? mix(flown, braced.ankle, settles) : mix(stood, flown, lifts), [0, 0.05 * Math.sin(Math.PI * settles), 0]);
    const hangs = lifts * (1 - eased((t - track[track.length - 2]![0] + 0.6) / 0.6));
    const flat = normalize([facing[0], -0.55 * (1 - hangs) - 1.5 * hangs, facing[2]]);
    const right: Vec3 = [facing[2], 0, -facing[0]];
    const sideways = which === 'R' ? 1 : -1;
    const knee = normalize(add(add(facing, [0, 0.35, 0]), scale(right, sideways * 0.2)));
    return { ankle, toes: normalize(mix(flat, normalize(braced.toes), settles)), knee: normalize(mix(knee, normalize(braced.knee), settles)) };
  };
  const seated = eased((t - 4.9) / 0.5);
  return {
    stance: { hips, facing, lean, elbows, turn: 0, hipShare: 0.45 - 0.27 * eased((t - 2) / 0.6) + (ROWER.hipShare - 0.18) * seated, headShare: ROWER.headShare, feet: { [lead]: footOf(lead, BOARD_KEYS.leadFoot), [trail]: footOf(trail, BOARD_KEYS.trailFoot) } as Stance['feet'], hands },
    load: { share: eased((t - 0.95) / 0.55), across: side * Math.min(0.7, Math.abs(hips[0])), along: hips[2] },
  };
}
