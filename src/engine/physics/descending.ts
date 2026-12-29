/** @central Going down where it is steep, as a careful person does. The ground says how steep the way is, and only where it falls evenly: a stair or an edge is not a slope and is taken facing it. The steeper it is, the more the hips drop over bent knees, the feet part, and the body turns its side to the hill while it goes on where it is sent, so that one hand comes to lie on the uphill side, where bracing.ts can use it. Until a hand has hold of something both arms open and balance him. He looks at the ground a little way ahead, and neck and trunk share that look. Which side goes first is settled once, by where a wall or higher ground stands and by which hand is free, and kept for as long as the descent lasts. Everything moves on springs. It asks only how high the ground is, so it knows neither hill nor stair by name. CAREFUL_DESCENT holds the measures of a grown person; `createDescending` takes any others. */
import { runEffort, type Carriage, SQUARE_ON } from '../anim/gait.ts';
import { standingFrame } from '../anim/dodging.ts';
import { armOf } from '../anim/holding.ts';
import { settleAt, stepSecondOrder, type Motion, type SecondOrder } from '../anim/second-order.ts';
import { SIDES, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { armTurns, mixedTurns, withArm, type ArmTurns } from '../body/arm-joints.ts';
import { palmDrawn } from '../body/skinning.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, length, normalize, rotateAround, scale, sub } from '../math/vec3.ts';
import type { Ground, WalkerState } from './walker.ts';

const DEGREE = Math.PI / 180;
const OPEN_ARM: ArmTurns = { ahead: 0.1, out: 1.05, inward: 0.1, bend: 0.4, palmDown: 0.5, toPalm: -0.25, toThumb: 0 };

export const CAREFUL_DESCENT = {
  feels: { from: -0.25, to: 1.2, every: 0.12, asksFrom: 0.2 },
  even: { counts: 0.4, from: 0.55, full: 0.8 },
  careful: { from: 20 * DEGREE, full: 45 * DEGREE },
  uprights: { from: 6 * DEGREE, full: 22 * DEGREE },
  turns: { from: 28 * DEGREE, full: 48 * DEGREE, most: 62 * DEGREE },
  slants: { from: 36 * DEGREE, full: 52 * DEGREE, most: 24 * DEGREE },
  opens: { from: 18 * DEGREE, full: 34 * DEGREE, arm: OPEN_ARM },
  sinks: 0.12,
  widens: 0.15,
  stoops: 0.2,
  running: { eases: 0.7 },
  looks: { ahead: 1.5, eyes: 1.5, eyesTake: 25 * DEGREE, neck: 32 * DEGREE },
  sides: { apart: 0.6, freeHand: 0.35, changesPast: 0.5, changesAfter: 0.8, isOver: 0.02 },
  moves: { frequency: 0.55, damping: 1, response: 0 },
  opening: { frequency: 0.5, damping: 1, response: 0 },
} as const satisfies Record<string, number | Motion | object>;

export type DescentMeasures = Loosened<typeof CAREFUL_DESCENT>;

export interface DescentAround {
  readonly ground: Pick<Ground, 'under'>;
  readonly isAble: boolean;
  readonly busy: Readonly<Record<Side, number>>;
}

export interface Descending {
  readonly step: (walker: WalkerState, around: DescentAround, seconds: number) => Carriage;
  readonly hold: (pose: BodyPose, walker: WalkerState, busy: DescentAround['busy']) => BodyPose;
  readonly letGo: () => void;
  readonly keep: () => Restore;
}

interface State {
  readonly stance: SecondOrder;
  readonly reach: SecondOrder;
  readonly side: Side | null;
  readonly opposedFor: number;
}

const EVEN_GROUND: State = { stance: settleAt([0, 0, 0]), reach: settleAt([0, 0, 0]), side: null, opposedFor: 0 };
const share = ({ from, full }: { readonly from: number; readonly full: number }, value: number): number => smoothstep(from, full, value);

export function steepnessAhead({ position, forward }: Pick<WalkerState, 'position' | 'forward'>, ground: DescentAround['ground'], { feels, even }: DescentMeasures = CAREFUL_DESCENT): number {
  const count = Math.round((feels.to - feels.from) / feels.every);
  const heights = Array.from({ length: count + 1 }, (_, index) => ground.under(normalize(add(position, scale(forward, feels.from + index * feels.every)))).radius);
  const drop = (heights[0]! - heights[count]!) / count;
  if (drop <= 0) return 0;
  const falling = heights.slice(1).filter((height, index) => heights[index]! - height > even.counts * drop).length / count;
  return Math.atan(drop / feels.every) * share(even, falling);
}

export function createDescending(measures: DescentMeasures = CAREFUL_DESCENT): Descending {
  let state = EVEN_GROUND;

  const asksForSide = ({ position, forward }: WalkerState, { ground, busy }: DescentAround): number => {
    const { apart, freeHand } = measures.sides;
    const { right } = standingFrame(position, forward);
    const heightAt = (metres: number): number => ground.under(normalize(add(position, scale(right, metres)))).radius;
    return (heightAt(apart) - heightAt(-apart)) / (2 * apart) + freeHand * (busy.L - busy.R);
  };

  const sideNext = (walker: WalkerState, around: DescentAround, seconds: number): Pick<State, 'side' | 'opposedFor'> => {
    const asks = asksForSide(walker, around);
    const wanted: Side = asks < 0 ? 'L' : 'R';
    if (state.side === null) return { side: wanted, opposedFor: 0 };
    const isOpposed = wanted !== state.side && Math.abs(asks) > measures.sides.changesPast;
    const opposedFor = isOpposed ? state.opposedFor + seconds : 0;
    return opposedFor > measures.sides.changesAfter ? { side: wanted, opposedFor: 0 } : { side: state.side, opposedFor };
  };

  const neckBends = (): number => {
    const { looks } = measures;
    const steepness = state.reach.value[1];
    const down = Math.atan2(looks.eyes + looks.ahead * Math.tan(steepness), looks.ahead) - looks.eyesTake;
    return state.reach.value[2] * Math.max(0, Math.min(looks.neck, down));
  };

  const opened = (pose: BodyPose, side: Side, busy: number): BodyPose => {
    const opens = state.reach.value[0] * (1 - busy);
    if (opens <= 0) return pose;
    const own = armTurns(pose, side, palmDrawn(pose, side));
    return withArm(pose, side, armOf(pose, side, mixedTurns(own, measures.opens.arm, Math.min(1, opens))));
  };

  return {
    step: (walker, around, seconds) => {
      const { feels, careful, turns, opens, running, moves, opening, sides, sinks, widens, stoops, slants, uprights } = measures;
      const mayFall = around.isAble && (walker.slope < -feels.asksFrom || state.side !== null) && walker.speed >= 0;
      const steepness = mayFall ? steepnessAhead(walker, around.ground, measures) : 0;
      const calm = 1 - running.eases * runEffort(walker.speed);
      const care = share(careful, steepness) * calm;
      const isDescending = care > 0 || state.stance.value[1] > sides.isOver;
      const chosen = isDescending ? sideNext(walker, around, seconds) : { side: null, opposedFor: 0 };
      const towardTheHill = chosen.side === null ? 0 : sideSign(chosen.side) * calm;
      const turned = towardTheHill * turns.most * share(turns, steepness);
      const slanted = towardTheHill * slants.most * share(slants, steepness);
      state = {
        ...chosen,
        stance: stepSecondOrder(state.stance, moves, [turned, care, slanted], seconds),
        reach: stepSecondOrder(state.reach, opening, [share(opens, steepness) * calm, steepness, care], seconds),
      };
      const [faces, cares, aslant] = state.stance.value;
      const upright = share(uprights, state.reach.value[1]) * calm;
      return upright < 1e-4 && cares < 1e-4 && Math.abs(faces) < 1e-4 ? SQUARE_ON : { turned: faces, sunk: sinks * cares, wide: widens * cares, stoop: stoops * cares, aslant, upright };
    },
    hold: (pose, walker, busy) => {
      if (length(state.reach.value) < 1e-4) return pose;
      const { right } = standingFrame(walker.position, walker.forward);
      const looking: BodyPose = { ...pose, head: add(pose.neck, rotateAround(sub(pose.head, pose.neck), right, neckBends())) };
      return SIDES.reduce((body, side) => opened(body, side, busy[side]), looking);
    },
    letGo: () => {
      state = EVEN_GROUND;
    },
    keep: () => {
      const kept = state;
      return () => {
        state = kept;
      };
    },
  };
}
