/** @central The moment the pink tree gives its power. A single petal leaves the crown and comes down to the being, stays by it for a breath, and goes ahead to where the first portal opens around it; then it keeps the being company until it walks away. It is a pure function of seconds spent, it runs once, it never takes the being's steps away, and once begun it finishes even if the being walks off. Whoever comes back later is met by the same single petal. */
import { smoothstep } from '../math/smoothstep.ts';

export const REVELATION = {
  beginsWithin: 7,
  greetsWithin: 9,
  partsBeyond: 12,
  choosesAt: 6.5,
  leadsFrom: 7.6,
  grantsAt: 10.8,
  leadsUntil: 12.4,
  dims: [11.5, 17],
  glows: [0, 6],
  slowest: 0.6,
  slows: [0, 4],
  quickens: [10.8, 14],
  whitest: 0.05,
  flashes: 0.7,
  fades: 2.6,
  greetsRate: 0.8,
  greetingGlow: 0.35,
} as const;

export type RevelationStage = 'waiting' | 'giving' | 'given';

export type PetalHeading = 'crown' | 'being' | 'portal';

export interface Revelation {
  readonly stage: () => RevelationStage;
  readonly heading: () => PetalHeading;
  readonly glow: () => number;
  readonly pace: () => number;
  readonly whiteness: () => number;
  readonly step: (metres: number, mayBegin: boolean, seconds: number) => RevelationEvent | undefined;
}

export type RevelationEvent = 'gathering' | 'granted';

const over = ([from, to]: readonly [number, number], spent: number): number => smoothstep(from, to, spent);

export function createRevelation(isGiven: boolean): Revelation {
  let stage: RevelationStage = isGiven ? 'given' : 'waiting';
  let spent = 0;
  let greeting = 0;
  let isMet = false;
  const isGiving = (): boolean => stage === 'giving';
  const greetingGlow = (): number => greeting * REVELATION.greetingGlow;
  return {
    stage: () => stage,
    heading: () => {
      if (!isGiving()) return isMet ? 'being' : 'crown';
      return spent >= REVELATION.leadsFrom && spent < REVELATION.leadsUntil ? 'portal' : 'being';
    },
    glow: () => (isGiving() ? Math.max(greetingGlow(), over(REVELATION.glows, spent) * (1 - over(REVELATION.dims, spent))) : greetingGlow()),
    pace: () => (isGiving() ? 1 - (1 - REVELATION.slowest) * (over(REVELATION.slows, spent) - over(REVELATION.quickens, spent)) : 1),
    whiteness: () => (isGiving() ? REVELATION.whitest * (smoothstep(REVELATION.grantsAt - REVELATION.flashes, REVELATION.grantsAt, spent) - smoothstep(REVELATION.grantsAt, REVELATION.grantsAt + REVELATION.fades, spent)) : 0),
    step: (metres, mayBegin, seconds) => {
      isMet = stage !== 'waiting' && metres < (isMet ? REVELATION.partsBeyond : REVELATION.greetsWithin);
      const isGreeted = isMet && (stage === 'given' || spent > REVELATION.grantsAt);
      greeting += (Number(isGreeted) - greeting) * (1 - Math.exp(-REVELATION.greetsRate * seconds));
      if (stage === 'waiting' && mayBegin && metres < REVELATION.beginsWithin) stage = 'giving';
      if (!isGiving()) return undefined;
      const before = spent;
      spent += seconds;
      const passes = (moment: number): boolean => before < moment && spent >= moment;
      if (spent >= REVELATION.dims[1]) [stage, spent] = ['given', 0];
      if (passes(REVELATION.choosesAt)) return 'gathering';
      return passes(REVELATION.grantsAt) ? 'granted' : undefined;
    },
  };
}
