/** @central How a hoverboard moves: a plank on an invisible magnetic spring over the shape that physics/skate-field.ts finds. The spring pushes off that shape along its normal and holds back only weakly, so a ramp throws the board and nothing glues it to a wall; it climbs a wall with the speed it has and comes down with the speed it earns. Along the board the speed runs on a smoothstep: HOVER.paces says which speed each way of pushing ends at and how long the whole curve takes, and braking runs it backwards, so the speed eases in and out and meets no wall at the top. The nose turns first and the momentum carries on: physics/board-grip.ts says how hard the ground can push the board aside, so the way bends after the nose, late at speed and on snow, and the nose is drawn back to the way. That push costs speed, and the rider leans into it. A slide is less grip with the nose turned in; it fills `charge`, which is paid back as a surge. `lean` and `slipOf` are positive to the right. In the air the same keys turn the board about itself, and while none is pressed it does a trick of its own (physics/trick-flight.ts) that fits the air there is; the turning goes about the middle of the rider, not about the board. Whoever comes down too far from both the slope and the upright `bails`. The landing gives back a board that points along its way, whichever end leads. Inside, `withinTheRoom` lets nobody come faster to the stone than what is left before it allows, on all sides and overhead. All of it works as on flat land and is carried round the planet step by step, so no speed ever leaves the ground for an orbit. */
import { shareOfSmoothstep, smoothstep } from '../math/smoothstep.ts';
import { turnBetween } from '../math/quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { type BoardTrickName, trickAt } from '../anim/board-tricks.ts';
import { begun, chosen, flownOn, forecast, remembered, type TrickFlight } from './trick-flight.ts';
import { momentumOf, PERSON, pushedOn, ratesOf, restingSpin, type Spin, type SpinBuild, type SpinShape, steppedSpin, windsToward } from '../mappings/rigging/index.ts';
import { heldAside } from './board-grip.ts';
import { roomToward, RIDE_ROOM } from './ride-room.ts';
import { feltSurface, type RadiusToward, NOTHING_FELT, type SkateMemory, type SkateSurface } from './skate-field.ts';

export const HOVER = {
  paces: { top: 145 / 7, cruises: 13, gathersIn: 3.6, surgesIn: 1.7, stopsIn: 1.5, settles: 0.7, shedsAbove: 1.5, driverless: { quickens: 2.6, rollsBack: 0.3 } },
  climbs: { wholly: 0.72, notAt: 0.35, holdsFrom: 1, overLand: [0.6, 2.4] },
  hangs: { still: 0.34, fast: 0.6, fastBy: 16, crouched: 0.16 },
  spring: { still: 1.5, fast: 2.4, damped: 0.42, hardest: 190, presses: 0.8 },
  holds: { still: 9, fast: 11, until: 1.5 },
  water: { hangs: 0.68, spring: 0.62, sinksIn: 3.5, jet: { spoolsIn: 0.6, from: 0.45, most: 1.3, raisesNose: 0.11 } },
  cushions: { pushes: 70, from: 0.35 },
  clears: 0.1,
  surge: { lasts: 1.3, fillsAt: 0.55 },
  coasts: { steady: 0.35, perSpeed: 0.05 },
  backs: { most: 2, push: 4 },
  grip: { rides: 5.5, slidesFrom: 3, scrubs: 0.55, scrubsSliding: 0.3 },
  turns: { quickest: 1.9, hardest: 24, slides: 1.8, eases: 7, rights: 1.3, rightsSliding: 0.5 },
  slips: 1.15,
  leans: { most: 0.62, perPush: 0.55, follows: 9 },
  leaps: { least: 2.8, most: 7.2, fillsIn: 0.55 },
  air: { spins: 6.2, flips: 5.2, rolls: 5.6, quickens: 7, settles: 3.2, from: 0.08, steers: 2.5, middle: 0.95, lifts: 7, levels: 4, looseAbove: 2, triesFor: 0.5 },
  lands: { clean: 0.45, rough: 1.25, bails: 1.05, keeps: 0.55, wobbles: 1.1 },
  walls: { rises: 0.9, bounces: 0.12, keeps: 0.9, feels: 0.45, lifts: 0.5, over: 3, mostUp: 18, paysBack: 24 },
  stone: { nears: 1.6, quickest: 26, backsOff: 4, givesBack: 0.2, feels: [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2] },
  trunks: { looks: [0.08, 0.2, 0.4, 0.7], beside: 0.55, lanes: 5, pushes: 45, fullBy: 9, high: 0.9, glances: { by: [0.35, 0.7, 1.05, 1.4, 1.9, 2.5], clears: 0.6 }, crashes: { from: 12, boardKeeps: 0.3 } },
  travels: 1.5,
  swaps: 1.5,
} as const;

export interface RiderAsk {
  readonly steer: number;
  readonly throttle: number;
  readonly surges: boolean;
  readonly crouches: boolean;
  readonly slides: boolean;
  readonly isDriverless?: true;
  readonly shape?: SpinShape;
  readonly tricks?: readonly BoardTrickName[];
}

export const NO_RIDER_ASK: RiderAsk = { steer: 0, throttle: 0, surges: false, crouches: false, slides: false };

export interface RideLand {
  readonly heightAt: RadiusToward;
  readonly gravity: number;
  readonly roomOver?: (floor: Vec3, most: number) => number;
  readonly isTrunk?: (point: Vec3) => boolean;
  readonly isSolid?: (point: Vec3) => boolean;
  readonly holds?: number;
  readonly isWater?: boolean;
}

export interface RideState {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly up: Vec3;
  readonly nose: Vec3;
  readonly isSwitch: boolean;
  readonly turning: number;
  readonly crouch: number;
  readonly sliding: number;
  readonly charge: number;
  readonly surging: number;
  readonly airFor: number;
  readonly spin: Vec3;
  readonly winding: Spin;
  readonly turned: Vec3;
  readonly lean: number;
  readonly load: number;
  readonly overWater: number;
  readonly jet: number;
  readonly wobble: number;
  readonly clearance: number;
  readonly normal: Vec3;
  readonly way: Vec3;
  readonly trick: TrickFlight | null;
  readonly lately: readonly BoardTrickName[];
  readonly isSteered: boolean;
  readonly isDeckTurned: boolean;
  readonly level: Vec3;
  readonly swings: number;
  readonly memory: SkateMemory;
}

export interface RideStep {
  readonly state: RideState;
  readonly struck: number;
  readonly landed: number;
  readonly bails: boolean;
}

export const OPEN_SHAPE: SpinShape = { inertia: [0.142, 0.049, 0.129], whirl: [0, 0, 0] };
export const SPIN_BUILD: SpinBuild = { hinges: PERSON.turns, windsFullyAt: [HOVER.air.flips * 0.142, HOVER.air.spins * 0.049, HOVER.air.rolls * 0.129], windsPast: 1.5 };
const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const mixed = (from: number, to: number, share: number): number => from + (to - from) * share;
const toward = (value: number, goal: number, most: number): number => value + clamp(goal - value, -most, most);
const follows = (perSecond: number, seconds: number): number => 1 - Math.exp(-perSecond * seconds);
const onPlane = (vector: Vec3, normal: Vec3): Vec3 => sub(vector, scale(normal, dot(vector, normal)));
const heading = (vector: Vec3, normal: Vec3, otherwise: Vec3): Vec3 => {
  const flat = onPlane(vector, normal);
  if (length(flat) > 1e-4) return normalize(flat);
  const other = onPlane(otherwise, normal);
  return length(other) > 1e-4 ? normalize(other) : anyPerpendicular(normal);
};
const leantAlong = (nose: Vec3, top: Vec3, normal: Vec3, otherwise: Vec3): Vec3 => heading(sub(nose, scale(normal, dot(nose, top) / Math.max(0.2, dot(normal, top)))), top, otherwise);
const tiltedToward = (from: Vec3, to: Vec3, share: number): Vec3 => normalize(add(from, scale(sub(to, from), share)));

export function slipOf({ velocity, nose, normal, way, airFor }: Pick<RideState, 'velocity' | 'nose' | 'normal' | 'way' | 'airFor'>): number {
  const flat = onPlane(velocity, normal);
  if (airFor > 0 || length(flat) < 1) return 0;
  const ahead = heading(nose, normal, way);
  return Math.atan2(dot(flat, cross(normal, ahead)), dot(flat, ahead));
}

export const paceShare = (speed: number): number => clamp(speed / HOVER.paces.top, 0, 1);
export const isOffTheField = ({ airFor }: Pick<RideState, 'airFor'>): boolean => airFor > HOVER.air.from;

export function setOff(at: Vec3, nose: Vec3, velocity: Vec3 = [0, 0, 0]): RideState {
  const up = normalize(at);
  const ahead = normalize(tangentPart(nose, up));
  return { at, velocity, up, nose: ahead, isSwitch: false, turning: 0, crouch: 0, sliding: 0, charge: 0, surging: 0, airFor: 0, spin: [0, 0, 0], winding: restingSpin(SPIN_BUILD), turned: [0, 0, 0], lean: 0, load: 1, overWater: 0, jet: 0, wobble: 0, clearance: 0, normal: up, way: ahead, trick: null, lately: [], isSteered: false, isDeckTurned: false, level: up, swings: 0, memory: NOTHING_FELT };
}

export const swungOut = ({ up, level, swings }: RideState): Vec3 => scale(sub(level, up), HOVER.air.middle * swings);

const hangingAt = (speed: number, crouch: number, overWater: number): number => (mixed(HOVER.hangs.still, HOVER.hangs.fast, smoothstep(0, HOVER.hangs.fastBy, speed)) - HOVER.hangs.crouched * crouch) * mixed(1, HOVER.water.hangs, overWater);

function springOff(surface: SkateSurface, clearance: number, { at, velocity, crouch, overWater }: RideState, gravity: number): { readonly push: number; readonly held: number } {
  const { spring, holds, cushions } = HOVER;
  const speed = length(velocity);
  const fast = smoothstep(0, HOVER.hangs.fastBy, speed);
  const hangs = hangingAt(speed, crouch, overWater);
  const closing = dot(velocity, surface.normal);
  const held = 1 - smoothstep(hangs + 0.25, hangs + holds.until, clearance);
  const stiff = 2 * Math.PI * mixed(spring.still, spring.fast, fast) * mixed(1, HOVER.water.spring, overWater);
  const wanted = gravity * dot(surface.normal, normalize(at)) + stiff * stiff * Math.min(spring.presses, hangs - clearance) - 2 * spring.damped * stiff * closing;
  const nears = clearance - hangs * cushions.from;
  const stops = closing < 0 && nears > 0 ? (closing * closing) / (2 * Math.max(0.05, nears)) : 0;
  const cushion = stops > cushions.pushes ? stops : 0;
  return { push: clamp(Math.max(wanted * (wanted > 0 ? held : 1), cushion), -mixed(holds.still, holds.fast, fast) * held, spring.hardest), held };
}

function trunkAhead({ at, velocity, up }: RideState, isTrunk: NonNullable<RideLand['isTrunk']>): Vec3 | null {
  const speed = length(velocity);
  if (speed < 1) return null;
  const way = scale(velocity, 1 / speed);
  const side = normalize(cross(up, way));
  const { looks, beside, lanes, high, pushes, fullBy } = HOVER.trunks;
  for (const look of looks) {
    const ahead = add(add(at, scale(velocity, look)), scale(up, high));
    const isShut = (lane: number): boolean => isTrunk(add(ahead, scale(side, lane * beside)));
    const [left, middle, right] = [isShut(1), isShut(0), isShut(-1)];
    if (!right && !middle && !left) continue;
    const isOpenTo = (sign: number, lane: number): boolean => !isShut(sign * lane) && !isShut(sign * (lane + 1));
    const nearest = Array.from({ length: lanes }, (_, lane) => lane + 1).find((lane) => isOpenTo(1, lane) || isOpenTo(-1, lane)) ?? lanes;
    const away = isOpenTo(1, nearest) && !(left && isOpenTo(-1, nearest)) ? 1 : -1;
    return scale(side, (away * pushes * Math.min(1, speed / fullBy)) / (1 + look * 4));
  }
  return null;
}

function roundTheTrunk(at: Vec3, way: Vec3, over: Vec3, leansTo: number, isTrunk: NonNullable<RideLand['isTrunk']>): number {
  const { glances, high } = HOVER.trunks;
  const isOpen = (angle: number): boolean => !isTrunk(add(add(at, scale(over, high)), scale(rotateAround(way, over, angle), glances.clears)));
  return glances.by.flatMap((angle) => [angle * leansTo, -angle * leansTo]).find(isOpen) ?? Math.PI;
}

interface Drive {
  readonly throttle: number;
  readonly surges: boolean;
  readonly isPaidBack: boolean;
  readonly quickens: number;
  readonly rollsBack: number;
}

const RIDDEN = { quickens: 1, rollsBack: 0 };

function jetOf(before: RideState, { isWater = false }: RideLand, isThrusting: boolean, seconds: number): Pick<RideState, 'overWater' | 'jet'> {
  const { sinksIn, jet } = HOVER.water;
  return {
    overWater: before.overWater + ((isWater ? 1 : 0) - before.overWater) * follows(sinksIn, seconds),
    jet: toward(before.jet, isWater && isThrusting ? 1 : 0, seconds / jet.spoolsIn),
  };
}

const jetPush = ({ overWater, jet }: RideState): number => mixed(1, mixed(HOVER.water.jet.from, HOVER.water.jet.most, smoothstep(0, 1, jet)), overWater);

const isPushed = ({ throttle, surges, isPaidBack }: Drive): boolean => throttle > 0 || surges || isPaidBack;

function paced(along: number, drive: Drive, held: number, seconds: number): number {
  const { top, cruises, gathersIn, surgesIn, stopsIn, settles } = HOVER.paces;
  const { steady, perSpeed } = HOVER.coasts;
  const { throttle, surges, isPaidBack, rollsBack } = drive;
  if ((throttle < 0 && !isPaidBack) || (isPushed(drive) && along < -rollsBack)) {
    const from = Math.max(top, Math.abs(along));
    return Math.sign(along) * from * smoothstep(0, 1, shareOfSmoothstep(Math.abs(along) / from) - (held * seconds) / stopsIn);
  }
  if (!isPushed(drive)) return toward(along, 0, (steady + perSpeed * Math.abs(along)) * Math.min(1, held + 0.1) * seconds);
  const goal = surges || isPaidBack ? top : cruises * throttle;
  if (along >= goal) return mixed(along, goal, follows(settles * held, seconds));
  return goal * smoothstep(0, 1, shareOfSmoothstep(Math.max(0, along) / goal) + (held * seconds) / (isPaidBack ? surgesIn : gathersIn));
}

function weightAlong(nose: Vec3, { normal, height, floor }: SkateSurface, up: Vec3, gravity: number): number {
  const { wholly, notAt, overLand } = HOVER.climbs;
  return gravity * Math.max(0, dot(nose, up)) * smoothstep(notAt, wholly, dot(normal, up)) * (1 - smoothstep(...overLand, height - floor));
}

function ridden(before: RideState, ask: RiderAsk, surface: SkateSurface, land: RideLand, held: number, seconds: number): Pick<RideState, 'velocity' | 'nose' | 'turning' | 'sliding' | 'charge' | 'surging' | 'lean'> {
  const { grip, turns, surge, backs } = HOVER;
  const { normal } = surface;
  const rising = dot(before.velocity, normal);
  const flat = onPlane(before.velocity, normal);
  const speed = length(flat);
  const ahead = heading(before.nose, normal, before.way);
  const brakesInTurn = !ask.isDriverless && ask.throttle < 0 && Math.abs(ask.steer) > 0.3;
  const wantsSlide = (ask.slides || brakesInTurn) && speed > grip.slidesFrom ? 1 : 0;
  const sliding = toward(before.sliding, wantsSlide, seconds * (wantsSlide ? 5 : 3));
  const slip = slipOf({ ...before, normal, airFor: 0 });
  const easiest = Math.min(turns.quickest, turns.hardest / Math.max(1, speed));
  const rights = mixed(turns.rights, turns.rightsSliding, sliding) * slip * smoothstep(0, grip.slidesFrom, speed);
  const wantedTurn = -ask.steer * easiest * mixed(1, turns.slides, sliding) + rights;
  const turning = before.turning + (wantedTurn - before.turning) * follows(turns.eases, seconds);

  const slipsOn = Math.sign(turning) === -Math.sign(slip) ? 1 - smoothstep(HOVER.slips * 0.8, HOVER.slips, Math.abs(slip)) : 1;
  const nose = normalize(rotateAround(ahead, normal, turning * seconds * slipsOn * held));
  const beside = cross(normal, nose);
  const [along, aside] = [dot(flat, nose), dot(flat, beside)];
  const holds = held * heldAside({ holds: ask.isDriverless ? undefined : land.holds, slip, sliding, lean: before.lean });
  const caught = toward(aside, 0, Math.min(Math.abs(aside) * (1 - Math.exp(-grip.rides * held * seconds)), holds * seconds));
  const kept = Math.hypot(along, caught);
  const scrubbed = mixed(grip.scrubs, grip.scrubsSliding, sliding);
  const carries = speed > 1e-3 ? (kept + (speed - kept) * (1 - scrubbed)) / Math.max(1e-3, kept) : 1;

  const charge = clamp(before.charge + (sliding > 0.5 && Math.abs(slip) > 0.15 ? surge.fillsAt * Math.abs(slip) * 1.6 : sliding > 0.1 ? 0 : -2) * seconds, 0, 1);
  const isPaidBack = !ask.isDriverless && before.sliding > 0.1 && sliding <= 0.1 && before.charge > 0.15;
  const surging = isPaidBack ? before.charge : Math.max(0, before.surging - (held * seconds) / surge.lasts);
  const drive: Drive = { throttle: brakesInTurn ? 0 : ask.throttle, surges: ask.surges, isPaidBack: surging > 0, ...(ask.isDriverless ? HOVER.paces.driverless : RIDDEN) };
  const backsUp = drive.throttle < 0 && along < 0.3 && along > -backs.most;
  const [onward, whole] = [along * carries, kept * carries];
  const gains = (from: number): number => paced(from, drive, held, seconds * drive.quickens * (isPushed(drive) ? jetPush(before) : 1)) - from;
  const climbing = drive.throttle > 0 && onward > -HOVER.climbs.holdsFrom ? weightAlong(nose, surface, normalize(before.at), land.gravity) * held * seconds : 0;
  const isDriven = backsUp || isPushed(drive);
  const fades = isDriven || whole < 1e-3 ? 1 : 1 + gains(whole) / whole;
  const driven = backsUp ? onward - backs.push * held * seconds : isDriven ? onward + gains(onward < 0 ? onward : whole) + climbing : onward * fades;
  const velocity = add(scale(normal, rising), add(scale(nose, driven), scale(beside, caught * carries * fades)));
  const bears = (aside - caught) / Math.max(seconds, 1e-3);
  const wantsLean = clamp(Math.atan((bears / Math.max(4, land.gravity)) * HOVER.leans.perPush), -HOVER.leans.most, HOVER.leans.most);
  const lean = before.lean + (wantsLean - before.lean) * follows(HOVER.leans.follows, seconds);
  return { velocity, nose, turning, sliding, charge: isPaidBack ? 0 : charge, surging, lean };
}

const STILL: Vec3 = [0, 0, 0];
const unwound = (winding: Spin, seconds: number): Spin => steppedSpin(winding, STILL, STILL, SPIN_BUILD, seconds);

function tumbled({ up, nose, winding, turned, velocity, way }: RideState, ask: RiderAsk, normal: Vec3, seconds: number): Pick<RideState, 'up' | 'nose' | 'spin' | 'winding' | 'turned'> {
  const { spins, flips, rolls, quickens, settles } = HOVER.air;
  const isTricking = ask.crouches;
  const wanted: Vec3 = isTricking ? [ask.throttle * flips, 0, ask.steer * rolls] : [0, -ask.steer * spins, 0];
  const momentum = pushedOn(winding.momentum, momentumOf(wanted, OPEN_SHAPE), follows(quickens, seconds));
  const next = ratesOf(momentum, ask.shape ?? OPEN_SHAPE);
  const side = cross(up, nose);
  const about = add(add(scale(side, next[0]), scale(up, next[1])), scale(nose, next[2]));
  const angle = length(about) * seconds;
  const through = (direction: Vec3): Vec3 => (angle < 1e-7 ? direction : rotateAround(direction, normalize(about), angle));
  const [top, ahead] = [through(up), through(nose)];
  const isLeftAlone = Math.hypot(...wanted) < 0.1;
  const calms = isLeftAlone ? follows(settles, seconds) : 0;
  const level = dot(top, normal) > -0.9 ? tiltedToward(top, normal, calms) : normalize(add(top, scale(ahead, calms)));
  const straight = heading(length(velocity) > 2 ? velocity : way, level, ahead);
  const leads = dot(ahead, straight) < 0 ? scale(straight, -1) : straight;
  return { up: level, nose: heading(tiltedToward(ahead, leads, calms), level, ahead), spin: next, winding: steppedSpin(winding, momentum, windsToward(momentum, SPIN_BUILD), SPIN_BUILD, seconds), turned: [turned[0] + next[0] * seconds, turned[1] + next[1] * seconds, turned[2] + next[2] * seconds] };
}

type Turned = Pick<RideState, 'up' | 'nose' | 'spin' | 'winding' | 'turned' | 'trick' | 'lately' | 'isSteered' | 'isDeckTurned'>;

const takesOver = ({ steer, crouches, slides }: RiderAsk): boolean => steer !== 0 || crouches || slides;

function turnedAloft(state: RideState, ask: RiderAsk, land: RideLand, seconds: number): Turned {
  const isSteered = state.isSteered || takesOver(ask);
  const lookAhead = (): ReturnType<typeof forecast> => forecast(state.at, state.velocity, land);
  const mayBegin = !isSteered && !state.trick && (ask.tricks?.length ?? 0) > 0 && state.airFor < HOVER.air.triesFor;
  const seen = mayBegin ? lookAhead() : null;
  const name = seen && chosen(seen, ask.tricks ?? [], state.lately);
  const trick = isSteered ? null : name ? begun(name, seen, state, state.isSwitch ? -1 : 1) : state.trick;
  const level = { up: state.normal, nose: heading(scale(state.way, dot(state.way, trick?.nose ?? state.nose) < 0 ? -1 : 1), state.normal, state.nose) };
  const flown = trick && flownOn(trick, level, lookAhead, seconds);
  const lately = name ? remembered(state.lately, name) : state.lately;
  if (!flown) return { ...tumbled(state, ask, state.normal, seconds), trick: null, lately, isSteered: isSteered || trick !== null, isDeckTurned: state.isDeckTurned };
  const { up, nose, spin, turnsDeck } = flown;
  const momentum = momentumOf(spin, ask.shape ?? OPEN_SHAPE);
  const moment = flown.flight && trickAt(flown.flight.name, flown.flight.share, flown.flight.lead);
  const wishes: Vec3 = moment ? [moment.gesture.nods, moment.gesture.twists * moment.way, 0] : STILL;
  return { up, nose, spin, winding: steppedSpin(state.winding, momentum, wishes, SPIN_BUILD, seconds), turned: add(state.turned, scale(spin, seconds)), trick: flown.flight, lately, isSteered, isDeckTurned: state.isDeckTurned !== turnsDeck };
}

function upTheWall(before: RideState, velocity: Vec3, sunk: number, near: number, { heightAt, gravity }: RideLand): { readonly velocity: Vec3; readonly into: number } {
  const { feels, bounces, keeps, lifts, over, mostUp } = HOVER.walls;
  const up = normalize(before.at);
  const way = heading(velocity, up, before.way);
  const side = cross(up, way);
  const felt = (direction: Vec3): number => Math.min(3, heightAt(normalize(add(before.at, scale(direction, feels))), near) - length(before.at));
  const [ahead, behind, right, left] = [felt(way), felt(scale(way, -1)), felt(side), felt(scale(side, -1))];
  const climbs = add(scale(way, ahead - behind), scale(side, right - left));
  const wall = length(climbs) > 0.05 ? normalize(climbs) : way;
  const into = Math.max(0, dot(velocity, wall));
  const needed = Math.sqrt(2 * gravity * (sunk + over));
  const rises = Math.max(0, Math.min(into * lifts, needed, mostUp) - Math.max(0, dot(velocity, up)));
  return { velocity: add(scale(sub(velocity, scale(wall, into * (1 + bounces))), keeps), scale(up, rises)), into };
}

function comingUpTo(velocity: Vec3, stone: Vec3, gap: number): Vec3 {
  const { nears, quickest, backsOff } = HOVER.stone;
  const closes = dot(velocity, stone);
  const most = gap < 0 ? backsOff * Math.max(-1, gap / nears) : quickest * (1 - Math.exp(-gap / nears));
  return closes > most ? add(velocity, scale(stone, most - closes)) : velocity;
}

function withinTheRoom(velocity: Vec3, { at, nose }: RideState, { normal }: SkateSurface, { isSolid, roomOver }: RideLand): Vec3 {
  if (!isSolid || !roomOver) return velocity;
  const ahead = heading(velocity, normal, nose);
  const side = cross(normal, ahead);
  const chest = add(at, scale(normal, RIDE_ROOM.eye));
  const ways = HOVER.stone.feels.map((angle) => add(scale(ahead, Math.cos(angle)), scale(side, Math.sin(angle))));
  const beside = ways.reduce((held, way) => comingUpTo(held, way, roomToward(isSolid, chest, way)), velocity);
  return comingUpTo(beside, normal, roomToward(isSolid, chest, normal, RIDE_ROOM.headroom - RIDE_ROOM.eye));
}

function carriedRound(state: RideState, at: Vec3): RideState {
  const turn = turnBetween(state.at, at);
  const through = (direction: Vec3): Vec3 => rotateByQuaternion(turn, direction);
  return { ...state, at, velocity: through(state.velocity), up: normalize(through(state.up)), nose: normalize(through(state.nose)), normal: through(state.normal), level: normalize(through(state.level)), way: normalize(tangentPart(through(state.way), normalize(at))) };
}

export function stepRide(before: RideState, ask: RiderAsk, land: RideLand, seconds: number): RideStep {
  const { leaps, lands, walls, clears, travels, } = HOVER;
  const over = normalize(before.at);
  const speed = length(before.velocity);
  const way = speed > travels ? heading(before.velocity, over, before.way) : tiltedToward(before.way, heading(before.nose, over, before.way), follows(6, seconds));
  const surface = feltSurface({ at: before.at, way: normalize(tangentPart(way, over)), speed, gravity: land.gravity, seconds, upright: dot(before.up, over), heightAt: land.heightAt, ...(land.roomOver && { roomOver: land.roomOver }) }, before.memory);
  const clearance = (length(before.at) - surface.height) * dot(surface.normal, over);
  const wasOff = isOffTheField(before);
  const isLoose = before.trick !== null || (wasOff && before.isSteered && length(before.at) - surface.floor > HOVER.air.looseAbove);
  const { push, held } = isLoose ? { push: 0, held: 0 } : springOff(surface, clearance, before, land.gravity);
  const airFor = held < 0.4 ? before.airFor + seconds : 0;
  const hasLanded = wasOff && airFor === 0;
  const askew = hasLanded ? Math.acos(clamp(Math.max(dot(before.up, surface.normal), dot(before.up, over)), -1, 1)) : 0;
  if (askew > lands.bails) {
    const falling = { ...before, ...tumbled(before, NO_RIDER_ASK, surface.normal, seconds), velocity: add(before.velocity, scale(over, -land.gravity * seconds)) };
    return { state: carriedRound(falling, add(before.at, scale(falling.velocity, seconds))), struck: 0, landed: 0, bails: true };
  }

  let state: RideState = { ...before, ...jetOf(before, land, airFor === 0 && (ask.throttle > 0 || ask.surges || before.surging > 0), seconds), way, airFor, swings: before.swings + ((airFor > 0 ? 1 : 0) - before.swings) * follows(HOVER.air.lifts, seconds), level: tiltedToward(before.level, before.trick?.up ?? surface.normal, follows(HOVER.air.levels, seconds)), normal: surface.normal, clearance, memory: surface.memory, wobble: before.wobble * Math.exp(-3 * seconds), load: before.load + ((push + land.gravity * (1 - held)) / Math.max(1, land.gravity) - before.load) * follows(14, seconds) };
  if (hasLanded) {
    const rough = smoothstep(lands.clean, lands.rough, askew);
    state = { ...state, velocity: scale(state.velocity, mixed(1, lands.keeps, rough)), wobble: Math.max(state.wobble, rough * lands.wobbles), spin: [0, 0, 0], turned: [0, 0, 0], trick: null, isSteered: false };
  }
  const isBackward = !ask.isDriverless && airFor === 0 && ask.throttle >= 0 && dot(heading(before.nose, surface.normal, before.way), onPlane(before.velocity, surface.normal)) < -(hasLanded ? 0.5 : HOVER.swaps);
  if (isBackward) state = { ...state, nose: scale(before.nose, -1), isSwitch: !before.isSwitch, turning: 0 };
  const crouch = ask.crouches && !wasOff ? Math.min(1, before.crouch + seconds / leaps.fillsIn) : 0;
  const leaves = before.crouch > 0 && !ask.crouches && held > 0.3;
  const isAloft = isOffTheField(state);
  const moved = ridden(state, isAloft ? { ...NO_RIDER_ASK } : ask, surface, land, held, seconds);
  state = { ...state, velocity: moved.velocity, turning: moved.turning, sliding: moved.sliding, charge: moved.charge, surging: moved.surging, lean: moved.lean, crouch };
  if (isAloft) {
    const side = cross(over, way);
    state = { ...state, ...turnedAloft(state, ask, land, seconds), velocity: add(state.velocity, scale(add(scale(side, -ask.steer), scale(way, Math.max(0, ask.throttle))), HOVER.air.steers * (ask.crouches ? 0 : 1) * seconds)) };
  } else {
    const trimmed = normalize(sub(surface.normal, scale(moved.nose, HOVER.water.jet.raisesNose * state.jet * state.overWater)));
    const leant = rotateAround(trimmed, moved.nose, moved.lean);
    const top = tiltedToward(before.up, leant, follows(HOVER.leans.follows, seconds) * Math.max(held, 0.15));
    state = { ...state, up: top, nose: leantAlong(moved.nose, top, surface.normal, before.nose), winding: unwound(state.winding, seconds) };
  }
  const leap = leaves ? mixed(leaps.least, leaps.most, before.crouch) : 0;
  const shoved = land.isTrunk ? trunkAhead(state, land.isTrunk) : null;
  const forces = add(add(scale(surface.normal, push), scale(over, -land.gravity)), shoved ?? [0, 0, 0]);
  let velocity = add(add(state.velocity, scale(forces, seconds)), scale(normalize(add(surface.normal, over)), leap));
  const quick = length(velocity);
  const { top, shedsAbove } = HOVER.paces;
  if (quick > top && !isAloft) velocity = scale(velocity, mixed(quick, top, follows(shedsAbove, seconds)) / quick);

  velocity = withinTheRoom(velocity, before, surface, land);
  let at = add(before.at, scale(velocity, seconds));
  const risen = dot(velocity, over) * seconds;
  at = scale(normalize(at), length(before.at) + risen);
  const floor = land.heightAt(normalize(at), surface.floor);
  const sunk = floor + clears - length(at);
  const isShut = sunk > walls.rises || land.isTrunk?.(add(at, scale(over, HOVER.trunks.high))) === true;
  let [struck, crashes] = [0, false];
  if (isShut) {
    const glance = land.isTrunk && sunk <= walls.rises ? roundTheTrunk(before.at, heading(velocity, over, way), over, dot(cross(over, way), state.nose) < 0 ? -1 : 1, land.isTrunk) : 0;
    const climb = glance === 0 ? upTheWall(before, velocity, sunk, surface.floor, land) : null;
    const bounced = climb ? climb.velocity : scale(rotateAround(velocity, over, glance), walls.keeps);
    state = climb ? { ...state, surging: Math.max(state.surging, Math.min(1, climb.into / walls.paysBack)) } : { ...state, nose: rotateAround(state.nose, over, glance) };
    struck = length(sub(velocity, bounced));
    crashes = climb === null && struck > HOVER.trunks.crashes.from;
    velocity = crashes ? scale(bounced, HOVER.trunks.crashes.boardKeeps) : bounced;
    const stands = Math.max(length(before.at), land.heightAt(over, surface.floor) + clears);
    at = land.roomOver && stands - length(before.at) > walls.rises ? before.at : scale(over, stands);
  } else if (sunk > 0) {
    at = scale(normalize(at), floor + clears);
    const falls = Math.min(0, dot(velocity, surface.normal));
    velocity = add(velocity, scale(surface.normal, -falls));
  }
  if (land.roomOver && land.isSolid?.(at) && !land.isSolid(before.at)) {
    at = before.at;
    velocity = scale(velocity, -HOVER.stone.givesBack);
  }
  return { state: carriedRound({ ...state, velocity }, at), struck, landed: hasLanded ? Math.max(0, -dot(before.velocity, surface.normal)) : 0, bails: crashes };
}
