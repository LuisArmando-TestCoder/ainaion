/** @central A lens that flies on its own: it hangs in its cradle, flies wherever the hands send it, stays exactly where it is left, and comes home only when it is called. It knows no place: `LensAir` tells it how far a way is clear, where the ground lies and which doorway a step leads through, so it flies on any land, indoors, underground and through portals, and never enters anything solid. The higher it is, the faster it goes. On its way it lays a thread, pulled tight at every corner, and flies home along it, so the way back is as free as the way out was and leads through the same doorways. */
import { add, cross, distanceBetween, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';

export const FLYING_LENS = {
  cruises: 7,
  boosts: 6,
  quickensOver: 30,
  fastest: 900,
  eases: 3.5,
  rests: 0.01,
  room: 0.4,
  ceiling: { radii: 2.8, metres: 24000 },
  tiltsAtMost: 1.5,
  steepest: 3,
  threadAtMost: 70,
  home: { seconds: 4, slowest: 14 },
} as const;

export interface LensAir {
  readonly clearShare: (from: Vec3, to: Vec3) => number;
  readonly groundUnder: (at: Vec3) => number;
  readonly passageOver: (from: Vec3, to: Vec3) => Passage | null;
}

export interface LensHands {
  readonly ahead: number;
  readonly aside: number;
  readonly lift: number;
  readonly boosts: boolean;
  readonly turned: readonly [around: number, up: number];
}

export const LENS_LEFT_ALONE: LensHands = { ahead: 0, aside: 0, lift: 0, boosts: false, turned: [0, 0] };

export interface Cradle {
  readonly at: Vec3;
  readonly looks: Vec3;
}

export interface Knot {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly isBehindDoor: boolean;
}

export interface LensRecord {
  readonly at: Vec3;
  readonly heading: Vec3;
  readonly tilt: number;
  readonly thread: readonly Knot[];
}

export type LensStage = 'docked' | 'out' | 'homing';

export interface FlyingLens {
  readonly stage: () => LensStage;
  readonly at: () => Vec3;
  readonly look: () => Vec3;
  readonly speed: () => number;
  readonly hasCrossed: () => boolean;
  readonly launch: () => void;
  readonly recall: () => void;
  readonly step: (hands: LensHands, seconds: number) => void;
  readonly record: () => LensRecord | undefined;
  readonly resume: (record: LensRecord) => void;
}

const alongTheGround = (way: Vec3, at: Vec3): Vec3 => normalize(tangentPart(way, normalize(at)));
const angleAbout = (up: Vec3, from: Vec3, to: Vec3): number => Math.atan2(dot(up, cross(from, to)), dot(from, to));

export function paceAt(metresUp: number, boosts: boolean): number {
  const { cruises, boosts: times, quickensOver, fastest } = FLYING_LENS;
  return Math.min(fastest, cruises * (1 + Math.max(0, metresUp) / quickensOver) * (boosts ? times : 1));
}

export function createFlyingLens(cradle: Cradle, air: LensAir): FlyingLens {
  let stage: LensStage = 'docked';
  let at = cradle.at;
  let heading = alongTheGround(cradle.looks, cradle.at);
  let tilt = 0;
  let velocity: Vec3 = [0, 0, 0];
  let thread: readonly Knot[] = [];
  let homePace = 0;
  let crossed = false;

  const isClear = (from: Vec3, to: Vec3): boolean => air.clearShare(from, to) === 1;
  const lookNow = (): Vec3 => add(scale(heading, Math.cos(tilt)), scale(normalize(at), Math.sin(tilt)));
  const knot = (isBehindDoor = false): Knot => ({ at, heading, isBehindDoor });
  const inTheCradle = (): void => {
    [stage, at, heading, tilt, velocity, thread] = ['docked', cradle.at, alongTheGround(cradle.looks, cradle.at), 0, [0, 0, 0], []];
  };

  const heldInTheAir = (from: Vec3, to: Vec3): Vec3 => {
    const ground = air.groundUnder(to);
    const { radii, metres } = FLYING_LENS.ceiling;
    const far = length(to);
    const highest = ground + Math.min(ground * radii, metres);
    if (far > highest) return scale(to, highest / far);
    const lowest = ground + FLYING_LENS.room;
    if (far >= lowest) return to;
    const lifted = scale(to, lowest / far);
    if (isClear(to, lifted)) return lifted;
    return length(from) < air.groundUnder(from) + FLYING_LENS.room ? to : from;
  };
  const movedBy = (from: Vec3, step: Vec3): Vec3 => {
    const metres = length(step);
    return metres === 0 ? from : heldInTheAir(from, add(from, scale(step, air.clearShare(from, add(from, step)))));
  };
  const overTheSlope = (from: Vec3, wanted: Vec3, metres: number): Vec3 | undefined => {
    const over = scale(wanted, (air.groundUnder(wanted) + FLYING_LENS.room) / length(wanted));
    const isUphill = length(over) > length(wanted) && distanceBetween(from, over) < metres * FLYING_LENS.steepest;
    return isUphill && isClear(from, over) ? over : undefined;
  };
  const slidBy = (from: Vec3, step: Vec3): Vec3 => {
    const wanted = add(from, step);
    const straight = movedBy(from, step);
    const left = sub(wanted, straight);
    if (length(left) <= length(step) * FLYING_LENS.rests) return straight;
    const over = overTheSlope(from, wanted, length(step));
    if (over) return over;
    const up = normalize(from);
    return [up, heading, cross(heading, up)].reduce((spot, way) => movedBy(spot, scale(way, dot(left, way))), straight);
  };

  const goThrough = (passage: Passage, beyond: Vec3): void => {
    thread = [...thread, knot()];
    velocity = passage.direction(velocity);
    heading = passage.direction(heading);
    at = passage.point(beyond);
    heading = alongTheGround(heading, at);
    thread = [...thread, knot(true)];
    crossed = true;
  };
  const layThread = (before: Knot): void => {
    const last = thread.at(-1)!;
    if (distanceBetween(last.at, at) < FLYING_LENS.threadAtMost && isClear(last.at, at)) return;
    if (distanceBetween(last.at, before.at) > 0) thread = [...thread, before];
  };

  const turnBy = ([around, up]: LensHands['turned']): void => {
    heading = alongTheGround(rotateAround(heading, normalize(at), around), at);
    tilt = Math.max(-FLYING_LENS.tiltsAtMost, Math.min(FLYING_LENS.tiltsAtMost, tilt - up));
  };
  const fly = ({ ahead, aside, lift, boosts }: LensHands, seconds: number): void => {
    const up = normalize(at);
    const asked = add(add(scale(lookNow(), ahead), scale(cross(heading, up), aside)), scale(up, lift));
    const pace = paceAt(length(at) - air.groundUnder(at), boosts) / Math.max(1, length(asked));
    velocity = add(velocity, scale(sub(scale(asked, pace), velocity), 1 - Math.exp(-FLYING_LENS.eases * seconds)));
    if (length(asked) === 0 && length(velocity) < FLYING_LENS.rests) velocity = [0, 0, 0];
    const step = scale(velocity, seconds);
    if (length(step) === 0) return;
    const wanted = add(at, step);
    const passage = air.passageOver(at, wanted);
    if (passage) {
      goThrough(passage, wanted);
      return;
    }
    const before = knot();
    const isAtADoorway = air.passageOver(at, add(wanted, scale(step, FLYING_LENS.room / length(step)))) !== null;
    at = isAtADoorway ? wanted : slidBy(at, step);
    const isHeldBack = distanceBetween(at, wanted) > length(step) * FLYING_LENS.rests;
    if (isHeldBack) velocity = scale(sub(at, before.at), 1 / seconds);
    heading = alongTheGround(heading, at);
    layThread(before);
  };

  const backThroughDoor = (behind: Knot, before: Knot): void => {
    const turn = angleAbout(normalize(behind.at), behind.heading, heading);
    heading = rotateAround(before.heading, normalize(before.at), turn);
    at = before.at;
    crossed = true;
  };
  const flyHome = (seconds: number): void => {
    let metres = homePace * seconds;
    while (metres > 0 && thread.length > 0) {
      const next = thread.at(-1)!;
      const away = distanceBetween(at, next.at);
      if (away > metres) {
        at = add(at, scale(sub(next.at, at), metres / away));
        break;
      }
      metres -= away;
      at = next.at;
      thread = thread.slice(0, -1);
      if (next.isBehindDoor && thread.length > 0) backThroughDoor(next, thread.at(-1)!);
    }
    heading = alongTheGround(heading, at);
    if (thread.length === 0) inTheCradle();
  };
  const threadLeft = (): number => [...thread, knot()].reduce((metres, { at: here, isBehindDoor }, nth, all) => metres + (nth === 0 || isBehindDoor ? 0 : distanceBetween(all[nth - 1]!.at, here)), 0);

  return {
    stage: () => stage,
    at: () => at,
    look: lookNow,
    speed: () => (stage === 'homing' ? homePace : length(velocity)),
    hasCrossed: () => crossed,
    launch: () => {
      if (stage !== 'docked') return;
      stage = 'out';
      thread = [knot()];
    },
    recall: () => {
      if (stage !== 'out') return;
      stage = 'homing';
      homePace = Math.max(FLYING_LENS.home.slowest, threadLeft() / FLYING_LENS.home.seconds);
    },
    step: (hands, seconds) => {
      crossed = false;
      if (stage === 'docked') return;
      turnBy(hands.turned);
      if (stage === 'homing') flyHome(seconds);
      else fly(hands, seconds);
    },
    record: () => (stage === 'docked' ? undefined : { at, heading, tilt, thread }),
    resume: (kept) => {
      if (kept.thread.length === 0) return;
      stage = 'out';
      ({ at, heading, tilt, thread } = kept);
      velocity = [0, 0, 0];
    },
  };
}
