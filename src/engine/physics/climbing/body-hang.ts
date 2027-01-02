/** @central Whoever climbs, or waits below an edge, as a body that hangs from the hands that still hold. A hand that reaches on or lets go to rest bears nothing, so the weight goes under the other one: that shoulder comes up, the hips swing beneath it, the head comes last, and only then may the hand let go. The free arm hangs along the pull, pushed by the hips and by the skin it climbs. The rules are those of the rigging engine, the numbers those of `PERSON`. */
import type { Roll } from '../../anim/reaching.ts';
import { type Side, sideSign, SIDES } from '../../body/anatomy.ts';
import { clearOf, hungLimb, PERSON, restingTrail, type Sprung, trailed, type Trail, weightAside } from '../../mappings/rigging/index.ts';
import { add, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { HeldSpot } from './limbs.ts';
import { CLIMBING } from './plan.ts';

export interface BodyHang {
  readonly trail: Trail;
  readonly arms: Readonly<Record<Side, Sprung<Vec3>>>;
  readonly frees: Readonly<Record<Side, number>>;
}

export interface HangFelt {
  readonly up: Vec3;
  readonly normal: Vec3;
  readonly aside: Vec3;
  readonly gravity: number;
  readonly quickening: Vec3;
  readonly upright: number;
  readonly spots: Readonly<Record<'handL' | 'handR', Pick<HeldSpot, 'at' | 'share'>>>;
  readonly lets: Side | null;
  readonly hurries?: boolean;
}

const { hangs: HANGS } = PERSON;
const { upright: UPRIGHT, swing: SWING } = CLIMBING;
const FOLLOWS = [HANGS.follows.shoulders, HANGS.follows.hips, HANGS.follows.head];
const STILL: Vec3 = [0, 0, 0];

const toward = (value: number, goal: number, most: number): number => value + Math.max(-most, Math.min(most, goal - value));
const atMost = (push: Vec3, most: number): Vec3 => scale(push, Math.min(1, most / Math.max(length(push), 1e-6)));
const bySide = <Value>(each: (side: Side) => Value): Readonly<Record<Side, Value>> => Object.fromEntries(SIDES.map((side) => [side, each(side)])) as Record<Side, Value>;
const borneBy = ({ share }: Pick<HeldSpot, 'share'>): number => (share >= 1 ? 1 : 1 - Math.sin(Math.PI * share));

export const restingHang = (up: Vec3): BodyHang => ({ trail: restingTrail(FOLLOWS), arms: bySide(() => ({ value: scale(up, -1), speed: STILL })), frees: bySide(() => 0) });

export function stepHang(before: BodyHang, { up, normal, aside, gravity, quickening, upright, spots, lets, hurries = false }: HangFelt, seconds: number): BodyHang {
  const walks = upright > UPRIGHT.freesHands;
  const middle = scale(add(spots.handL.at, spots.handR.at), 0.5);
  const goal = (1 - upright) * weightAside(SIDES.map((side) => ({ aside: dot(sub(spots[`hand${side}`].at, middle), aside), bears: side === lets ? 0 : (1 - before.frees[side]) * borneBy(spots[`hand${side}`]) })));
  const trail = trailed(before.trail, goal, FOLLOWS, seconds);
  const isBorne = Math.abs(trail[0]!.value) >= HANGS.letsGoAt * Math.abs(goal);
  const otherOf = (side: Side): Side => (side === 'L' ? 'R' : 'L');
  const frees = bySide((side) => {
    const isLeaving = walks || (side === lets && before.frees[otherOf(side)] === 0 && (isBorne || before.frees[side] > 0));
    return toward(before.frees[side], isLeaving ? 1 : 0, (walks || hurries ? UPRIGHT.freesPerSecond : HANGS.letsGoPerSecond) * seconds);
  });
  const hipsQuicken = ((trail[1]!.speed - before.trail[1]!.speed) / seconds) * HANGS.under;
  const felt = sub(sub(scale(up, -gravity), atMost(quickening, SWING.mostPush)), scale(aside, hipsQuicken));
  const pull = scale(clearOf(scale(felt, 1 / length(felt)), normal, HANGS.clears), length(felt));
  const arms = bySide((side) => {
    if (frees[side] === 0) return { value: clearOf(scale(up, -1), normal, HANGS.clears), speed: STILL };
    const { value, speed } = before.arms[side];
    const nudge = before.frees[side] === 0 ? add(scale(normal, HANGS.nudged.out), scale(aside, sideSign(side) * HANGS.nudged.aside)) : STILL;
    const swung = hungLimb({ value, speed: add(speed, nudge) }, pull, HANGS.arm, seconds);
    return { ...swung, value: clearOf(swung.value, normal, HANGS.clears / 2) };
  });
  return { trail, arms, frees };
}

export function hipsUnder({ trail }: BodyHang, { ahead, aside }: { readonly ahead: Vec3; readonly aside: Vec3 }): Vec3 {
  const { value } = trail[1]!;
  return add(scale(aside, value * HANGS.under), scale(ahead, -Math.abs(value) * HANGS.sags));
}

export const legsUnder = ({ trail }: BodyHang): number => trail[2]!.value * HANGS.under;

export function rolledBy({ trail }: BodyHang, upright: number): { readonly roll: Roll; readonly opens: number } {
  const clings = 1 - upright;
  const [shoulders, , head] = trail.map(({ value }) => value) as [number, number, number];
  return { roll: { trunk: shoulders * HANGS.rolls * clings, head: head * HANGS.headRolls * clings }, opens: shoulders * HANGS.opens * clings };
}
