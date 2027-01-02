import type { FloatingWater } from './floating.ts';
import { GRAVITY } from '../gravity/pull.ts';
import { GAIT, phaseRate } from '../anim/gait.ts';
import { SWIM } from '../anim/swim.ts';
import { AIRBORNE, type Feat } from '../anim/acrobatics.ts';
import { ARMS_AT_REST, ledArms, type LedArms } from '../anim/leaping.ts';
import type { LandingKind } from '../anim/landings.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { armsBesideWall, asksSecond, centreOf, falling as fallingFrom, isPushingOff, kickSpeed, landedFrom, LEAP, leapMotion, NO_LEAP, phaseStep, stepInAir, stepOnGround, thrown, type Leaping } from './leaping.ts';
import { caught, HANG, isWithinReach, rimAhead, stepHold, type Profile, type Hold, type Rim, type Wish } from './hanging.ts';
import { fallsAway, featProgress, isPastItsRim, leapFor, type Ledge, ledgeMoveFor, ledgePoint, PARKOUR } from './parkour.ts';
import { COMING_DOWN, heightIn, isDown, keptAhead, letsDrive, letsLeap, type Approach, type LandingState, reachedFor, slowedBy, stepLanding, touchedDown } from './landing.ts';
import { landingGround, OPEN_GROUND } from './landing-ground.ts';
import { carriedOn, NO_DRIFT } from './drifting.ts';
import { NO_SKID, NOT_SLICK, SLIDE, slideStep, type Skid, type Slick } from './sliding.ts';
import type { RiderAsk } from './hover-ride.ts';
import type { ClimbAsk } from './climbing/climbing.ts';
import type { FallAsk } from './falling.ts';
import type { FlyerAsk } from './glider-flight.ts';
import type { OarCommands } from './boating.ts';
import type { Carries, Footing } from '../mappings/collision/index.ts';
import type { GroundMix } from '../world/ground-kind.ts';
import type { Shelter } from '../world/shelter.ts';

export type FreeAt = (point: Vec3, within: number) => number;

export interface StandingWood {
  readonly isPost: (direction: Vec3) => boolean;
  readonly holds: (point: Vec3) => boolean;
  readonly carries?: Carries;
  readonly freeAt?: FreeAt;
}

export interface Underfoot extends Footing {
  readonly beneath: Ground['under'];
}

export interface StandingStones extends Footing {
  readonly topAt: (direction: Vec3) => number;
  readonly besideAt: (direction: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly bears: (point: Vec3) => boolean;
  readonly near: (direction: Vec3, metres: number) => boolean;
  readonly layAhead: (at: Vec3) => void;
}

export interface AsksGap {
  readonly afresh: () => number | null;
  readonly isStill: (gap: number | null) => boolean;
}

export interface FeltAgain {
  readonly of: (direction: Vec3) => { readonly radius: number };
  readonly gap: (from: Vec3, toward: Vec3, reach: number, ask: AsksGap) => number | null;
}

export interface Ground {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly beneathTrees?: (direction: Vec3) => { readonly radius: number };
  readonly wood?: StandingWood;
  readonly stones?: StandingStones;
  readonly sea?: number;
  readonly flowAt?: (position: Vec3) => FloatingWater | undefined;
  readonly radius?: number;
  readonly pullAt?: (position: Vec3) => number;
  readonly airAt?: (position: Vec3) => number;
  readonly isOpenAir?: (position: Vec3) => boolean;
  readonly looseAt?: (direction: Vec3) => number;
  readonly mixAt?: (direction: Vec3) => GroundMix;
  readonly shelter?: Shelter;
  readonly slickAt?: (position: Vec3) => Slick | undefined;
  readonly isSolid?: (point: Vec3) => boolean;
  readonly freeAt?: FreeAt;
  readonly underfoot?: Underfoot;
  readonly feltAgain?: FeltAgain;
}

export interface WalkerState {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly speed: number;
  readonly drift: Vec3;
  readonly fallSpeed: number;
  readonly pitch: number;
  readonly phase: number;
  readonly blocked: boolean;
  readonly grounded: boolean;
  readonly slope: number;
  readonly sideSlope: number;
  readonly pace: number;
  readonly slide: number;
  readonly slideSpent: boolean;
  readonly swim: number;
  readonly wading: number;
  readonly air: number;
  readonly airJumps: number;
  readonly jumpHeld: boolean;
  readonly sinceSlide: number;
  readonly feat: Feat;
  readonly featProgress: number;
  readonly ledge: Ledge | null;
  readonly leap: Leaping;
  readonly leapArms: LedArms;
  readonly skid: Skid;
  readonly hold: Hold | null;
  readonly landing: LandingState | null;
  readonly lastLanding: LandingKind | null;
}

export interface WalkerIntent {
  readonly forward: number;
  readonly turn: number;
  readonly comesClose?: boolean;
  readonly slide?: boolean;
  readonly jump?: boolean;
  readonly aim?: number;
  readonly headwind?: number;
  readonly oars?: OarCommands;
  readonly climbs?: number;
  readonly flyer?: FlyerAsk;
  readonly faller?: FallAsk;
  readonly climber?: ClimbAsk;
  readonly rider?: RiderAsk;
}

export interface WalkerStep {
  readonly state: WalkerState;
}

export const WALK_SPEED = 1.25;
export const PACES = { stroll: 0.5, walk: 1, jog: 1.7, sprint: 3.3 } as const;
export type Pace = keyof typeof PACES;
export const HEADWIND = { slows: 0.68, drift: 0.42, holdsBelow: 0.3 } as const;
export const STEP_UP = 0.55;
export const STEP_DOWN = STEP_UP;
export const STEP_UP_WHEN_BLOCKED = 0.15;

export const isWallFrom = (ground: Ground, highestStep: number) => (direction: Vec3, radius: number): boolean => radius - (ground.looseAt?.(direction) ?? 0) > highestStep;

export const highestStepFor = ({ grounded, blocked }: Pick<WalkerState, 'grounded' | 'blocked'>): number => (grounded && blocked ? STEP_UP_WHEN_BLOCKED : STEP_UP);

export const EVEN_RISE = { halfWay: [0.3, 0.7], steepest: 2.2, behindBy: 0.5 } as const;

type Standing = Pick<WalkerState, 'position' | 'forward' | 'grounded' | 'blocked'>;

function comesDownFrom(ground: Ground, { position, forward }: Standing, floor: number, direction: Vec3, radius: number): boolean {
  const { halfWay: [least, most], steepest, behindBy } = EVEN_RISE;
  const rise = radius - floor;
  const away = tangentPart(sub(scale(direction, radius), position), direction);
  if (rise > steepest * length(away) || dot(away, forward) > -behindBy * length(away)) return false;
  const climbed = (ground.under(normalize(add(position, scale(away, 0.5)))).radius - floor) / rise;
  return climbed > least && climbed < most;
}

export function wallsAround(ground: Ground, state: Standing, standing: number): (direction: Vec3, radius: number) => boolean {
  const isHigh = isWallFrom(ground, standing + highestStepFor(state));
  return (direction, radius) => isHigh(direction, radius) && !comesDownFrom(ground, state, standing, direction, radius);
}

export function footingAround(ground: Ground, state: Standing): Ground {
  const standing = length(state.position);
  const isWall = wallsAround(ground, state, standing);
  const under: Ground['under'] = (direction) => {
    const radius = ground.under(direction).radius;
    return { radius: isWall(direction, radius) ? standing : radius };
  };
  return { ...ground, under };
}

export const gravityOf = ({ pullAt }: Pick<Ground, 'pullAt'>, position: Vec3): number => pullAt?.(position) ?? GRAVITY;
const TURN_RATE = 1.6;
const ACCELERATION = 2.2;
const BRAKING = 5;
const SPRINT_ACCELERATION = 3.2;
const DASH_ACCELERATION = 14;
const DASH_PACE = (PACES.jog + PACES.sprint) / 2;
const DASH_BRAKING = 9;
const PACE_CHANGE = 0.4;
const LANDING_LOOKS = 3;
const EDGE_IN_THE_AIR = { overFeet: 0.1, overGround: 0.5 } as const;
export const WALL_ROOM = { ahead: 0.4, behind: 0.36, feelsAgainAt: [0.15, 0.075, 0], closeTo: { ahead: 0.2, behind: 0.12 } } as const;
const STEPS_DOWN_AT = 3;
export const TOP_SPEED = PARKOUR.bullet.launch + PARKOUR.bullet.perSpeed * SLIDE.fastest;
export const SLOPE_EFFORT = { climbing: 2.2, descending: 0.9 } as const;

export function paceOnSlope(grade: number): number {
  return 1 / (1 + (grade > 0 ? SLOPE_EFFORT.climbing : -SLOPE_EFFORT.descending) * grade);
}

export function gradeAlong(position: Vec3, along: Vec3, ground: Ground): number {
  const radiusAt = (distance: number): number => ground.under(normalize(add(position, scale(along, distance)))).radius;
  const grade = (radiusAt(GAIT.slopeProbe) - radiusAt(-GAIT.slopeProbe)) / (2 * GAIT.slopeProbe);
  return Math.max(-1, Math.min(1, grade));
}

export function upOf(state: WalkerState): Vec3 {
  return normalize(state.position);
}

export function rightOf(state: WalkerState): Vec3 {
  return normalize(cross(state.forward, upOf(state)));
}

export function createWalker(direction: Vec3, heading: Vec3, ground: Ground): WalkerState {
  const up = normalize(direction);
  const hit = ground.under(up);
  return {
    position: scale(up, hit.radius),
    forward: normalize(tangentPart(heading, up)),
    speed: 0,
    drift: NO_DRIFT,
    fallSpeed: 0,
    phase: 0,
    blocked: false,
    grounded: true,
    slope: 0,
    sideSlope: 0,
    pace: 1,
    slide: 0,
    slideSpent: false,
    swim: 0,
    wading: 0,
    air: 0,
    airJumps: 0,
    jumpHeld: false,
    sinceSlide: Infinity,
    feat: 'none',
    featProgress: 0,
    ledge: null,
    leap: NO_LEAP,
    leapArms: ARMS_AT_REST,
    skid: NO_SKID,
    hold: null,
    landing: null,
    lastLanding: null,
    pitch: 0,
  };
}

function approach(current: number, target: number, maxDelta: number): number {
  return current + Math.max(-maxDelta, Math.min(maxDelta, target - current));
}

function fraction(value: number): number {
  return value - Math.floor(value);
}

export const WADING_DRAG = 0.5;

export const SWIM_TAKES_OVER = 0.5;

export function swimming(state: WalkerState): boolean {
  return state.swim > SWIM_TAKES_OVER;
}

function footingIn(ground: Ground, sea: number): Ground {
  return { ...ground, under: (direction) => ({ radius: Math.max(ground.under(direction).radius, sea - SWIM.depth) }) };
}

function strokeRate(speed: number): number {
  return SWIM.strokesPerSecond * (SWIM.treadingShare + (1 - SWIM.treadingShare) * Math.min(1, Math.abs(speed) / SWIM.speed));
}

const SLIPS_FROM = 0.5;
const SWEEPS = 1.5;

export function sliding(state: WalkerState): boolean {
  return state.slide > 0.5;
}

export function aloft(state: WalkerState): boolean {
  return !state.grounded || state.ledge !== null || state.hold !== null;
}

function keepsSliding(state: WalkerState, intent: WalkerIntent, slick: Slick): boolean {
  const slips = slick.share > SLIPS_FROM && intent.forward >= 0;
  if (isDown(state.landing) || (intent.slide !== true && !slips) || state.slideSpent || state.blocked || state.wading > 0 || !state.grounded) return false;
  return state.speed > (state.slide > 0 ? SLIDE.slowest : SLIDE.entrySpeed);
}

function brakingFrom(speed: number): number {
  return speed > WALK_SPEED * DASH_PACE ? DASH_BRAKING : BRAKING;
}

function quickeningToward(targetSpeed: number): number {
  if (targetSpeed > WALK_SPEED * DASH_PACE) return DASH_ACCELERATION;
  return targetSpeed > WALK_SPEED ? SPRINT_ACCELERATION : ACCELERATION;
}

const skidOf = ({ slide, skid, phase }: WalkerState): Skid => (slide > 0 ? skid : { ...NO_SKID, lead: phase < 0.5 ? 'R' : 'L' });

function boostedInto(state: WalkerState, speed: number): number {
  const entering = state.slide === 0 && state.sinceSlide >= PARKOUR.slide.cooldownSeconds;
  return entering ? Math.min(SLIDE.fastest, speed + PARKOUR.slide.boost) : speed;
}

function drivenSpeed(state: WalkerState, targetSpeed: number, gravity: number, seconds: number): number {
  const slowing = Math.abs(targetSpeed) < Math.abs(state.speed);
  if (!state.grounded) return slowing ? state.speed : approach(state.speed, targetSpeed, quickeningToward(Math.abs(targetSpeed)) * PARKOUR.air.control * seconds);
  if (slowing && isPushingOff(state.leap)) return state.speed;
  if (!letsDrive(state.landing) || (slowing && isDown(state.landing))) return slowedBy(state.landing!, state.speed, gravity, seconds);
  const braking = brakingFrom(Math.abs(state.speed));
  const quickening = quickeningToward(Math.abs(targetSpeed)) * (isPushingOff(state.leap) ? PARKOUR.air.control : 1);
  return approach(state.speed, targetSpeed, (slowing ? braking : quickening) * seconds);
}

function attuned({ leap, grounded }: WalkerState): Leaping {
  if (grounded) return leap.stage === 'flying' ? NO_LEAP : leap;
  return leap.stage === 'flying' ? leap : fallingFrom(leap);
}

interface Off {
  readonly leap: Leaping;
  readonly up: number | null;
  readonly late: number;
  readonly feat: Feat | null;
  readonly ahead: number;
  readonly airJumps: number;
}

function leapingOn(state: WalkerState, intent: WalkerIntent, speed: number, seconds: number, isUpward: boolean): Off {
  const leap = attuned(state);
  const stays: Off = { leap, up: null, late: seconds, feat: null, ahead: speed, airJumps: state.airJumps };
  if ((state.blocked && !isUpward) || state.wading > 0) return { ...stays, leap: !state.grounded ? stepInAir(leap, false, leap.landsIn, seconds) : isPushingOff(leap) ? landedFrom(leap, 0, speed, 0) : stepOnGround(leap, NOT_ASKED, seconds).leap };
  const held = intent.jump === true && letsLeap(state.landing);
  const pressed = held && !state.jumpHeld;
  const body = { grounded: state.grounded, crouched: state.slide > 0 || (intent.slide === true && !state.slideSpent), speed, airJumps: state.airJumps };
  const asked = isPushingOff(leap) ? null : leapFor(body, { held, pressed: state.grounded ? pressed : asksSecond(leap, pressed), aim: intent.aim ?? 0 });
  if (!state.grounded) return { ...stays, leap: stepInAir(leap, asked !== null, leap.landsIn, seconds), feat: asked?.feat ?? null, airJumps: asked?.airJumps ?? state.airJumps };
  if (asked?.feat === 'bullet') return { ...stays, leap: { ...thrown(NO_LEAP), from: 0 }, up: asked.up, feat: asked.feat, ahead: asked.ahead };
  const rests: Leaping = held && isDown(state.landing) ? { ...NO_LEAP, stage: 'flying', from: heightIn(state.landing), lead: state.landing.lead } : leap;
  const pushed = stepOnGround(rests, { held, pressed, up: PARKOUR.jump.speed, speed, phase: state.phase }, seconds);
  return pushed.late === null ? { ...stays, leap: pushed.leap } : { ...stays, leap: pushed.leap, up: leap.speed, late: pushed.late };
}

function stepAhead(position: Vec3, forward: Vec3, speed: number, ground: Ground): number {
  const { ahead, coastsFor } = LEAP.knees;
  const farthest = ahead + Math.max(0, speed) * coastsFor;
  const heights = [ahead / 2, ahead, farthest].map((metres) => ground.under(normalize(add(position, scale(forward, metres)))).radius);
  return Math.max(...heights) - length(position);
}

const NOT_ASKED = { held: false, pressed: false, up: 0, speed: 0, phase: 0 } as const;

function landsIn(state: Pick<WalkerState, 'position' | 'fallSpeed' | 'speed' | 'forward'>, ground: Ground): number {
  const { position, forward, speed, fallSpeed } = state;
  const radius = length(position);
  const gravity = gravityOf(ground, position);
  let falls = 0;
  for (let look = 0; look < LANDING_LOOKS; look++) {
    const above = Math.max(0, radius - ground.under(normalize(add(position, scale(forward, speed * falls)))).radius);
    falls = (Math.sqrt(fallSpeed ** 2 + 2 * gravity * above) - fallSpeed) / gravity;
  }
  return falls;
}

const isEdgeInTheAir = (ahead: number, feet: number, below: number): boolean => ahead > feet + EDGE_IN_THE_AIR.overFeet && ahead > below + EDGE_IN_THE_AIR.overGround;

const LEDGE_PROBES: readonly number[] = [...new Set([...PARKOUR.ledge.probes, WALL_ROOM.ahead, ...WALL_ROOM.feelsAgainAt])].sort((one, other) => one - other);

function ledgeAhead(state: WalkerState, forward: Vec3, ground: Ground): { readonly ledge: Ledge; readonly height: number } {
  const radius = length(state.position);
  const radiusAt = (distance: number): number => ground.under(normalize(add(state.position, scale(forward, distance)))).radius;
  const landing = normalize(add(state.position, scale(forward, PARKOUR.ledge.reach)));
  const probed = LEDGE_PROBES.map(radiusAt);
  const over = Math.max(...probed);
  const rim = (LEDGE_PROBES[probed.findLastIndex((height) => !fallsAway(over, height))] ?? 0) / PARKOUR.ledge.reach;
  const floor = ground.under(landing).radius;
  return { ledge: { from: state.position, to: scale(landing, fallsAway(radius, floor) ? over : floor), over, rim }, height: over - radius };
}

const besideHim = (state: WalkerState, forward: Vec3, ground: Ground): Profile => {
  const right = normalize(cross(forward, upOf(state)));
  return (ahead, aside) => ground.under(normalize(add(state.position, add(scale(forward, ahead), scale(right, aside))))).radius - length(state.position);
};

const edgeAhead = (state: WalkerState, forward: Vec3, ground: Ground): Rim | null => rimAhead(besideHim(state, forward, ground), 0, HANG.reach.lowest);

function reachesUp(state: WalkerState, intent: WalkerIntent, ground: Ground): boolean {
  if (!state.blocked || !state.grounded || intent.forward <= 0 || state.wading > 0) return false;
  if (intent.jump !== true && !isPushingOff(state.leap)) return false;
  const rim = edgeAhead(state, state.forward, ground);
  return rim !== null && rim.top <= HANG.jumpsTo;
}

export function isEdgeInReach(state: WalkerState, intent: WalkerIntent, ground: Ground): boolean {
  if (intent.forward <= 0) return false;
  const rim = edgeAhead(state, state.forward, ground);
  return rim !== null ? rim.top <= HANG.jumpsTo : ledgeMoveFor(ledgeAhead(state, state.forward, ground).height) !== null;
}

function takenHold(state: WalkerState, forward: Vec3, rim: Rim, ground: Ground): WalkerState {
  const right = normalize(cross(forward, upOf(state)));
  const heightAt = besideHim(state, forward, ground);
  const at = (ahead: number, aside: number, height: number): Vec3 => scale(normalize(add(state.position, add(scale(forward, ahead), scale(right, aside)))), length(state.position) + height);
  const grip = (aside: number): Vec3 => {
    const own = rimAhead(heightAt, aside, HANG.reach.lowest);
    const near = own !== null && Math.abs(own.ahead - rim.ahead) < HANG.handsApart && Math.abs(own.top - rim.top) < HANG.handsApart ? own : rim;
    return at(near.ahead, aside, near.top);
  };
  const weight = { ahead: -rim.ahead, up: HANG.tall - rim.top, aheadSpeed: Math.min(HANG.fastestIn, Math.max(0, state.speed)), upSpeed: state.grounded ? 0 : -state.fallSpeed * (state.fallSpeed < 0 ? HANG.catchKeeps : 1) };
  const hold = caught({ edge: at(rim.ahead, 0, rim.top), grips: { L: grip(HANG.handsApart), R: grip(-HANG.handsApart) }, lead: state.leap.lead, weight });
  return { ...state, forward, speed: 0, fallSpeed: 0, pitch: 0, blocked: false, grounded: false, slide: 0, feat: 'none', featProgress: 0, leap: NO_LEAP, air: 0, airJumps: 0, hold, jumpHeld: true, landing: null };
}

function heldOn(state: WalkerState, held: Hold, intent: WalkerIntent, seconds: number, ground: Ground): WalkerState {
  const wish: Wish = intent.forward > 0 || (intent.jump === true && !state.jumpHeld) ? 'up' : intent.turn !== 0 ? 'off' : 'stay';
  const { hold, weight, isUp } = stepHold(held, wish, seconds, gravityOf(ground, state.position));
  const up = normalize(add(held.edge, scale(state.forward, weight.ahead)));
  const floor = ground.under(up).radius;
  const isStanding = isUp && !fallsAway(length(held.edge), floor);
  const position = scale(up, isStanding ? floor : length(held.edge) + weight.up - HANG.tall);
  return {
    ...state,
    position,
    forward: normalize(tangentPart(state.forward, up)),
    speed: 0,
    fallSpeed: hold !== null || isUp ? 0 : -weight.upSpeed,
    grounded: isStanding,
    blocked: false,
    air: 0,
    hold,
    leap: hold === null && !isStanding ? fallingFrom(NO_LEAP) : NO_LEAP,
    jumpHeld: intent.jump === true && (state.jumpHeld || letsLeap(state.landing)),
    sinceSlide: state.sinceSlide + seconds,
  };
}

function sprungUp(state: WalkerState, forward: Vec3, rise: number, gravity: number): WalkerState {
  return { ...state, forward, speed: 0, fallSpeed: -Math.sqrt(2 * gravity * rise), blocked: true, grounded: false, slide: 0, leap: { ...thrown(attuned(state)), from: 0 }, jumpHeld: true, landing: null };
}

function wantsLedge(state: WalkerState, intent: WalkerIntent): boolean {
  return intent.forward > 0 && state.wading === 0 && (intent.jump === true || !state.grounded || state.speed >= PARKOUR.ledge.runningSpeed);
}

function ontoLedge(state: WalkerState, intent: WalkerIntent, forward: Vec3, ground: Ground): WalkerState | null {
  if (!wantsLedge(state, intent)) return null;
  const rim = edgeAhead(state, forward, ground);
  if (rim !== null && isWithinReach(rim.top)) return takenHold(state, forward, rim, ground);
  if (rim !== null) return state.grounded && rim.top <= HANG.springsTo ? sprungUp(state, forward, rim.top - HANG.reach.highest + HANG.springsPast, gravityOf(ground, state.position)) : null;
  const { ledge, height } = ledgeAhead(state, forward, ground);
  const move = ledgeMoveFor(height);
  if (move === null) return null;
  return { ...state, forward, speed: state.speed * move.keeps, fallSpeed: 0, blocked: false, grounded: false, slide: 0, feat: move.feat, featProgress: 0, ledge, leap: attuned({ ...state, grounded: false }), jumpHeld: intent.jump === true, landing: null };
}

function letFall(state: WalkerState, position: Vec3, seconds: number): WalkerState {
  const up = normalize(position);
  const crossing = length(tangentPart(sub(position, state.position), up)) / seconds;
  return { ...state, position, forward: normalize(tangentPart(state.forward, up)), speed: Math.min(crossing, Math.max(state.speed, PARKOUR.ledge.clearsAt)), fallSpeed: 0, grounded: false, ledge: null, leap: fallingFrom(NO_LEAP) };
}

function overLedge(state: WalkerState, ledge: Ledge, intent: WalkerIntent, seconds: number, ground: Ground): WalkerState {
  const progress = featProgress(state.feat, state.featProgress, seconds);
  const done = progress >= 1;
  const along = done ? ledge.to : ledgePoint(ledge, progress);
  const up = normalize(along);
  const floor = ground.under(up).radius;
  const position = scale(up, Math.max(length(along), floor));
  if (isPastItsRim(ledge, progress) && fallsAway(length(ledge.from), floor)) return letFall(state, position, seconds);
  return {
    ...state,
    position,
    forward: normalize(tangentPart(state.forward, up)),
    grounded: done,
    air: approach(state.air, done ? 0 : 1, seconds / AIRBORNE.settleSeconds),
    feat: done ? 'none' : state.feat,
    featProgress: done ? 0 : progress,
    ledge: done ? null : ledge,
    leap: done ? landedFrom(state.leap, 0, state.speed, 0) : { ...stepInAir(state.leap, false, Math.max(0, state.leap.landsIn - seconds), seconds), kick: null },
    jumpHeld: intent.jump === true && (state.jumpHeld || letsLeap(state.landing)),
    sinceSlide: state.sinceSlide + seconds,
  };
}

function featAfter(state: WalkerState, started: Feat | null, landedAt: number, seconds: number): { readonly feat: Feat; readonly featProgress: number } {
  if (started !== null) return { feat: started, featProgress: 0 };
  if (landedAt > 0) return { feat: 'none', featProgress: 0 };
  const progress = featProgress(state.feat, state.featProgress, seconds, state.leap.landsIn);
  return progress >= 1 ? { feat: 'none', featProgress: 0 } : { feat: state.feat, featProgress: progress };
}

function againstWind(headwind: number): number {
  return 1 - HEADWIND.slows * Math.max(0, headwind);
}

function driftIn(headwind: number, state: WalkerState): number {
  if (!state.grounded || state.blocked || swimming(state)) return 0;
  const past = Math.max(0, (Math.abs(headwind) - HEADWIND.holdsBelow) / (1 - HEADWIND.holdsBelow));
  return -Math.sign(headwind) * HEADWIND.drift * past;
}

const withArmsLed = (state: WalkerState, seconds: number): WalkerState => ({ ...state, leapArms: state.hold === null ? ledArms(state.leapArms, leapMotion(state.leap), seconds) : ARMS_AT_REST });

export function stepWalker(state: WalkerState, intent: WalkerIntent, seconds: number, land: Ground, sea = -Infinity): WalkerStep {
  const ground = footingIn(land, sea);
  const walked = moved(state, intent, seconds, land, ground, sea);
  const isFree = walked.hold === null && walked.ledge === null;
  return { state: withArmsLed(isFree ? carriedOn(walked, ground, highestStepFor(walked), seconds) : { ...walked, drift: NO_DRIFT }, seconds) };
}

function moved(state: WalkerState, intent: WalkerIntent, seconds: number, land: Ground, ground: Ground, sea: number): WalkerState {
  if (state.hold !== null) return heldOn(state, state.hold, intent, seconds, ground);
  if (state.ledge !== null) return overLedge(state, state.ledge, intent, seconds, ground);
  const up = upOf(state);
  const radius = length(state.position);
  const gravity = gravityOf(ground, state.position);
  const slick = ground.slickAt?.(state.position) ?? NOT_SLICK;
  const gliding = keepsSliding(state, intent, slick);
  const slid = gliding ? slideStep(skidOf(state), { ...intent, speed: boostedInto(state, state.speed), slope: state.slope, sideSlope: state.sideSlope, gravity, slick }, seconds) : null;
  const forward = normalize(tangentPart(rotateAround(state.forward, up, -(slid?.turned ?? intent.turn * TURN_RATE * seconds)), up));
  const pace = approach(state.pace, paceOnSlope(state.slope * Math.sign(intent.forward)), PACE_CHANGE * seconds);
  const headwind = intent.headwind ?? 0;
  const strolling = intent.forward === 0 ? driftIn(headwind, state) : WALK_SPEED * intent.forward * againstWind(headwind) * pace * (1 - WADING_DRAG * state.wading) * (state.blocked ? 0 : 1);
  const targetSpeed = swimming(state) ? Math.max(-SWIM.speed, Math.min(SWIM.speed, strolling)) : strolling;
  const driven = slid !== null ? slid.speed : drivenSpeed(state, targetSpeed, gravity, seconds);
  const isUpward = reachesUp(state, intent, ground);
  const off = leapingOn(state, intent, driven, seconds, isUpward);
  let speed = off.ahead;
  const onward = normalize(add(state.position, scale(forward, speed * seconds)));
  const ahead = ground.under(onward);
  const heading = Math.sign(speed || intent.forward);
  const room = intent.comesClose ? WALL_ROOM.closeTo : WALL_ROOM;
  const feelerAt = (further: number): Vec3 => normalize(add(state.position, scale(forward, heading * (further + (heading > 0 ? room.ahead : room.behind)))));
  const feelers = state.blocked ? WALL_ROOM.feelsAgainAt.map(feelerAt) : [feelerAt(Math.abs(speed) * seconds)];
  const feeler = feelers.reduce((highest, next) => (ground.under(next).radius > ground.under(highest).radius ? next : highest));
  const swept = slick.share > 0 ? Math.abs(state.slope * speed) * seconds * SWEEPS : 0;
  const isWall = ground.under(feeler).radius > radius + STEP_UP + swept || (!state.grounded && isEdgeInTheAir(ground.under(feeler).radius, radius, ground.under(up).radius));
  const loose = (direction: Vec3): number => ground.looseAt?.(direction) ?? 0;
  const blocked = heading !== 0 && isWall && (!state.grounded || ground.under(feeler).radius - loose(feeler) > radius - loose(up) + STEP_UP + swept);
  const climbing = blocked && heading > 0 ? ontoLedge(state, intent, forward, ground) : null;
  if (climbing !== null) return climbing;
  const direction = blocked ? up : onward;
  const here = blocked ? ground.under(up) : ahead;
  if (blocked) speed = 0;

  const launched = off.up !== null && (!blocked || isUpward);
  const keepsFooting = state.grounded && !launched && radius - here.radius <= STEP_DOWN + swept;
  const kicked = state.grounded ? null : kickSpeed(off.leap, state.fallSpeed, PARKOUR.jump.airSpeed, seconds);
  const falling = launched ? gravity * off.late - off.up : (kicked ?? state.fallSpeed + gravity * seconds);
  const sinking = keepsFooting ? Math.abs(speed) + STEPS_DOWN_AT : falling;
  const reached = radius - sinking * (launched ? off.late : seconds);
  const height = Math.max(here.radius, reached);
  const grounded = keepsFooting || (height === here.radius && !launched);
  const landedAt = grounded && !state.grounded ? falling : 0;
  const newUp = direction;
  const position = scale(newUp, height);
  const facing = normalize(tangentPart(forward, newUp));
  const slope = gradeAlong(position, facing, ground);
  const depth = sea - land.under(newUp).radius;
  const aside = normalize(cross(facing, newUp));
  const sideSlope = gradeAlong(position, aside, ground);
  const isLandingSoon = landedAt > 0 || (!grounded && off.leap.landsIn <= COMING_DOWN.reachesFor + seconds);
  const meets: Approach = { down: grounded ? landedAt : falling, ahead: speed, slope, sideSlope, pitch: state.pitch, ...(isLandingSoon ? landingGround(position, facing, aside, ground) : OPEN_GROUND) };
  const isDry = depth <= 0 && !blocked;
  const landing = landedAt > 0 && isDry ? touchedDown(state.landing, meets, state.lastLanding, off.leap.lead, centreOf(off.leap)) : grounded && isDown(state.landing) && !isPushingOff(off.leap) && !blocked ? stepLanding(state.landing, { moves: intent.forward !== 0 || intent.jump === true, speed }, seconds) : null;
  if (landing !== null && landedAt > 0) speed = keptAhead(landing.kind, meets);
  const leap = landing !== null && landedAt > 0 ? NO_LEAP : landedAt > 0 ? landedFrom(off.leap, landedAt, speed, (here.radius - reached) / landedAt, stepAhead(position, facing, speed, ground)) : grounded || off.leap.stage !== 'flying' ? off.leap : { ...off.leap, landsIn: landsIn({ position, forward: facing, speed, fallSpeed: falling }, ground) };
  const strides = swimming(state) ? strokeRate(speed) : phaseRate(speed, slope) * Math.sign(speed || 1);
  return {
    position,
    forward: facing,
    speed,
    drift: state.drift,
    fallSpeed: grounded ? 0 : falling,
    phase: fraction(state.phase + phaseStep(leap, state.phase, speed, gliding || !grounded ? 0 : strides * seconds, seconds)),
    blocked,
    grounded,
    slope,
    sideSlope,
    pace,
    slide: approach(state.slide, gliding ? 1 : 0, seconds / SLIDE.settleSeconds),
    swim: approach(state.swim, depth >= SWIM.depth ? 1 : 0, seconds / SWIM.settleSeconds),
    wading: Math.max(0, Math.min(1, depth / SWIM.depth)),
    slideSpent: intent.slide === true && (state.slideSpent || (state.slide > 0 && state.grounded && !gliding)),
    air: approach(state.air, grounded ? 0 : 1, seconds / AIRBORNE.settleSeconds),
    airJumps: grounded ? 0 : off.airJumps,
    jumpHeld: intent.jump === true && (state.jumpHeld || letsLeap(state.landing)),
    sinceSlide: gliding ? 0 : state.sinceSlide + seconds,
    ledge: null,
    leap: armsBesideWall(leap, blocked, seconds),
    leapArms: state.leapArms,
    skid: slid?.skid ?? state.skid,
    hold: null,
    landing: grounded || !isDry ? landing : reachedFor({ landing: state.landing, last: state.lastLanding, lead: leap.lead, landsIn: leap.landsIn }, { ...meets, down: falling + gravity * leap.landsIn }, seconds),
    pitch: grounded ? 0 : state.pitch,
    lastLanding: landing?.kind ?? state.lastLanding,
    ...featAfter(state, blocked ? null : off.feat, landedAt, seconds),
  };
}

export function headingToward(state: WalkerState, target: Vec3): number {
  const up = upOf(state);
  const flat = tangentPart(target, up);
  const right = rightOf(state);
  return Math.atan2(dot(flat, right), dot(flat, state.forward));
}
