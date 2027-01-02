/** @central How a hoverboard moves: a plank on an invisible magnetic spring over the shape that physics/skate-field.ts finds. The spring pushes off that shape along its normal and holds back only weakly, so a ramp throws the board and nothing glues it to a wall; it climbs a wall with the speed it has and comes down with the speed it earns. Along the board the push is the throttle, across it the grip, and a slide is less grip with the nose turned in: speed is kept, the way bends late, and the slide fills `charge`, which is paid back as a surge. In the air the same keys turn the board about itself, and the landing gives back a board that points along its way, whichever end leads. All of it works as on flat land and is carried round the planet step by step, so no speed ever leaves the ground for an orbit. */
import { smoothstep } from '../math/smoothstep.ts';
import { turnBetween } from '../math/quaternion.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { add, anyPerpendicular, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { feltSurface, type RadiusToward, NOTHING_FELT, type SkateMemory, type SkateSurface } from './skate-field.ts';

export const HOVER = {
  top: 145,
  hangs: { still: 0.34, fast: 1, fastBy: 110, crouched: 0.16 },
  spring: { still: 1.5, fast: 2.9, damped: 0.42, hardest: 190, presses: 0.8 },
  holds: { still: 9, fast: 34, until: 1.5 },
  cushions: { pushes: 70, from: 0.35 },
  clears: 0.1,
  thrust: 17,
  surge: { adds: 24, whenCharged: 34, lasts: 1.3, fillsAt: 0.55 },
  coasts: { steady: 0.35, perSpeed: 0.022 },
  brakes: 24,
  backs: { most: 3, push: 5 },
  grip: { rides: 5.5, slides: 0.75, slidesSlowly: 2.6, slowBy: 12, scrubs: 0.35, scrubsSliding: 0.1 },
  turns: { quickest: 2.5, hardest: 48, slides: 3.2, eases: 11 },
  slips: 0.95,
  leans: { most: 0.62, perPush: 0.55, follows: 9 },
  leaps: { least: 3.2, most: 8.4, fillsIn: 0.55 },
  air: { spins: 7.2, flips: 6.6, rolls: 7.4, quickens: 8, settles: 3.2, from: 0.08, steers: 4 },
  sinks: { most: 14, from: 20, full: 80 },
  lands: { clean: 0.45, rough: 1.25, keeps: 0.55, wobbles: 1.1 },
  walls: { rises: 0.9, bounces: 0.12, keeps: 0.9, feels: 0.45, lifts: 0.5, over: 3, mostUp: 26, paysBack: 45 },
  trunks: { looks: [0.06, 0.16, 0.3, 0.5], beside: 0.55, lanes: 5, pushes: 90, high: 0.9, glances: { by: [0.35, 0.7, 1.05, 1.4, 1.9, 2.5], clears: 0.6 } },
  travels: 2.5,
  swaps: 2.5,
} as const;

export interface RiderAsk {
  readonly steer: number;
  readonly throttle: number;
  readonly surges: boolean;
  readonly crouches: boolean;
  readonly slides: boolean;
}

export const NO_RIDER_ASK: RiderAsk = { steer: 0, throttle: 0, surges: false, crouches: false, slides: false };

export interface RideLand {
  readonly heightAt: RadiusToward;
  readonly gravity: number;
  readonly roomOver?: (floor: Vec3, most: number) => number;
  readonly isTrunk?: (point: Vec3) => boolean;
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
  readonly turned: Vec3;
  readonly lean: number;
  readonly load: number;
  readonly wobble: number;
  readonly clearance: number;
  readonly normal: Vec3;
  readonly way: Vec3;
  readonly memory: SkateMemory;
}

export interface RideStep {
  readonly state: RideState;
  readonly struck: number;
  readonly landed: number;
}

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
const tiltedToward = (from: Vec3, to: Vec3, share: number): Vec3 => normalize(add(from, scale(sub(to, from), share)));

export const paceShare = (speed: number): number => clamp(speed / HOVER.top, 0, 1);
export const isOffTheField = ({ airFor }: Pick<RideState, 'airFor'>): boolean => airFor > HOVER.air.from;

export function setOff(at: Vec3, nose: Vec3, velocity: Vec3 = [0, 0, 0]): RideState {
  const up = normalize(at);
  const ahead = normalize(tangentPart(nose, up));
  return { at, velocity, up, nose: ahead, isSwitch: false, turning: 0, crouch: 0, sliding: 0, charge: 0, surging: 0, airFor: 0, spin: [0, 0, 0], turned: [0, 0, 0], lean: 0, load: 1, wobble: 0, clearance: 0, normal: up, way: ahead, memory: NOTHING_FELT };
}

const hangingAt = (speed: number, crouch: number): number => mixed(HOVER.hangs.still, HOVER.hangs.fast, smoothstep(0, HOVER.hangs.fastBy, speed)) - HOVER.hangs.crouched * crouch;

function springOff(surface: SkateSurface, clearance: number, { at, velocity, crouch }: RideState, gravity: number): { readonly push: number; readonly held: number } {
  const { spring, holds, cushions } = HOVER;
  const speed = length(velocity);
  const fast = smoothstep(0, HOVER.hangs.fastBy, speed);
  const hangs = hangingAt(speed, crouch);
  const closing = dot(velocity, surface.normal);
  const held = 1 - smoothstep(hangs + 0.25, hangs + holds.until, clearance);
  const stiff = 2 * Math.PI * mixed(spring.still, spring.fast, fast);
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
  const { looks, beside, lanes, high, pushes } = HOVER.trunks;
  for (const look of looks) {
    const ahead = add(add(at, scale(velocity, look)), scale(up, high));
    const isShut = (lane: number): boolean => isTrunk(add(ahead, scale(side, lane * beside)));
    const [left, middle, right] = [isShut(1), isShut(0), isShut(-1)];
    if (!right && !middle && !left) continue;
    const isOpenTo = (sign: number, lane: number): boolean => !isShut(sign * lane) && !isShut(sign * (lane + 1));
    const nearest = Array.from({ length: lanes }, (_, lane) => lane + 1).find((lane) => isOpenTo(1, lane) || isOpenTo(-1, lane)) ?? lanes;
    const away = isOpenTo(1, nearest) && !(left && isOpenTo(-1, nearest)) ? 1 : -1;
    return scale(side, (away * pushes * Math.min(1, speed / 20)) / (1 + look * 4));
  }
  return null;
}

function roundTheTrunk(at: Vec3, way: Vec3, over: Vec3, leansTo: number, isTrunk: NonNullable<RideLand['isTrunk']>): number {
  const { glances, high } = HOVER.trunks;
  const isOpen = (angle: number): boolean => !isTrunk(add(add(at, scale(over, high)), scale(rotateAround(way, over, angle), glances.clears)));
  return glances.by.flatMap((angle) => [angle * leansTo, -angle * leansTo]).find(isOpen) ?? Math.PI;
}

function ridden(before: RideState, ask: RiderAsk, surface: SkateSurface, land: RideLand, held: number, seconds: number): Pick<RideState, 'velocity' | 'nose' | 'turning' | 'sliding' | 'charge' | 'surging' | 'lean'> {
  const { grip, turns, thrust, surge, coasts, brakes, backs } = HOVER;
  const { normal } = surface;
  const rising = dot(before.velocity, normal);
  const flat = onPlane(before.velocity, normal);
  const speed = length(flat);
  const ahead = heading(before.nose, normal, before.way);
  const brakesInTurn = ask.throttle < 0 && Math.abs(ask.steer) > 0.3;
  const wantsSlide = (ask.slides || brakesInTurn) && speed > 5 ? 1 : 0;
  const sliding = toward(before.sliding, wantsSlide, seconds * (wantsSlide ? 5 : 3));
  const easiest = Math.min(turns.quickest, turns.hardest / Math.max(1, speed));
  const wantedTurn = -ask.steer * easiest * mixed(1, turns.slides, sliding);
  const turning = before.turning + (wantedTurn - before.turning) * follows(turns.eases, seconds);

  const across = cross(normal, ahead);
  const slip = speed > 1 ? Math.atan2(dot(flat, across), dot(flat, ahead)) : 0;
  const slipsOn = Math.sign(turning) === -Math.sign(slip) ? 1 - smoothstep(HOVER.slips * 0.8, HOVER.slips, Math.abs(slip)) : 1;
  const nose = normalize(rotateAround(ahead, normal, turning * seconds * slipsOn * held));
  const beside = cross(normal, nose);
  const [along, aside] = [dot(flat, nose), dot(flat, beside)];
  const slowly = 1 - smoothstep(0, grip.slowBy * 2, speed);
  const grips = mixed(grip.rides, mixed(grip.slides, grip.slidesSlowly, slowly), sliding);
  const caught = aside * Math.exp(-grips * held * seconds);
  const kept = Math.hypot(along, caught);
  const scrubbed = mixed(grip.scrubs, grip.scrubsSliding, sliding);
  const carries = speed > 1e-3 ? (kept + (speed - kept) * (1 - scrubbed)) / Math.max(1e-3, kept) : 1;

  const charge = clamp(before.charge + (sliding > 0.5 && Math.abs(slip) > 0.15 ? surge.fillsAt * Math.abs(slip) * 1.6 : sliding > 0.1 ? 0 : -2) * seconds, 0, 1);
  const isPaidBack = before.sliding > 0.1 && sliding <= 0.1 && before.charge > 0.15;
  const surging = isPaidBack ? before.charge : Math.max(0, before.surging - (held * seconds) / surge.lasts);
  const room = 1 - (speed / HOVER.top) ** 2;
  const steep = mixed(0.45, 1, clamp(dot(normal, normalize(before.at)), 0, 1));
  const pushes = (Math.max(0, ask.throttle) * thrust + (ask.surges ? surge.adds : 0)) * steep + (surging > 0 ? surge.whenCharged : 0);
  const slows = ask.throttle < 0 && !brakesInTurn ? brakes * -ask.throttle : pushes > 0 ? 0 : coasts.steady + coasts.perSpeed * speed;
  const backsUp = ask.throttle < 0 && !brakesInTurn && along < 0.3 && along > -backs.most;
  const gained = along * carries + (pushes * room + (backsUp ? -backs.push : 0)) * held * seconds;
  const slowed = backsUp ? gained : toward(gained, 0, slows * Math.min(1, held + 0.1) * seconds);
  const velocity = add(scale(normal, rising), add(scale(nose, slowed), scale(beside, caught * carries * (1 - (slows * seconds) / Math.max(1, speed)))));
  const pushedAside = (speed * turning * held) / Math.max(4, land.gravity);
  const lean = before.lean + (clamp(Math.atan(pushedAside * HOVER.leans.perPush), -HOVER.leans.most, HOVER.leans.most) - before.lean) * follows(HOVER.leans.follows, seconds);
  return { velocity, nose, turning, sliding, charge: isPaidBack ? 0 : charge, surging, lean };
}

function tumbled({ up, nose, spin, turned, velocity, way }: RideState, ask: RiderAsk, normal: Vec3, seconds: number): Pick<RideState, 'up' | 'nose' | 'spin' | 'turned'> {
  const { spins, flips, rolls, quickens, settles } = HOVER.air;
  const isTricking = ask.crouches;
  const wanted: Vec3 = isTricking ? [ask.throttle * flips, 0, ask.steer * rolls] : [0, -ask.steer * spins, 0];
  const share = follows(quickens, seconds);
  const next: Vec3 = [spin[0] + (wanted[0] - spin[0]) * share, spin[1] + (wanted[1] - spin[1]) * share, spin[2] + (wanted[2] - spin[2]) * share];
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
  return { up: level, nose: heading(tiltedToward(ahead, leads, calms), level, ahead), spin: next, turned: [turned[0] + next[0] * seconds, turned[1] + next[1] * seconds, turned[2] + next[2] * seconds] };
}

function upTheWall(before: RideState, velocity: Vec3, sunk: number, { heightAt, gravity }: RideLand): { readonly velocity: Vec3; readonly into: number } {
  const { feels, bounces, keeps, lifts, over, mostUp } = HOVER.walls;
  const up = normalize(before.at);
  const way = heading(velocity, up, before.way);
  const side = cross(up, way);
  const felt = (direction: Vec3): number => Math.min(3, heightAt(normalize(add(before.at, scale(direction, feels)))) - length(before.at));
  const [ahead, behind, right, left] = [felt(way), felt(scale(way, -1)), felt(side), felt(scale(side, -1))];
  const climbs = add(scale(way, ahead - behind), scale(side, right - left));
  const wall = length(climbs) > 0.05 ? normalize(climbs) : way;
  const into = Math.max(0, dot(velocity, wall));
  const needed = Math.sqrt(2 * gravity * (sunk + over));
  const rises = Math.max(0, Math.min(into * lifts, needed, mostUp) - Math.max(0, dot(velocity, up)));
  return { velocity: add(scale(sub(velocity, scale(wall, into * (1 + bounces))), keeps), scale(up, rises)), into };
}

function carriedRound(state: RideState, at: Vec3): RideState {
  const turn = turnBetween(state.at, at);
  const through = (direction: Vec3): Vec3 => rotateByQuaternion(turn, direction);
  return { ...state, at, velocity: through(state.velocity), up: normalize(through(state.up)), nose: normalize(through(state.nose)), normal: through(state.normal), way: normalize(tangentPart(through(state.way), normalize(at))) };
}

export function stepRide(before: RideState, ask: RiderAsk, land: RideLand, seconds: number): RideStep {
  const { leaps, lands, walls, clears, travels, sinks } = HOVER;
  const over = normalize(before.at);
  const speed = length(before.velocity);
  const way = speed > travels ? heading(before.velocity, over, before.way) : tiltedToward(before.way, heading(before.nose, over, before.way), follows(6, seconds));
  const surface = feltSurface({ at: before.at, way: normalize(tangentPart(way, over)), speed, gravity: land.gravity, seconds, heightAt: land.heightAt, ...(land.roomOver && { roomOver: land.roomOver }) }, before.memory);
  const clearance = (length(before.at) - surface.height) * dot(surface.normal, over);
  const { push, held } = springOff(surface, clearance, before, land.gravity);
  const wasOff = isOffTheField(before);
  const airFor = held < 0.4 ? before.airFor + seconds : 0;
  const hasLanded = wasOff && airFor === 0;

  let state: RideState = { ...before, way, airFor, normal: surface.normal, clearance, memory: surface.memory, wobble: before.wobble * Math.exp(-3 * seconds), load: before.load + ((push + land.gravity * (1 - held)) / Math.max(1, land.gravity) - before.load) * follows(14, seconds) };
  if (hasLanded) {
    const askew = Math.acos(clamp(dot(before.up, surface.normal), -1, 1));
    const rough = smoothstep(lands.clean, lands.rough, askew);
    state = { ...state, velocity: scale(state.velocity, mixed(1, lands.keeps, rough)), wobble: Math.max(state.wobble, rough * lands.wobbles), spin: [0, 0, 0], turned: [0, 0, 0] };
  }
  const isBackward = airFor === 0 && ask.throttle >= 0 && dot(before.nose, before.velocity) < -(hasLanded ? 0.5 : HOVER.swaps);
  if (isBackward) state = { ...state, nose: scale(before.nose, -1), isSwitch: !before.isSwitch, turning: 0 };
  const crouch = ask.crouches && !wasOff ? Math.min(1, before.crouch + seconds / leaps.fillsIn) : 0;
  const leaves = before.crouch > 0 && !ask.crouches && held > 0.3;
  const isAloft = isOffTheField(state);
  const moved = ridden(state, isAloft ? { ...NO_RIDER_ASK } : ask, surface, land, held, seconds);
  state = { ...state, velocity: moved.velocity, turning: moved.turning, sliding: moved.sliding, charge: moved.charge, surging: moved.surging, lean: moved.lean, crouch };
  if (isAloft) {
    const side = cross(over, way);
    state = { ...state, ...tumbled(state, ask, surface.normal, seconds), velocity: add(state.velocity, scale(add(scale(side, -ask.steer), scale(way, Math.max(0, ask.throttle))), HOVER.air.steers * (ask.crouches ? 0 : 1) * seconds)) };
  } else {
    const leant = rotateAround(surface.normal, moved.nose, -moved.lean);
    const top = tiltedToward(before.up, leant, follows(HOVER.leans.follows, seconds) * Math.max(held, 0.15));
    state = { ...state, up: top, nose: heading(moved.nose, top, before.nose) };
  }
  const leap = leaves ? mixed(leaps.least, leaps.most, before.crouch) : 0;
  const shoved = land.isTrunk ? trunkAhead(state, land.isTrunk) : null;
  const forces = add(add(scale(surface.normal, push), scale(over, -land.gravity - sinks.most * smoothstep(sinks.from, sinks.full, speed) * (1 - held))), shoved ?? [0, 0, 0]);
  let velocity = add(add(state.velocity, scale(forces, seconds)), scale(normalize(add(surface.normal, over)), leap));
  const quick = length(velocity);
  if (quick > HOVER.top) velocity = scale(velocity, mixed(quick, HOVER.top, follows(1.5, seconds)) / quick);

  let at = add(before.at, scale(velocity, seconds));
  const risen = dot(velocity, over) * seconds;
  at = scale(normalize(at), length(before.at) + risen);
  const floor = land.heightAt(normalize(at));
  const sunk = floor + clears - length(at);
  const isShut = sunk > walls.rises || land.isTrunk?.(add(at, scale(over, HOVER.trunks.high))) === true;
  let struck = 0;
  if (isShut) {
    const glance = land.isTrunk && sunk <= walls.rises ? roundTheTrunk(before.at, heading(velocity, over, way), over, dot(cross(over, way), state.nose) < 0 ? -1 : 1, land.isTrunk) : 0;
    const climb = glance === 0 ? upTheWall(before, velocity, sunk, land) : null;
    const bounced = climb ? climb.velocity : scale(rotateAround(velocity, over, glance), walls.keeps);
    state = climb ? { ...state, surging: Math.max(state.surging, Math.min(1, climb.into / walls.paysBack)) } : { ...state, nose: rotateAround(state.nose, over, glance) };
    struck = length(sub(velocity, bounced));
    velocity = bounced;
    at = scale(over, Math.max(length(before.at), land.heightAt(over) + clears));
  } else if (sunk > 0) {
    at = scale(normalize(at), floor + clears);
    const falls = Math.min(0, dot(velocity, surface.normal));
    velocity = add(velocity, scale(surface.normal, -falls));
  }
  return { state: carriedRound({ ...state, velocity }, at), struck, landed: hasLanded ? Math.max(0, -dot(before.velocity, surface.normal)) : 0 };
}
