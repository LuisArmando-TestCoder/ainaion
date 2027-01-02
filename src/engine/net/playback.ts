/** @central Shows a person who is told of only some twenty times a second as smoothly as one's own body. What arrives is kept for a moment and shown a little late, on its way from one word to the next. How late is learned from the line itself: about one word on a steady line, and more on one whose words come unevenly. Whoever is farther from the last place than a body can get in that time has jumped and stands there at once, unless a gate leads from the one place to the other: then the step goes on through it without a break, and the body is shown on the side where its middle is. `toCome` tells the places that were heard already and not shown yet, so nothing is taken away that somebody is about to be seen in. */
import { JOINTS, type BodyPose } from '../body/anatomy.ts';
import { blendedHands } from '../body/hands.ts';
import { poseBetween } from '../math/pose.ts';
import { distanceBetween, length, mix, normalize, type Vec3 } from '../math/vec3.ts';
import type { SharedBoard, Turn } from './belongings-wire.ts';
import { carriedPerson, type GatesAt, NO_GATES } from './gates.ts';
import type { Person, Told } from './person-wire.ts';
import type { Vessel } from './vessel-wire.ts';

export const PLAYBACK = { behind: { least: 0.06, most: 0.5, perGap: 1.2, perSway: 3 }, learns: 0.1, startsWithGap: 0.1, keeps: 16, settlesPerSecond: 2, lostBeyond: 0.6, farthestMove: 6, vesselMoves: { slack: 40, seconds: 1 } } as const;

export interface Playback {
  readonly hear: (told: Told) => void;
  readonly step: (seconds: number) => void;
  readonly shown: () => Person | undefined;
  readonly behind: () => number;
  readonly toCome: () => readonly Vec3[];
}

interface Pace {
  readonly travels: number;
  readonly gap: number;
  readonly sway: number;
}

const learned = (known: number, now: number): number => known + (now - known) * PLAYBACK.learns;

const pacedBy = ({ travels, gap, sway }: Pace, took: number, since: number): Pace => ({ travels: learned(travels, took), gap: learned(gap, since), sway: learned(sway, Math.abs(took - travels)) });

function lateness({ gap, sway }: Pace): number {
  const { least, most, perGap, perSway } = PLAYBACK.behind;
  return Math.max(least, Math.min(most, gap * perGap + sway * perSway));
}

function vesselBetween(from: Vessel | undefined, to: Vessel | undefined, share: number): Vessel | undefined {
  if (!from || !to || from.frame !== to.frame) return to;
  const { slack, seconds } = PLAYBACK.vesselMoves;
  if (distanceBetween(from.at, to.at) > slack + Math.max(length(from.velocity), length(to.velocity)) * seconds) return to;
  const between = (a: number, b: number): number => a + (b - a) * share;
  const { at, turn } = poseBetween({ at: from.at, turn: from.turn, size: 1 }, { at: to.at, turn: to.turn, size: 1 }, share);
  return { ...to, at, turn, velocity: mix(from.velocity, to.velocity, share), spool: between(from.spool, to.spool), throttle: between(from.throttle, to.throttle), boost: between(from.boost, to.boost), leap: between(from.leap, to.leap), legs: between(from.legs, to.legs) };
}

function boardBetween(from: SharedBoard | undefined, to: SharedBoard | undefined, share: number): SharedBoard | undefined {
  if (!from || !to) return to;
  const sign = Math.sign(from.turn.reduce((sum, part, index) => sum + part * to.turn[index]!, 0)) || 1;
  return { at: mix(from.at, to.at, share), turn: to.turn.map((part, index) => from.turn[index]! * sign * (1 - share) + part * share) as unknown as Turn };
}

function bodyBetween(from: Person, to: Person, share: number): Person {
  const between = (a: number, b: number): number => a + (b - a) * share;
  return {
    ...to,
    pose: Object.fromEntries(JOINTS.map((joint) => [joint, mix(from.pose[joint], to.pose[joint], share)])) as BodyPose,
    hands: blendedHands(from.hands, to.hands, share),
    forward: normalize(mix(from.forward, to.forward, share)),
    headTurn: between(from.headTurn, to.headTurn),
    chestSwell: between(from.chestSwell, to.chestSwell),
    board: boardBetween(from.board, to.board, share),
  };
}

const isOneMove = (from: Vec3, to: Vec3): boolean => distanceBetween(from, to) <= PLAYBACK.farthestMove;

function movedBody(from: Person, to: Person, share: number, gatesAt: GatesAt): Person {
  if (from.body !== to.body) return to;
  const [start, end] = [from.pose.pelvis, to.pose.pelvis];
  if (isOneMove(start, end)) return from.frame === to.frame ? bodyBetween(from, to, share) : to;
  const gate = gatesAt(start).find(({ there }) => isOneMove(there.point(start), end));
  if (!gate) return to;
  const moved = bodyBetween(carriedPerson(from, gate.there), to, share);
  return gate.isThere(moved.pose.pelvis) ? moved : carriedPerson(moved, gate.back);
}

const personBetween = (from: Person, to: Person, share: number, gatesAt: GatesAt): Person => ({ ...movedBody(from, to, share, gatesAt), vessel: vesselBetween(from.vessel, to.vessel, share) });

export function createPlayback(gatesAt: GatesAt = NO_GATES): Playback {
  let told: readonly Told[] = [];
  let now = 0;
  let at = 0;
  let pace: Pace = { travels: 0, gap: PLAYBACK.startsWithGap, sway: 0 };
  return {
    hear: (word) => {
      const last = told.at(-1);
      const since = last ? word.seconds - last.seconds : Infinity;
      if (since <= 0 && since > -PLAYBACK.lostBeyond) return;
      const isAnew = Math.abs(since) > PLAYBACK.lostBeyond;
      const took = now - word.seconds;
      pace = isAnew ? { travels: took, gap: PLAYBACK.startsWithGap, sway: 0 } : pacedBy(pace, took, since);
      if (isAnew) at = word.seconds;
      told = [...(isAnew ? [] : told), word].slice(-PLAYBACK.keeps);
    },
    step: (seconds) => {
      now += seconds;
      const last = told.at(-1);
      if (!last) return;
      const late = now - pace.travels - lateness(pace) - (at + seconds);
      at += seconds + late * (Math.abs(late) > PLAYBACK.lostBeyond ? 1 : 1 - Math.exp(-PLAYBACK.settlesPerSecond * seconds));
      at = Math.min(at, last.seconds);
    },
    shown: () => {
      const next = told.findIndex(({ seconds }) => seconds >= at);
      if (next < 0) return told.at(-1)?.person;
      const [from, to] = [told[next - 1], told[next]!];
      return from ? personBetween(from.person, to.person, (at - from.seconds) / (to.seconds - from.seconds), gatesAt) : to.person;
    },
    behind: () => Math.max(0, (told.at(-1)?.seconds ?? at) - at),
    toCome: () => told.filter(({ seconds }) => seconds > at).map(({ person }) => person.pose.pelvis),
  };
}
