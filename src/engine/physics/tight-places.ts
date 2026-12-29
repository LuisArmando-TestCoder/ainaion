/** @central How closely the walls stand about the body. One look a step, by turns to either side and slantwise ahead of it, tells how far the middle of the body is from what is beside it and from what it will be beside in a moment, so a hand can be there before the shoulder is. `squeeze` gives for each side how much that wall asks to be held off, from 0 to 1: a wall within easy reach asks for the hand beside it, and two walls ask together where the way between them is hardly wider than the body. It asks only whether a point is solid, so rock, masonry, a trunk and a parapet are all the same to it. TIGHT_PLACES holds the measures. */
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { standingFrame } from '../anim/dodging.ts';
import { sideSign, SIDES, type Side } from '../body/anatomy.ts';
import { toWorld } from '../body/frames.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, scale, type Vec3 } from '../math/vec3.ts';
import { NEARNESS } from './nearness.ts';
import type { Feeling } from './touching.ts';

export const TIGHT_PLACES = {
  sees: 0.8,
  ahead: Math.PI / 4,
  beside: { within: 0.45, from: 0.62 },
  narrow: { within: 0.75, from: 1.1 },
  settles: { frequency: 1.6, damping: 1, response: 0 },
} as const satisfies Record<string, number | object>;

export type Squeeze = Readonly<Record<Side, number>>;

export interface TightPlaces {
  readonly gaps: readonly number[];
  readonly next: number;
  readonly felt: SecondOrder;
}

const LOOKS = SIDES.flatMap((side) => [0, TIGHT_PLACES.ahead].map((angle) => ({ side, angle })));

export const OPEN_ROUND: TightPlaces = { gaps: LOOKS.map(() => Infinity), next: 0, felt: settleAt([0, 0, 0]) };

const gapOn = (side: Side, gaps: readonly number[]): number => Math.min(...gaps.filter((_, index) => LOOKS[index]!.side === side));

export function squeezeOf(gaps: Readonly<Record<Side, number>>): Squeeze {
  const { beside, narrow } = TIGHT_PLACES;
  const together = 1 - smoothstep(narrow.within, narrow.from, gaps.L + gaps.R);
  const on = (side: Side): number => Math.max(together, 1 - smoothstep(beside.within, beside.from, gaps[side]));
  return { L: on('L'), R: on('R') };
}

export function feltRound({ gaps, next, felt }: TightPlaces, { walker, feel, seconds }: Pick<Feeling, 'walker' | 'feel' | 'seconds'>): TightPlaces {
  const { side, angle } = LOOKS[next]!;
  const frame = standingFrame(walker.position, walker.forward);
  const from = add(walker.position, scale(frame.up, NEARNESS.height));
  const toward: Vec3 = [sideSign(side) * Math.cos(angle), 0, Math.sin(angle)];
  const gap = feel(from, toWorld(frame, toward), TIGHT_PLACES.sees)?.gap ?? Infinity;
  const seen = gaps.map((before, index) => (index === next ? gap * Math.cos(angle) : before));
  const { L, R } = squeezeOf({ L: gapOn('L', seen), R: gapOn('R', seen) });
  return { gaps: seen, next: (next + 1) % LOOKS.length, felt: stepSecondOrder(felt, TIGHT_PLACES.settles satisfies Motion, [L, R, 0], seconds) };
}

export const squeezeFelt = ({ felt }: TightPlaces): Squeeze => ({ L: felt.value[0], R: felt.value[1] });
