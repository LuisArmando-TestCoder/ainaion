/** @central Lying down on a bed, lying there and getting up again, as one stance with one number, `share`: 0 sits on the edge as sitting.ts leaves it, 1 lies on the back with the head on the pillow. It is written in the bed's own space: the floor beneath its middle is the origin, y up, z from the pillow to the feet. The hands go back to prop the trunk, the legs rise over the edge and swing in together while the hips slide to the middle of the lane, and then the trunk sinks down and the hands come to rest on the belly. The same way back, so getting up can begin at any moment. */
import { sideSign, type Side } from '../body/anatomy.ts';
import { HAND_SHAPES } from '../body/hands.ts';
import { add, mix, rotateAround, type Vec3 } from '../math/vec3.ts';
import { type FootGoal, type HandGoal, shoulderOf, type Stance } from './reaching.ts';
import { type SeatedBody, ledDown, type SeatSize, sittingStance } from './sitting.ts';

export const LYING = {
  hipsOver: 0.115,
  hipsFromHead: 1.12,
  lean: -84,
  headShare: 0.86,
  hipShare: 1,
  feet: { apart: 0.085, over: 0.085, out: 0.742, toes: [0.28, 0.82, 0.5], knee: [0.12, 1, 0.05] },
  swings: { legsRise: [0, 0.42], over: 0.3, turns: [0.16, 0.8], slides: [0.2, 0.85], leansBack: [0, 0.5], halfway: -34, sinks: [0.45, 1] },
  hands: { prop: [0.17, -0.34, -0.09], props: [0.04, 0.4], rest: [0.01, 0.055, 0.3], rests: [0.5, 1] },
  trunkLong: 0.5,
  breathes: { every: 5.6, leans: 0.5 },
} as const;

export interface Lane {
  readonly side: 1 | -1;
  readonly edge: number;
  readonly across: number;
  readonly along: number;
}

const QUARTER = Math.PI / 2;
const UP: Vec3 = [0, 1, 0];

const smooth = (value: number, [from, to]: readonly [number, number]): number => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const between = (from: number, to: number, share: number): number => from + (to - from) * share;

export interface Reclining {
  readonly trunk: number;
  readonly heels: number;
}

const DEGREE = Math.PI / 180;

const leansAt = (share: number, from: number): number => between(between(from, LYING.swings.halfway, smooth(share, LYING.swings.leansBack)), LYING.lean, smooth(share, LYING.swings.sinks));
const heelsLaid = LYING.feet.over - LYING.hipsOver;

const heelsAt = (share: number, stood: number): number => between(between(stood, LYING.swings.over - 0.1, smooth(share, LYING.swings.legsRise)), heelsLaid, smooth(share, LYING.swings.sinks)) - heelsLaid;

export const isSinking = (share: number): boolean => share > LYING.swings.sinks[0];

export function ledBack(share: number, seat: SeatSize, seated: SeatedBody = ledDown(1, seat)): Reclining {
  const { lean, hips, feet } = sittingStance(1, seat, 0, seated);
  return { trunk: (leansAt(share, lean) - LYING.lean) * DEGREE * LYING.trunkLong, heels: heelsAt(share, feet.L.ankle[1] - hips[1]) };
}

export function lyingStance(share: number, seat: SeatSize, { side, edge, across, along }: Lane, seconds = 0, seated: SeatedBody = ledDown(1, seat), borne: Reclining = ledBack(share, seat, seated)): Stance {
  const { swings, feet, hands, breathes } = LYING;
  const sits = sittingStance(1, seat, 0, seated);
  const turned = side * QUARTER * (1 - smooth(share, swings.turns));
  const faced = (way: Vec3): Vec3 => rotateAround(way, UP, turned);
  const slid = smooth(share, swings.slides);
  const hips: Vec3 = [between(side * (edge + sits.hips[2]), across, slid), between(sits.hips[1], seat.tall + LYING.hipsOver, slid) + 0.03 * Math.sin(Math.PI * slid), along];
  const sinks = smooth(share, swings.sinks);
  const breath = Math.sin((2 * Math.PI * seconds) / breathes.every) * breathes.leans * sinks;
  const lean = LYING.lean + borne.trunk / LYING.trunkLong / DEGREE + breath;
  const trunk = { hips, facing: faced([0, 0, 1]), lean, turn: 0, hipShare: between(sits.hipShare, LYING.hipShare, smooth(share, swings.legsRise)), headShare: between(sits.headShare, LYING.headShare, sinks), nod: (sits.nod ?? 0) * (1 - smooth(share, swings.leansBack)) };
  const rises = smooth(share, swings.legsRise);
  const settles = smooth(share, swings.sinks);

  const foot = (limb: Side): FootGoal => {
    const out = sideSign(limb);
    const { ankle, toes, knee } = sits.feet[limb];
    const stood: Vec3 = [ankle[0], ankle[1] - hips[1], ankle[2] - sits.hips[2]];
    const raised: Vec3 = [out * feet.apart, swings.over - 0.1, 0.62];
    const laid: Vec3 = [out * feet.apart, heelsLaid, feet.out];
    const from = add(mix(stood, raised, rises), [0, 0, 0.16 * Math.sin(Math.PI * rises)]);
    const [x, , z] = mix(from, laid, settles);
    return {
      ankle: add(hips, faced([x, heelsLaid + borne.heels, z])),
      toes: faced(mix(toes, [out * feet.toes[0], feet.toes[1], feet.toes[2]], rises)),
      knee: faced(mix(knee, [out * feet.knee[0], feet.knee[1], feet.knee[2]], rises)),
    };
  };

  const hand = (limb: Side): Stance['hands'][Side] => {
    const lap = sits.hands[limb].to;
    const lies = 'free' in lap ? lap.free.fromShoulder : hands.rest;
    const fromShoulder = mix(mix(lies, hands.prop, smooth(share, hands.props)), hands.rest, smooth(share, hands.rests));
    const shoulder = shoulderOf(trunk, limb);
    const bed = seat.tall + 0.09 - shoulder[1];
    const isOverBed = smooth(share, hands.props);
    const goal: HandGoal = { free: { fromShoulder: [fromShoulder[0], between(fromShoulder[1], Math.max(fromShoulder[1], bed), isOverBed), fromShoulder[2]], shape: HAND_SHAPES.easy } };
    return { from: goal, to: goal, share: 1 };
  };
  return { ...trunk, feet: { L: foot('L'), R: foot('R') }, hands: { L: hand('L'), R: hand('R') } };
}
