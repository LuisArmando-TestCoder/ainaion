/** @central The jump as work done by the legs. A jump asked for is not a jump yet: the weight first sinks, no faster than a body can drop, then the legs push it up until it has the speed of the leap, and only then the feet leave the ground. In the air nothing but gravity moves the weight. On landing the legs take the speed out of it over as much of their length as the fall needs, and stand up again, ever slower the nearer they are to rest. `centreOf` is the height of the weight above where it is on straight legs; the walker asks here and applies the answer. */
import { GRAVITY } from '../gravity/pull.ts';
import { LEAPING, type LeapMotion, type LeapStage } from '../anim/leaping.ts';
import { stanceFractionAt } from '../anim/gait.ts';
import type { Side } from '../body/anatomy.ts';
import { cushioned } from '../math/cushion.ts';
import { smoothstep } from '../math/smoothstep.ts';

export const LEAP = {
  sinksAt: 22,
  brakesAt: 40,
  deep: { standing: 0.2, running: 0.08 },
  rise: { standing: 0.1, running: 0.05 },
  leastDepth: 0.06,
  landing: { depthPerSpeedSquared: 0.0125, deepest: 0.4, cushion: 0.16, runningShare: 0.6, risesIn: 0.22, risesPerMetre: 0.9, recoversPerMetre: 0.55, settles: { exponent: 1.6, fromDepth: 0.1 } },
  armsFoldIn: 0.06,
  knees: { ahead: 0.45, coastsFor: 0.25, clear: [0.1, 0.35] },
  second: { gathers: 0.07, kicks: 0.1, waits: 0.14 },
} as const;

export interface Leaping {
  readonly stage: LeapStage;
  readonly seconds: number;
  readonly from: number;
  readonly depth: number;
  readonly speed: number;
  readonly landsIn: number;
  readonly lead: Side;
  readonly running: number;
  readonly grip: number;
  readonly arms: number;
  readonly asksAgain: boolean;
  readonly kick: number | null;
}

export const NO_LEAP: Leaping = { stage: 'none', seconds: 0, from: 0, depth: 0, speed: 0, landsIn: 0, lead: 'L', running: 0, grip: 0, arms: 1, asksAgain: false, kick: null };

const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const fraction = (value: number): number => value - Math.floor(value);

export const runningShare = (speed: number): number => smoothstep(LEAPING.fromOneFoot.from, LEAPING.fromOneFoot.full, speed);

const riseOf = ({ running }: Leaping): number => mixed(LEAP.rise.standing, LEAP.rise.running, running);

function sinking(distance: number): { readonly top: number; readonly quickens: number; readonly lasts: number } {
  const { sinksAt, brakesAt } = LEAP;
  const top = Math.sqrt((2 * Math.max(0, distance) * sinksAt * brakesAt) / (sinksAt + brakesAt));
  return { top, quickens: top / sinksAt, lasts: top / sinksAt + top / brakesAt };
}

const pushLasts = (leap: Leaping): number => (2 * (riseOf(leap) - leap.from)) / leap.speed;
const fallTakenIn = ({ speed, depth }: Leaping): number => (speed <= 0 ? 0 : (2 * depth) / speed);
const standsUpIn = ({ from, depth }: Leaping): number => LEAP.landing.risesIn + LEAP.landing.risesPerMetre * Math.abs(from - depth) + LEAP.landing.recoversPerMetre * depth;

export function stageLasts(leap: Leaping): number {
  if (leap.stage === 'gathering') return sinking(leap.from + leap.depth).lasts;
  if (leap.stage === 'pushing') return pushLasts(leap);
  if (leap.stage === 'landing') return fallTakenIn(leap) + standsUpIn(leap);
  return Infinity;
}

export function centreOf(leap: Leaping): number {
  const { stage, seconds, from, depth, speed } = leap;
  if (stage === 'none') return 0;
  if (stage === 'flying') return from;
  if (stage === 'gathering') {
    const { quickens, lasts } = sinking(from + depth);
    if (seconds >= lasts) return Math.min(from, -depth);
    if (seconds < quickens) return from - (LEAP.sinksAt * seconds ** 2) / 2;
    return -depth + (LEAP.brakesAt * (lasts - seconds) ** 2) / 2;
  }
  if (stage === 'pushing') return from + (riseOf(leap) - from) * Math.min(1, seconds / pushLasts(leap)) ** 2;
  const taken = fallTakenIn(leap);
  if (seconds < taken) return from - speed * seconds + (speed * seconds ** 2) / (2 * taken);
  return (from - depth) * (1 - risen((seconds - taken) / standsUpIn(leap), depth));
}

function risen(share: number, depth: number): number {
  const { exponent, fromDepth } = LEAP.landing.settles;
  return smoothstep(0, 1, 1 - (1 - Math.min(1, share)) ** mixed(1, exponent, Math.min(1, depth / fromDepth)));
}

export const isPushingOff = ({ stage }: Leaping): boolean => stage === 'gathering' || stage === 'pushing';
export interface Alighting {
  readonly blocked: boolean;
  readonly grounded: boolean;
  readonly leap: Leaping;
}

export const isStoppedLanding = (before: Alighting, after: Alighting): boolean => !before.blocked && after.blocked && after.grounded && after.leap.stage === 'landing';
export const isStoppedToSpring = (before: Alighting, after: Alighting): boolean => !before.blocked && before.grounded && after.blocked && !after.grounded;
export const takesTheFall = (leap: Leaping): boolean => leap.stage === 'landing' && leap.seconds < fallTakenIn(leap);

export function landingLoad(leap: Leaping, seconds: number): number {
  const taken = fallTakenIn(leap);
  if (leap.stage !== 'landing' || taken === 0) return 0;
  const felt = Math.max(0, Math.min(seconds, leap.seconds, taken - leap.seconds + seconds));
  return ((leap.speed / taken) * felt) / seconds / GRAVITY;
}

function legsAt(phase: number, speed: number): { readonly lead: Side; readonly left: number } {
  const leaves = (own: number): number => fraction(stanceFractionAt(speed) - own);
  const [left, right] = [leaves(phase), leaves(phase + 0.5)];
  return left <= right ? { lead: 'R', left } : { lead: 'L', left: right };
}

export function gathered(leap: Leaping, up: number, speed: number, phase: number): Leaping {
  const running = runningShare(speed);
  const centre = centreOf(leap);
  const depth = mixed(LEAP.deep.standing, LEAP.deep.running, running);
  const isLow = centre <= -Math.max(LEAP.leastDepth, depth * 0.6);
  return { ...NO_LEAP, stage: isLow ? 'pushing' : 'gathering', from: centre, depth, speed: up, lead: legsAt(phase, speed).lead, running, grip: gripOf(leap), arms: leap.arms };
}

function gripOf(leap: Leaping): number {
  const { stage, seconds, grip } = leap;
  if (stage === 'gathering') return Math.max(grip, smoothstep(0, stageLasts(leap), seconds));
  if (stage === 'pushing') return 1;
  if (stage === 'flying') return Math.max(grip, smoothstep(0, LEAPING.fallsOver, seconds));
  return stage === 'landing' ? grip * (1 - smoothstep(fallTakenIn(leap), stageLasts(leap), seconds)) : 0;
}

export const armsFreeIn = (leap: Leaping): number => (leap.stage === 'landing' || leap.stage === 'none' ? leap.arms : 1 - gripOf(leap));

export const thrown = (leap: Leaping): Leaping => ({ ...leap, stage: 'flying', seconds: 0, from: riseOf(leap), grip: 1 });

export const falling = (leap: Leaping): Leaping => ({ ...NO_LEAP, stage: 'flying', from: centreOf(leap), lead: leap.lead, running: leap.running, grip: gripOf(leap), arms: leap.arms });

export function landedFrom(leap: Leaping, fallSpeed: number, speed: number, late: number, stepAhead = 0): Leaping {
  const { depthPerSpeedSquared, deepest, cushion, runningShare: share } = LEAP.landing;
  const running = runningShare(speed);
  const depth = cushioned(depthPerSpeedSquared * fallSpeed ** 2, deepest, cushion) * mixed(1, share, running) * (1 - smoothstep(LEAP.knees.clear[0], LEAP.knees.clear[1], stepAhead));
  return { ...NO_LEAP, stage: 'landing', seconds: late, from: centreOf(leap), depth, speed: fallSpeed, lead: leap.lead, running, grip: gripOf(leap), arms: leap.arms };
}

export interface LeapAsk {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly up: number;
  readonly speed: number;
  readonly phase: number;
}

export interface LeapStep {
  readonly leap: Leaping;
  readonly late: number | null;
}

export function stepOnGround(leap: Leaping, { held, pressed, up, speed, phase }: LeapAsk, seconds: number): LeapStep {
  const starts = held && !isPushingOff(leap) && !takesTheFall(leap);
  const now = starts ? gathered(leap, up, speed, phase) : leap;
  const later: Leaping = { ...now, seconds: now.seconds + seconds, asksAgain: now.asksAgain || (pressed && !starts) };
  const over = later.seconds - stageLasts(later);
  if (later.stage === 'none' || over < 0) return { leap: later.stage === 'none' ? NO_LEAP : later, late: null };
  if (later.stage === 'landing') return { leap: NO_LEAP, late: null };
  if (later.stage === 'pushing') return { leap: thrown(later), late: over };
  return { leap: { ...later, stage: 'pushing', from: -later.depth, seconds: over }, late: null };
}

export function stepInAir(leap: Leaping, isSecond: boolean, landsIn: number, seconds: number): Leaping {
  const { gathers, kicks } = LEAP.second;
  const kick = isSecond ? 0 : leap.kick;
  const kicking = kick === null || kick >= gathers + kicks ? null : kick + seconds;
  return { ...leap, seconds: leap.seconds + seconds, landsIn, kick: kicking, asksAgain: leap.asksAgain && !isSecond };
}

export const asksSecond = (leap: Leaping, pressed: boolean): boolean => pressed || (leap.asksAgain && leap.seconds >= LEAP.second.waits);

export const armsBesideWall = (leap: Leaping, isBlocked: boolean, seconds: number): Leaping => ({ ...leap, arms: isBlocked ? leap.arms * Math.exp(-seconds / LEAP.armsFoldIn) : leap.arms });

export function phaseStep(leap: Leaping, phase: number, speed: number, natural: number, seconds: number): number {
  if (leap.running === 0) return isPushingOff(leap) || leap.stage === 'flying' ? 0 : natural;
  if (isPushingOff(leap)) {
    const before = leap.stage === 'gathering' ? sinking(leap.from + leap.depth).lasts - leap.seconds + (2 * (riseOf(leap) + leap.depth)) / leap.speed : pushLasts(leap) - leap.seconds;
    const own = fraction(phase + (leap.lead === 'R' ? 0 : 0.5));
    const left = Math.max(0, stanceFractionAt(speed) - own);
    return Math.min(left, (left * seconds) / Math.max(seconds, before));
  }
  if (leap.stage !== 'flying') return natural;
  const own = fraction(phase + (leap.lead === 'L' ? 0 : 0.5));
  return own < 0.5 ? 0 : Math.min(1 - own, ((1 - own) * seconds) / Math.max(seconds, leap.landsIn));
}

export function kickSpeed(leap: Leaping, fallSpeed: number, up: number, seconds: number): number | null {
  if (leap.kick === null) return null;
  const { gathers, kicks } = LEAP.second;
  const left = gathers + kicks - leap.kick;
  return leap.kick < gathers ? null : fallSpeed + (-up - fallSpeed) * Math.min(1, seconds / Math.max(seconds, left + seconds));
}

export function leapMotion(leap: Leaping): LeapMotion {
  const { stage, seconds, landsIn, lead, running } = leap;
  const lasts = stageLasts(leap);
  const through = Number.isFinite(lasts) ? Math.min(1, seconds / Math.max(1e-6, stage === 'landing' ? fallTakenIn(leap) : lasts)) : 0;
  return { stage, through, since: seconds, landsIn, centre: centreOf(leap), held: gripOf(leap) * leap.arms, lead, running };
}
