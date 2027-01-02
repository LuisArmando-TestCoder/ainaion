/** @central Sitting down, sitting and getting up as one stance with one number, `share`: 0 stands before the seat with the back to it, 1 sits. It is written in the seat's own space: the floor beneath the middle of the seat is the origin, y up, z the way one looks. On a bench the feet never move: the hips go back and down while the trunk bows to keep its weight over them, then it straightens and the hands come to rest on the thighs. At a cushion the being stands behind it, steps onto it one foot after the other, and kneels down onto its heels. */
import { LIMB, REST_POSE, sideSign, type Side } from '../body/anatomy.ts';
import { HAND_SHAPES } from '../body/hands.ts';
import { add, mix, scale, sub, type Vec3 } from '../math/vec3.ts';
import { type FootGoal, type HandGoal, shoulderOf, type Stance } from './reaching.ts';

export const SITTING = {
  hipsOver: 0.112,
  hipsAt: 0.02,
  heelsBefore: 0.16,
  heelSpread: 0.115,
  bows: { bench: 48, low: 16 },
  letsGo: { bowed: 0.5, down: 0.72, slides: 0.56, hipsBehind: 0.15, handsFrom: 0.12 },
  limp: { slumps: 4, nods: 7, kneesFall: 0.12 },
  leans: { bench: 5, low: 3 },
  hipShare: 0.35,
  headShare: 0.3,
  reclines: { from: 14, to: 40, hipShare: 1, headShare: 1 },
  kneels: {
    standsBehind: 0.08,
    stepsTo: -0.06,
    steps: { L: [0, 0.3], R: [0.2, 0.5] },
    lift: 0.09,
    toesClear: 0.1,
    from: 0.42,
    hips: { over: 0.295, at: -0.04 },
    ankle: { over: 0.062, at: -0.12, apart: 0.075 },
    toes: [0, -0.24, -1],
    knee: [0.12, -0.3, 1],
  },
  handsRest: { from: 0.45, along: 0.22, over: 0.075, apart: 0.1 },
  handsRestLow: { along: 0.16, over: 0.07, apart: 0.1 },
  breathes: { every: 5.2, leans: 0.7 },
} as const;

export interface SeatSize {
  readonly tall: number;
  readonly deep: number;
  readonly isLow: boolean;
  readonly leans?: number;
}

export const isReclined = ({ leans = 0 }: Pick<SeatSize, 'leans'>): boolean => leans > SITTING.reclines.from;

const TURN = 2 * Math.PI;
const AHEAD: Vec3 = [0, 0, 1];
const FLAT_FOOT: Vec3 = [0, REST_POSE.toeR[1] - REST_POSE.ankleR[1], REST_POSE.toeR[2] - REST_POSE.ankleR[2]];
const ANKLE_BEHIND = REST_POSE.ankleR[2];

const smooth = (value: number, from = 0, to = 1): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const heelsAt = ({ deep, isLow }: SeatSize): number => (isLow ? -deep - SITTING.kneels.standsBehind : deep + SITTING.heelsBefore);

export const standsBy = (seat: SeatSize): number => heelsAt(seat) - ANKLE_BEHIND;

function footAt(side: Side, share: number, seat: SeatSize): FootGoal {
  const out = sideSign(side);
  const stood: FootGoal = { ankle: [out * SITTING.heelSpread, LIMB.ankleHeight, heelsAt(seat)], toes: add(FLAT_FOOT, [out * 0.03, 0, 0]), knee: [out * 0.12, 0.1, 1] };
  if (!seat.isLow) return stood;
  const { steps, stepsTo, lift, toesClear, from, ankle, toes, knee } = SITTING.kneels;
  const stepped = smooth(share, steps[side][0], steps[side][1]);
  const kneels = smooth(share, from, 1);
  const onSeat: Vec3 = [stood.ankle[0], seat.tall + LIMB.ankleHeight, stepsTo];
  const kneeling: Vec3 = [out * ankle.apart, seat.tall + ankle.over, ankle.at];
  const stepping = add(mix(stood.ankle, onSeat, stepped), [0, lift * Math.sin(Math.PI * stepped), 0]);
  return { ankle: add(mix(stepping, kneeling, kneels), [0, toesClear * Math.sin(Math.PI * kneels), 0]), toes: mix(FLAT_FOOT, scale(toes, LIMB.foot), kneels), knee: mix(stood.knee, [out * knee[0], knee[1], knee[2]], kneels) };
}

const bowOf = (share: number, { isLow }: Pick<SeatSize, 'isLow'>): number => {
  const { letsGo, bows } = SITTING;
  return isLow ? bows.low * Math.sin(Math.PI * smooth(share)) ** 1.2 : bows.bench * smooth(share, 0, letsGo.bowed) * (1 - smooth(share, letsGo.slides, 1));
};

function hipsAt(share: number, seat: SeatSize): readonly [up: number, ahead: number] {
  const { hipsOver, hipsAt: rests, kneels, letsGo } = SITTING;
  const stands = REST_POSE.hipR[1] - 0.012;
  const from = standsBy(seat) + REST_POSE.hipR[2];
  if (!seat.isLow) {
    const balanced = heelsAt(seat) - letsGo.hipsBehind;
    const back = from + (balanced - from) * smooth(share, 0, letsGo.bowed);
    return [stands + (seat.tall + hipsOver - stands) * smooth(share, 0.06, letsGo.down), back + (rests - back) * smooth(share, letsGo.slides, 1)];
  }
  const over = stands + seat.tall * smooth(share, 0.05, 0.4) - 0.03 * smooth(share, 0, 0.1);
  return [over + (seat.tall + kneels.hips.over - over) * smooth(share, kneels.from, 1), from + (kneels.hips.at - from) * smooth(share, 0, 0.55)];
}

export interface SeatedBody {
  readonly hips: number;
  readonly back: number;
  readonly lean: number;
  readonly hands: number;
  readonly nod: number;
  readonly limp: number;
}

const restsAt = ({ isLow, tall }: SeatSize): number => tall + (isLow ? SITTING.kneels.hips.over : SITTING.hipsOver);
const layHands = (share: number): number => smooth(share, SITTING.handsRest.from, 1);

export function ledDown(share: number, seat: SeatSize): SeatedBody {
  const [up, back] = hipsAt(share, seat);
  const lean = bowOf(share, seat) + (SITTING.leans[seat.isLow ? 'low' : 'bench'] - (seat.leans ?? 0)) * smooth(share, 0.08, 1);
  return { hips: up - restsAt(seat), back, lean, hands: SITTING.letsGo.handsFrom * (1 - layHands(share)), nod: 0, limp: 0 };
}

export function sittingStance(share: number, seat: SeatSize, seconds = 0, borne: SeatedBody = ledDown(share, seat)): Stance {
  const { handsRest, handsRestLow, breathes, reclines, limp } = SITTING;
  const down = smooth(share, 0.08, 1);
  const hips: Vec3 = [0, restsAt(seat) + borne.hips, borne.back];
  const reclined = down * smooth(seat.leans ?? 0, reclines.from, reclines.to);
  const sags = borne.limp * (1 - reclined);
  const breath = Math.sin((TURN * seconds) / breathes.every) * breathes.leans * down;
  const trunk = { hips, facing: AHEAD, lean: borne.lean + limp.slumps * sags + breath, turn: 0, hipShare: SITTING.hipShare + (reclines.hipShare - SITTING.hipShare) * reclined, headShare: SITTING.headShare + (reclines.headShare - SITTING.headShare) * reclined, nod: borne.nod + limp.nods * sags };
  const hand = (side: Side): Stance['hands'][Side] => {
    const out = sideSign(side);
    const shoulder = shoulderOf(trunk, side);
    const hangs = sub(REST_POSE[`wrist${side}`], REST_POSE[`shoulder${side}`]);
    const rest = seat.isLow ? handsRestLow : handsRest;
    const lap = sub([out * rest.apart, hips[1] + rest.over, hips[2] + rest.along], shoulder);
    const goal = (from: Vec3): HandGoal => ({ free: { fromShoulder: [from[0] * out, from[1], from[2]], shape: HAND_SHAPES.easy } });
    const at = goal(add(mix(hangs, lap, layHands(share)), [0, borne.hands - ledDown(share, seat).hands, 0]));
    return { from: at, to: at, share: 1 };
  };
  const foot = (side: Side): FootGoal => {
    const { ankle, toes, knee } = footAt(side, share, seat);
    return { ankle, toes, knee: seat.isLow ? knee : add(knee, [sideSign(side) * limp.kneesFall * sags, 0, 0]) };
  };
  return { ...trunk, feet: { L: foot('L'), R: foot('R') }, hands: { L: hand('L'), R: hand('R') } };
}
