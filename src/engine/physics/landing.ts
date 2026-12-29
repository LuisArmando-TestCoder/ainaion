/** @central The physics of coming down hard, and the one place that decides how. `metOn` splits the speed of a fall into what goes into the ground and what glances along it, on any slope. `landingFor` picks from anim/landings.ts what suits that meeting, and takes turns among all that do. The legs stop what a body can bear over the metres they give; the rest goes into the ground as `shock`, which is all that dust, prints, thud and shaking camera follow. What glances on is held by friction no stronger than the push of the ground, so a steep fall sticks and a shallow one skids or rolls. */
import { GRAVITY } from '../gravity/pull.ts';
import { LANDING_KINDS, shapeOf, type AlightMotion, type LandingKind } from '../anim/landings.ts';
import type { LandingGround } from './landing-ground.ts';
import type { Side } from '../body/anatomy.ts';
import { smoothstep } from '../math/smoothstep.ts';

export interface Approach extends LandingGround {
  readonly down: number;
  readonly ahead: number;
  readonly slope: number;
  readonly sideSlope: number;
  readonly pitch: number;
}

export interface Meeting extends LandingGround {
  readonly into: number;
  readonly along: number;
  readonly glancing: number;
  readonly pitch: number;
}

type Band = readonly [none: number, full: number, fullUntil: number, noneFrom: number];

interface Manner {
  readonly into: Band;
  readonly skims: Band;
  readonly pitch: Band;
  readonly holds: { readonly least: number; readonly full: number };
  readonly rises: number;
}

export const COMING_DOWN = {
  from: 5.5,
  armsSwingIn: 0.24,
  reachesFor: 0.35,
  bearable: 12,
  hardest: 90,
  grip: 0.65,
  drag: 0.42,
  rolls: { radius: 0.34, slowest: 6.5, fastest: 14, losesPerTurn: 0.1, landsOver: 0.16, tipsAt: 0.6 },
  skidsAbove: 1.2,
  hurried: 0.6,
  looksUpFrom: 0.35,
  looksUpIn: 0.4,
  drivesFrom: 0.45,
  slowestStop: 1 / 60,
  fastestOff: 9,
  settledAfter: 0.1,
  suits: 0.5,
  leapsFrom: 0.25,
  uprightWithin: 0.1,
} as const;

const ALWAYS: Band = [-Infinity, -Infinity, Infinity, Infinity];
const FEET_FIRST: Band = [-Infinity, -Infinity, 1.4, 1.75];

export const MANNERS = {
  ironMan: { into: [8, 10, 200, 201], skims: [-0.6, -0.5, 0.35, 0.5], pitch: FEET_FIRST, holds: { least: 0.6, full: 1.6 }, rises: 2 },
  superman: { into: [14, 18, 200, 201], skims: [-0.25, -0.15, 0.15, 0.25], pitch: FEET_FIRST, holds: { least: 0.45, full: 1.2 }, rises: 0.5 },
  slam: { into: [16, 20, 200, 201], skims: [-0.45, -0.35, 0.3, 0.4], pitch: FEET_FIRST, holds: { least: 0.5, full: 1.3 }, rises: 1.1 },
  spider: { into: [7, 9, 60, 80], skims: [-0.8, -0.6, 0.45, 0.6], pitch: FEET_FIRST, holds: { least: 0.4, full: 1.2 }, rises: 0.9 },
  precision: { into: [4, 5, 8, 10], skims: [-0.8, -0.6, 0.25, 0.35], pitch: FEET_FIRST, holds: { least: 0.05, full: 0.25 }, rises: 0.55 },
  tap: { into: [6.5, 7.5, 12, 14], skims: [-0.8, -0.6, 0.28, 0.38], pitch: FEET_FIRST, holds: { least: 0.04, full: 0.12 }, rises: 0.6 },
  skid: { into: [3, 5, 40, 50], skims: [0.9, 1.1, Infinity, Infinity], pitch: FEET_FIRST, holds: { least: 0.35, full: 2.5 }, rises: 0.7 },
  roll: { into: [4, 5, 26, 34], skims: [0.26, 0.34, 1.6, 2], pitch: FEET_FIRST, holds: { least: 0, full: 0 }, rises: 0.4 },
  diveRoll: { into: ALWAYS, skims: ALWAYS, pitch: [1.4, 1.75, Infinity, Infinity], holds: { least: 0, full: 0 }, rises: 0.35 },
} as const satisfies Record<LandingKind, Manner>;

export type LandingStage = 'reaching' | 'absorbing' | 'holding' | 'rising';

export interface LandingState {
  readonly kind: LandingKind;
  readonly stage: LandingStage;
  readonly seconds: number;
  readonly held: number;
  readonly lead: Side;
  readonly from: number;
  readonly into: number;
  readonly shock: number;
  readonly turned: number;
}

const FULL_TURN = 2 * Math.PI;
const mannerOf = (kind: LandingKind): Manner => MANNERS[kind];
const rolls = (kind: LandingKind): boolean => shapeOf(kind).tucked !== undefined;
const travels = (kind: LandingKind): boolean => rolls(kind) || kind === 'skid';
const staysUpright = (kind: LandingKind): boolean => shapeOf(kind).sinks < COMING_DOWN.uprightWithin;
const clamped = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

export function metOn({ down, ahead, slope, sideSlope, pitch, isClear, isEven }: Approach): Meeting {
  const steepness = Math.sqrt(1 + slope ** 2 + sideSlope ** 2);
  const into = Math.max(0, (down + ahead * slope) / steepness);
  const [along, aside] = [ahead - (into * slope) / steepness, (into * sideSlope) / steepness];
  return { into, along, glancing: (along < 0 ? -1 : 1) * Math.hypot(along, aside), pitch, isClear, isEven };
}

function within([none, full, fullUntil, noneFrom]: Band, value: number): number {
  const rises = value >= full ? 1 : value <= none ? 0 : (value - none) / (full - none);
  const falls = value <= fullUntil ? 1 : value >= noneFrom ? 0 : (noneFrom - value) / (noneFrom - fullUntil);
  return Math.min(rises, falls);
}

export function suitability(kind: LandingKind, { into, glancing, pitch, isClear, isEven }: Meeting): number {
  if ((!isClear && travels(kind)) || (!isEven && !staysUpright(kind))) return 0;
  const manner = mannerOf(kind);
  return Math.min(within(manner.into, into), within(manner.skims, glancing / Math.max(1e-6, into)), within(manner.pitch, pitch));
}

export function landingFor(approach: Approach, last: LandingKind | null = null): LandingKind | null {
  const meeting = metOn(approach);
  if (meeting.into < COMING_DOWN.from) return null;
  const fitting = LANDING_KINDS.filter((kind) => suitability(kind, meeting) >= COMING_DOWN.suits);
  if (fitting.length === 0 && !meeting.isEven) return null;
  if (fitting.length === 0) return LANDING_KINDS.reduce((best, kind) => (suitability(kind, meeting) > suitability(best, meeting) ? kind : best));
  const lastAt = last === null ? -1 : LANDING_KINDS.indexOf(last);
  return fitting.find((kind) => LANDING_KINDS.indexOf(kind) > lastAt) ?? fitting[0]!;
}

const stillSuits = (kind: LandingKind, approach: Approach): boolean => suitability(kind, metOn(approach)) > 0;

export function shockOf(into: number, stopsWithin: number): number {
  const borne = 2 * COMING_DOWN.bearable * GRAVITY * stopsWithin;
  return Math.min(1, Math.sqrt(Math.max(0, into ** 2 - borne)) / COMING_DOWN.hardest);
}

export interface Descent {
  readonly landing: LandingState | null;
  readonly last: LandingKind | null;
  readonly lead: Side;
  readonly landsIn: number;
}

export function reachedFor({ landing, last, lead, landsIn }: Descent, approach: Approach, seconds: number): LandingState | null {
  if (landsIn > COMING_DOWN.reachesFor) return null;
  const kept = landing?.stage === 'reaching' && stillSuits(landing.kind, approach) ? landing : null;
  const kind = kept?.kind ?? landingFor(approach, last);
  if (kind === null) return null;
  const before = kept ?? { kind, stage: 'reaching', seconds: 0, held: 0, lead, from: 0, into: 0, shock: 0, turned: approach.pitch };
  const wanted = shapeOf(kind).arrivesPitched;
  const turned = before.turned + (wanted - before.turned) * Math.min(1, seconds / Math.max(seconds, landsIn));
  return { ...before, seconds: before.seconds + seconds, turned };
}

const metresGiven = ({ kind, from }: Pick<LandingState, 'kind' | 'from'>): number => from + shapeOf(kind).sinks;
const takenIn = (landing: LandingState): number => Math.max(rolls(landing.kind) ? COMING_DOWN.rolls.landsOver : COMING_DOWN.slowestStop, (2 * metresGiven(landing)) / Math.max(1e-6, landing.into));

export function touchedDown(reaching: LandingState | null, approach: Approach, last: LandingKind | null, lead: Side, from: number): LandingState | null {
  const kind = reaching && stillSuits(reaching.kind, approach) ? reaching.kind : landingFor(approach, last);
  if (kind === null) return null;
  const { into } = metOn(approach);
  const shape = shapeOf(kind);
  return { kind, stage: 'absorbing', seconds: 0, held: 0, lead: reaching?.lead ?? lead, from, into, shock: shockOf(into, from + shape.sinks), turned: shape.arrivesPitched };
}

export function cameDown(kind: LandingKind, { from, into, lead }: Pick<LandingState, 'from' | 'into' | 'lead'>): LandingState {
  return { kind, stage: 'absorbing', seconds: 0, held: 0, lead, from, into, shock: 0, turned: 0 };
}

export function keptAhead(kind: LandingKind, approach: Approach): number {
  const { into, along } = metOn(approach);
  if (rolls(kind)) return along;
  const friction = kind === 'skid' ? COMING_DOWN.drag : COMING_DOWN.grip;
  return Math.sign(along) * clamped(Math.abs(along) - friction * into, 0, Math.max(Math.abs(approach.ahead), COMING_DOWN.fastestOff));
}

export interface Ask {
  readonly moves: boolean;
  readonly speed: number;
}

const rollRate = (speed: number): number => clamped(Math.abs(speed) / COMING_DOWN.rolls.radius, COMING_DOWN.rolls.slowest, COMING_DOWN.rolls.fastest);

function holdsOn({ kind, turned, held }: LandingState, { moves, speed }: Ask): boolean {
  if (rolls(kind)) return turned < FULL_TURN;
  const { least, full } = mannerOf(kind).holds;
  if (held < least) return true;
  if (kind === 'skid') return held < full && Math.abs(speed) > COMING_DOWN.skidsAbove;
  return held < full && !moves;
}

export function stepLanding(landing: LandingState, ask: Ask, seconds: number): LandingState | null {
  const { kind, stage } = landing;
  if (stage === 'rising') {
    const hurry = ask.moves ? 1 / COMING_DOWN.hurried : 1;
    const later = landing.seconds + seconds * hurry;
    return later >= mannerOf(kind).rises ? null : { ...landing, seconds: later };
  }
  const turned = rolls(kind) ? Math.min(FULL_TURN, landing.turned + rollRate(ask.speed) * (stage === 'absorbing' ? COMING_DOWN.rolls.tipsAt : 1) * seconds) : landing.turned;
  const later: LandingState = { ...landing, turned, seconds: landing.seconds + seconds };
  if (stage === 'absorbing') return later.seconds < takenIn(landing) ? later : { ...later, stage: 'holding', seconds: 0 };
  const held = landing.held + seconds;
  return holdsOn({ ...later, held }, ask) ? { ...later, held } : { ...later, held, stage: 'rising', seconds: 0, turned: rolls(kind) ? FULL_TURN : 0 };
}

export function slowedBy({ kind, stage }: LandingState, speed: number, gravity: number, seconds: number): number {
  if (rolls(kind)) return speed * Math.exp((-COMING_DOWN.rolls.losesPerTurn * rollRate(speed) * seconds) / FULL_TURN);
  const friction = kind === 'skid' && stage !== 'rising' ? COMING_DOWN.drag : COMING_DOWN.grip;
  return Math.sign(speed) * Math.max(0, Math.abs(speed) - friction * gravity * seconds);
}

export const isDown = (landing: LandingState | null): landing is LandingState => Boolean(landing) && landing!.stage !== 'reaching';

export const isRollingOver = ({ kind, stage }: LandingState): boolean => rolls(kind) && stage !== 'rising';

export function letsDrive(landing: LandingState | null): boolean {
  if (!isDown(landing) || rolls(landing.kind)) return true;
  return landing.stage === 'rising' && landing.seconds >= mannerOf(landing.kind).rises * COMING_DOWN.drivesFrom;
}

const SETTLED = 0.95;

export const isLandingCutShort = (before: LandingState | null, after: LandingState | null): boolean => before !== null && before.kind !== after?.kind && risenIn(before) < SETTLED;
export const hasStruck = (before: LandingState | null, after: LandingState | null): boolean => !isDown(before) && isDown(after);
export const hasSettled = (before: LandingState | null, after: LandingState | null): boolean => isDown(before) && isDown(after) && before.held < COMING_DOWN.settledAfter && after.held >= COMING_DOWN.settledAfter;

const risenIn = ({ kind, stage, seconds }: LandingState): number => (stage === 'rising' ? Math.min(1, seconds / mannerOf(kind).rises) : 0);

export function heightIn(landing: LandingState): number {
  const { kind, stage, seconds, from } = landing;
  const { sinks } = shapeOf(kind);
  if (stage === 'reaching') return from;
  if (stage === 'absorbing') {
    const share = Math.min(1, seconds / takenIn(landing));
    return from - metresGiven(landing) * (2 * share - share ** 2);
  }
  return -sinks * (1 - smoothstep(0, 1, risenIn(landing)));
}

export function letsLeap(landing: LandingState | null): boolean {
  if (!isDown(landing)) return true;
  return !isRollingOver(landing) && landing.held >= mannerOf(landing.kind).holds.least && heightIn(landing) >= -COMING_DOWN.leapsFrom;
}

export function loadIn(landing: LandingState | null, seconds: number): number {
  if (landing?.stage !== 'absorbing') return 0;
  const takes = takenIn(landing);
  const felt = clamped(takes - landing.seconds, 0, seconds);
  return Math.min(COMING_DOWN.bearable, ((landing.into / takes) * felt) / seconds / GRAVITY);
}

export function alightMotion(landing: LandingState, landsIn: number, centre: number): AlightMotion {
  const { kind, stage, seconds, held, lead, turned } = landing;
  const { looksUp } = shapeOf(kind);
  const { looksUpFrom, looksUpIn, reachesFor, armsSwingIn } = COMING_DOWN;
  const isReaching = stage === 'reaching';
  return {
    kind,
    lead,
    formed: isReaching ? smoothstep(0, 1, seconds / Math.max(1e-6, Math.min(reachesFor, seconds + landsIn))) : 1,
    arrived: isReaching ? 0 : stage === 'absorbing' ? smoothstep(0, takenIn(landing), seconds) : 1,
    armsArrived: isReaching ? 0 : smoothstep(0, Math.max(takenIn(landing), armsSwingIn), (stage === 'absorbing' ? 0 : takenIn(landing)) + (stage === 'absorbing' ? seconds : held)),
    risen: risenIn(landing),
    looksUp: looksUp * smoothstep(looksUpFrom, looksUpFrom + looksUpIn, held),
    centre: isReaching ? centre : heightIn(landing),
    turned,
    isDown: !isReaching,
  };
}
