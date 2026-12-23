/** @central The way a moan opens: a whispered whistle, then a light head voice sinking gracefully, then the break down into the full low voice. Leaps follow measured human ones (Švec, Schutte and Miller 1999: 0 to 17 semitones, each singer with a leap of their own). */
import { type Rng } from '../../engine/rng/index.ts';

export const WHALE_REGISTERS = {
  shareOfMoan: [0.5, 0.7],
  whistleShare: [0.3, 0.45],
  sinksSemitones: [8, 11],
  leapVaries: 1.2,
  smoothOnes: 0.25,
  leapSeconds: [0.08, 0.15],
  smoothLeapSeconds: 0.6,
  settlesSemitones: 0.5,
  settleSeconds: 0.35,
  whistleLevel: 0.34,
  headLevel: 0.5,
  headFullness: 0.25,
  breakFullness: 0.6,
  fillsSeconds: 1.1,
  breakHush: 0.4,
  hushSeconds: 0.13,
  lingersSeconds: 1.6,
} as const;

export interface Opening {
  readonly seconds: number;
  readonly whistleSeconds: number;
  readonly sinksSemitones: number;
  readonly leapSemitones: number;
  readonly leapSeconds: number;
}

export interface Register {
  readonly semitonesAbove: number;
  readonly level: number;
  readonly hush: number;
  readonly fullness: number;
  readonly whisper: number;
}

const smooth = (from: number, to: number, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

export function openingFor(moanSeconds: number, leapSemitones: number, height: number, random: Rng): Opening {
  const between = ([least, most]: readonly [number, number]): number => mix(least, most, random());
  const seconds = moanSeconds * between(WHALE_REGISTERS.shareOfMoan);
  return {
    seconds,
    whistleSeconds: seconds * between(WHALE_REGISTERS.whistleShare),
    sinksSemitones: height * between(WHALE_REGISTERS.sinksSemitones),
    leapSemitones: leapSemitones + WHALE_REGISTERS.leapVaries * (2 * random() - 1),
    leapSeconds: random() < WHALE_REGISTERS.smoothOnes ? WHALE_REGISTERS.smoothLeapSeconds : between(WHALE_REGISTERS.leapSeconds),
  };
}

export function registerAt(opening: Opening, at: number): Register {
  const { seconds, whistleSeconds, sinksSemitones, leapSemitones, leapSeconds } = opening;
  const { settlesSemitones, settleSeconds, whistleLevel, headLevel, headFullness, breakFullness, fillsSeconds, breakHush, hushSeconds, lingersSeconds } = WHALE_REGISTERS;
  const afterBreak = at - seconds;
  const leapt = smooth(-leapSeconds / 2, leapSeconds / 2, afterBreak);
  const inHead = smooth(whistleSeconds * 0.7, whistleSeconds * 1.3, at);
  const sinking = sinksSemitones * (1 - smooth(whistleSeconds * 0.5, seconds, at));
  const settling = settlesSemitones * leapt * Math.exp(-Math.max(0, afterBreak) / settleSeconds);
  const light = mix(headFullness * inHead, breakFullness, leapt);
  return {
    semitonesAbove: sinking + leapSemitones * (1 - leapt) - settling,
    level: smooth(0, whistleSeconds, at) * mix(whistleLevel, headLevel, inHead) * (1 - smooth(0, lingersSeconds, afterBreak)),
    hush: 1 - breakHush * Math.exp(-((afterBreak / hushSeconds) ** 2)),
    fullness: mix(light, 1, smooth(0, fillsSeconds, afterBreak)),
    whisper: mix(1, 0.3, inHead) * (1 - leapt),
  };
}
