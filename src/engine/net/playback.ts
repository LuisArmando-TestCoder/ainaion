/** @central Shows a person who is told of only some ten times a second as smoothly as one's own body. What arrives is kept for a moment and shown `behind` seconds late, on its way from one word to the next. Whoever is farther from the last place than a body can get in that time has gone through a door or jumped, and stands there at once. */
import { JOINTS, type BodyPose } from '../body/anatomy.ts';
import { blendedHands } from '../body/hands.ts';
import { distanceBetween, mix, normalize } from '../math/vec3.ts';
import type { Person } from './person-wire.ts';

export const PLAYBACK = { behind: 0.22, keeps: 12, settlesPerSecond: 2, lostBeyond: 0.6, farthestMove: 6 } as const;

interface Told {
  readonly seconds: number;
  readonly person: Person;
}

export interface Playback {
  readonly hear: (seconds: number, person: Person) => void;
  readonly step: (seconds: number) => void;
  readonly shown: () => Person | undefined;
}

function personBetween(from: Person, to: Person, share: number): Person {
  if (from.body !== to.body || distanceBetween(from.pose.pelvis, to.pose.pelvis) > PLAYBACK.farthestMove) return to;
  const between = (a: number, b: number): number => a + (b - a) * share;
  return {
    ...to,
    pose: Object.fromEntries(JOINTS.map((joint) => [joint, mix(from.pose[joint], to.pose[joint], share)])) as BodyPose,
    hands: blendedHands(from.hands, to.hands, share),
    forward: normalize(mix(from.forward, to.forward, share)),
    headTurn: between(from.headTurn, to.headTurn),
    chestSwell: between(from.chestSwell, to.chestSwell),
  };
}

export function createPlayback(): Playback {
  let told: readonly Told[] = [];
  let at = 0;
  return {
    hear: (seconds, person) => {
      const last = told.at(-1);
      if (last && seconds <= last.seconds && last.seconds - seconds < PLAYBACK.lostBeyond) return;
      const isAnew = !last || Math.abs(seconds - last.seconds) > PLAYBACK.lostBeyond;
      if (isAnew) at = seconds;
      told = [...(isAnew ? [] : told), { seconds, person }].slice(-PLAYBACK.keeps);
    },
    step: (seconds) => {
      const last = told.at(-1);
      if (!last) return;
      const late = last.seconds - PLAYBACK.behind - (at + seconds);
      at += seconds + late * (Math.abs(late) > PLAYBACK.lostBeyond ? 1 : 1 - Math.exp(-PLAYBACK.settlesPerSecond * seconds));
      at = Math.min(at, last.seconds);
    },
    shown: () => {
      const next = told.findIndex(({ seconds }) => seconds >= at);
      if (next < 0) return told.at(-1)?.person;
      const [from, to] = [told[next - 1], told[next]!];
      return from ? personBetween(from.person, to.person, (at - from.seconds) / (to.seconds - from.seconds)) : to.person;
    },
  };
}
