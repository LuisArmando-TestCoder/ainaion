/** @central The moment the pink tree gives its power. Petals leave the crown, circle the being, and gather into the outline of an arch; when the arch is whole the power is granted, and the petals go home. It is a pure function of seconds spent, it runs once, it never takes the being's steps away, and once begun it finishes even if the being walks off. Whoever comes back later is greeted by a few petals. */
import { smoothstep } from '../math/smoothstep.ts';

export const REVELATION = {
  beginsWithin: 7,
  greetsWithin: 9,
  loosens: [0, 5],
  gathers: [6.5, 10.5],
  grantsAt: 10.8,
  returns: [11.5, 17],
  glows: [0, 6],
  slowest: 0.6,
  slows: [0, 4],
  quickens: [10.8, 14],
  whitest: 0.05,
  flashes: 0.7,
  fades: 2.6,
  greeting: 0.4,
  greetsRate: 0.8,
  greetingGlow: 0.35,
} as const;

export type RevelationStage = 'waiting' | 'giving' | 'given';

export interface Gift {
  readonly orbit: number;
  readonly arch: number;
  readonly glow: number;
}

export interface Revelation {
  readonly stage: () => RevelationStage;
  readonly gift: () => Gift;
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
  const isGiving = (): boolean => stage === 'giving';
  const home = (): number => 1 - over(REVELATION.returns, spent);
  return {
    stage: () => stage,
    gift: () => {
      if (!isGiving()) return { orbit: greeting * REVELATION.greeting, arch: 0, glow: greeting * REVELATION.greetingGlow };
      return { orbit: over(REVELATION.loosens, spent) * home(), arch: over(REVELATION.gathers, spent) * home(), glow: over(REVELATION.glows, spent) * home() };
    },
    pace: () => (isGiving() ? 1 - (1 - REVELATION.slowest) * (over(REVELATION.slows, spent) - over(REVELATION.quickens, spent)) : 1),
    whiteness: () => (isGiving() ? REVELATION.whitest * (smoothstep(REVELATION.grantsAt - REVELATION.flashes, REVELATION.grantsAt, spent) - smoothstep(REVELATION.grantsAt, REVELATION.grantsAt + REVELATION.fades, spent)) : 0),
    step: (metres, mayBegin, seconds) => {
      const isGreeted = stage === 'given' && metres < REVELATION.greetsWithin;
      greeting += (Number(isGreeted) - greeting) * (1 - Math.exp(-REVELATION.greetsRate * seconds));
      if (stage === 'waiting' && mayBegin && metres < REVELATION.beginsWithin) stage = 'giving';
      if (!isGiving()) return undefined;
      const before = spent;
      spent += seconds;
      const passes = (moment: number): boolean => before < moment && spent >= moment;
      if (spent >= REVELATION.returns[1]) [stage, spent] = ['given', 0];
      if (passes(REVELATION.gathers[0])) return 'gathering';
      return passes(REVELATION.grantsAt) ? 'granted' : undefined;
    },
  };
}
