/** @central How the staff glider flies: a stiff wing pushed about by the air it moves through. Lift stands across the airflow and grows with the angle the wing meets it at, until the air lets go and the wing stalls; drag is what the body and the cloth cost plus what the lift costs. The flyer only shifts weight, which sets the angle and the bank the wing settles to, and the air does the rest: diving gains speed, pulling up spends it, banking tips the lift sideways and so turns. Whoever leaps into the air faster than the wing can fly, as from a hoverboard, keeps that speed and sheds it within a few seconds. Close to the ground the wing drags less, and `landingAngle` asks for just the lift that lets the feet down gently. */
import { add, cross, dot, length, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { AIR } from '../world/air.ts';
import { WING_AREA, WING_SPAN } from '../world/glider.ts';
import { GRAVITY } from '../gravity/pull.ts';

const DEGREE = Math.PI / 180;

export const FLIGHT = {
  airDensity: AIR.atTheSea,
  mass: 18,
  area: WING_AREA,
  span: WING_SPAN,
  liftSlope: 4.4,
  noLiftAt: -3.4 * DEGREE,
  stallsAt: 17 * DEGREE,
  stalledBy: 25 * DEGREE,
  plateLift: 1.15,
  plateDrag: 1.7,
  bareDrag: { prone: 0.034, upright: 0.115 },
  spanEfficiency: 0.88,
  sideForce: 0.7,
  trims: { easy: 6.8 * DEGREE, dive: 0.4 * DEGREE, slow: 14.5 * DEGREE },
  settledSpeed: 6.9,
  steadies: { perMetre: 0.06, most: 9 * DEGREE, least: -5 * DEGREE, restsAt: 1.2 },
  noseStiff: 5.4,
  noseDamped: 0.8,
  leastGrip: 0.55,
  stallDrop: 2.6,
  steepest: 62 * DEGREE,
  weathercock: 2.6,
  bank: { most: 42 * DEGREE, stiff: 2.5, damped: 1 },
  fastest: 34,
  shedsIn: 1.6,
} as const;

export const TOUCHDOWN = {
  guidedFrom: 4.5,
  guidedWhollyBy: 2.4,
  catchesAt: 0.55,
  catchesWhollyAt: 1.1,
  settlesAt: 0.5,
  sinks: 0.35,
  sinksPerMetre: 0.5,
  corrects: 2.4,
  floatsAt: 0.55,
  floatsAbove: [5.1, 6.1],
  popsBelow: 0.6,
  popsUnder: 6.3,
  popsTo: 23 * DEGREE,
  sparesUntilLow: 0.24,
  sparesUnder: 2.6,
  levelsWithin: 3.5,
} as const;

export interface FlightState {
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly nose: Vec3;
  readonly bank: number;
  readonly nosing: number;
  readonly banking: number;
}

export interface FlyerAsk {
  readonly bank: number;
  readonly pitch: number;
}

export interface AirAround {
  readonly wind: Vec3;
  readonly feetAbove: number;
  readonly prone: number;
  readonly spread: number;
  readonly groundFalls?: number;
  readonly gravity?: number;
}

export interface FlightReading {
  readonly airspeed: number;
  readonly angle: number;
  readonly load: number;
  readonly sink: number;
  readonly isStalled: boolean;
}

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));
const share = (value: number, from: number, to: number): number => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

export function stalledShare(angle: number): number {
  return share(Math.abs(angle), FLIGHT.stallsAt, FLIGHT.stalledBy);
}

export function liftAt(angle: number): number {
  const stalled = stalledShare(angle);
  return FLIGHT.liftSlope * (clamp(angle, -FLIGHT.stalledBy, FLIGHT.stalledBy) - FLIGHT.noLiftAt) * (1 - stalled) + FLIGHT.plateLift * Math.sin(2 * angle) * stalled;
}

export function groundCushion(wingAbove: number): number {
  const spans = Math.max(0.05, wingAbove / FLIGHT.span);
  return (16 * spans) ** 2 / (1 + (16 * spans) ** 2);
}

export function dragAt(angle: number, prone: number, wingAbove = Infinity): number {
  const lift = liftAt(angle);
  const stalled = stalledShare(angle);
  const induced = (lift * lift * FLIGHT.area) / (Math.PI * FLIGHT.spanEfficiency * FLIGHT.span ** 2);
  const cushion = Number.isFinite(wingAbove) ? groundCushion(wingAbove) : 1;
  return FLIGHT.bareDrag.upright + (FLIGHT.bareDrag.prone - FLIGHT.bareDrag.upright) * prone + induced * cushion * (1 - stalled) + FLIGHT.plateDrag * Math.sin(angle) ** 2 * stalled;
}

export function angleForLift(lift: number): number {
  return clamp(lift / FLIGHT.liftSlope + FLIGHT.noLiftAt, FLIGHT.noLiftAt, FLIGHT.stallsAt);
}

export const STALL_SPEED = Math.sqrt((2 * FLIGHT.mass * GRAVITY) / (FLIGHT.airDensity * FLIGHT.area * liftAt(FLIGHT.stallsAt)));

export interface WingAxes {
  readonly nose: Vec3;
  readonly over: Vec3;
  readonly right: Vec3;
}

export function wingAxes({ at, nose, bank }: Pick<FlightState, 'at' | 'nose' | 'bank'>): WingAxes {
  const up = normalize(at);
  const level = normalize(cross(nose, up));
  const straight = cross(level, nose);
  const [c, s] = [Math.cos(bank), Math.sin(bank)];
  return { nose, over: add(scale(straight, c), scale(level, s)), right: sub(scale(level, c), scale(straight, s)) };
}

export function readingOf(state: FlightState, wind: Vec3, gravity = GRAVITY): FlightReading {
  const { nose, over } = wingAxes(state);
  const air = sub(state.velocity, wind);
  const airspeed = length(air);
  const angle = airspeed < 0.2 ? 0 : Math.atan2(-dot(air, over), dot(air, nose));
  const load = (0.5 * FLIGHT.airDensity * airspeed ** 2 * FLIGHT.area * liftAt(angle)) / (FLIGHT.mass * gravity);
  return { airspeed, angle, load, sink: -dot(state.velocity, normalize(state.at)), isStalled: angle > FLIGHT.stallsAt };
}

export function askedAngle(pitch: number): number {
  const { easy, dive, slow } = FLIGHT.trims;
  return pitch >= 0 ? easy + (dive - easy) * Math.min(1, pitch) : easy + (slow - easy) * Math.min(1, -pitch);
}

function wantedSink(feetAbove: number, airspeed: number): number {
  const floats = share(airspeed, TOUCHDOWN.floatsAbove[0], TOUCHDOWN.floatsAbove[1]);
  return TOUCHDOWN.sinks * (1 - floats) + TOUCHDOWN.sinksPerMetre * (Math.max(0, feetAbove) - TOUCHDOWN.floatsAt * floats);
}

function pullToCatch(sink: number, feetAbove: number): number {
  const wanted = TOUCHDOWN.sinks;
  return sink <= wanted ? 0 : (sink * sink - wanted * wanted) / (2 * Math.max(0.3, feetAbove - TOUCHDOWN.settlesAt));
}

function landingAngle({ airspeed, sink }: FlightReading, feetAbove: number, gravity: number): number {
  const pull = gravity + Math.max((sink - wantedSink(feetAbove, airspeed)) * TOUCHDOWN.corrects, pullToCatch(sink, feetAbove));
  const press = 0.5 * FLIGHT.airDensity * Math.max(airspeed, 3) ** 2 * FLIGHT.area;
  const lift = (FLIGHT.mass * pull) / press;
  const pops = share(TOUCHDOWN.popsBelow - feetAbove, 0, TOUCHDOWN.popsBelow * 0.7) * share(TOUCHDOWN.popsUnder - airspeed, 0, 2.5);
  const spares = TOUCHDOWN.sparesUntilLow * share(feetAbove, TOUCHDOWN.popsBelow, TOUCHDOWN.popsBelow * 2) * share(TOUCHDOWN.sparesUnder - sink, 0, 1);
  return Math.min(angleForLift(lift), FLIGHT.stallsAt * (1 - spares)) + (TOUCHDOWN.popsTo - FLIGHT.stallsAt) * pops;
}

export function guidedShare(feetAbove: number, sink = 0, gravity = GRAVITY): number {
  const isNear = 1 - share(feetAbove, TOUCHDOWN.guidedWhollyBy, TOUCHDOWN.guidedFrom);
  return Math.max(isNear, share(pullToCatch(sink, feetAbove) / gravity, TOUCHDOWN.catchesAt, TOUCHDOWN.catchesWhollyAt));
}

export function steadiedAngle({ pitch, bank }: FlyerAsk, sink: number, leaning: number): number {
  const { perMetre, most, least, restsAt } = FLIGHT.steadies;
  const hands = 1 - 0.75 * Math.min(1, Math.abs(pitch));
  const steadying = clamp((sink - restsAt) * perMetre, least, most) * hands;
  const holds = pitch > 0 ? 0 : (1 / Math.max(0.6, Math.cos(leaning)) - 1) * 0.16 * Math.min(1, Math.abs(bank) + Math.abs(leaning));
  return Math.min(askedAngle(pitch) + steadying + holds, pitch < 0 ? Infinity : FLIGHT.stallsAt * 0.88);
}

export function stepFlight(state: FlightState, ask: FlyerAsk, { wind, feetAbove, prone, spread, groundFalls = 0, gravity = GRAVITY }: AirAround, seconds: number): FlightState {
  const up = normalize(state.at);
  const axes = wingAxes(state);
  const reading = readingOf(state, wind, gravity);
  const { airspeed, angle } = reading;
  const air = sub(state.velocity, wind);
  const press = 0.5 * FLIGHT.airDensity * Math.min(airspeed, FLIGHT.fastest) ** 2 * FLIGHT.area * spread;
  const flow: Vec3 = airspeed > 1e-3 ? scale(air, 1 / airspeed) : axes.nose;
  const across = sub(axes.over, scale(flow, dot(axes.over, flow)));
  const lifting = length(across) > 1e-3 ? normalize(across) : up;
  const wingAbove = feetAbove + 1.9;
  const force = add(add(scale(lifting, press * liftAt(angle)), scale(flow, -press * dragAt(angle, prone, wingAbove))), scale(axes.right, -press * FLIGHT.sideForce * dot(flow, axes.right)));
  const pulled = add(state.velocity, scale(add(scale(force, 1 / FLIGHT.mass), scale(up, -gravity)), seconds));
  const speed = length(pulled);
  const allowed = FLIGHT.fastest + Math.max(0, length(state.velocity) - FLIGHT.fastest) * Math.exp(-seconds / FLIGHT.shedsIn);
  const velocity = speed > allowed ? scale(pulled, allowed / speed) : pulled;

  const closing = reading.sink - groundFalls;
  const guided = guidedShare(feetAbove, closing, gravity) * share(closing, -0.8, 0.2);
  const wantedAngle = steadiedAngle(ask, reading.sink, state.bank) * (1 - guided) + landingAngle({ ...reading, sink: closing }, feetAbove, gravity) * guided;
  const grip = clamp(airspeed / FLIGHT.settledSpeed, FLIGHT.leastGrip, 1.6);
  const stiff = FLIGHT.noseStiff * Math.max(0.45 * guided, grip) * (1 + guided);
  const drops = stalledShare(angle) * FLIGHT.stallDrop * grip * (1 - guided);
  const nosing = state.nosing + (stiff * stiff * clamp(wantedAngle - angle, -1, 1) - 2 * FLIGHT.noseDamped * stiff * state.nosing - drops) * seconds;
  const height = Math.asin(clamp(dot(state.nose, up), -1, 1));
  const blocked = (height > FLIGHT.steepest && nosing > 0) || (height < -FLIGHT.steepest && nosing < 0);
  const slip = airspeed > 0.5 ? dot(flow, axes.right) : 0;
  const yaw = FLIGHT.weathercock * grip * slip;
  const nose = normalize(rotateAround(rotateAround(state.nose, axes.right, (blocked ? 0 : nosing) * seconds), axes.over, -yaw * seconds));

  const levels = 1 - guidedShare(feetAbove, 0, gravity) * (1 - share(feetAbove, 0.6, TOUCHDOWN.levelsWithin)) * 0.85;
  const wantedBank = clamp(ask.bank, -1, 1) * FLIGHT.bank.most * levels;
  const rolls = FLIGHT.bank.stiff * (0.35 + 0.65 * Math.min(1.3, airspeed / FLIGHT.settledSpeed));
  const banking = state.banking + (rolls * rolls * (wantedBank - state.bank) - 2 * FLIGHT.bank.damped * rolls * state.banking) * seconds;
  return { at: add(state.at, scale(velocity, seconds)), velocity, nose, bank: state.bank + banking * seconds, nosing: blocked ? 0 : nosing, banking };
}

export function launched(at: Vec3, velocity: Vec3, nose: Vec3): FlightState {
  const up = normalize(at);
  const level = normalize(tangentPart(nose, up));
  const height = clamp(Math.asin(clamp(dot(normalize(nose), up), -1, 1)), -FLIGHT.steepest, FLIGHT.steepest);
  return { at, velocity, nose: add(scale(level, Math.cos(height)), scale(up, Math.sin(height))), bank: 0, nosing: 0, banking: 0 };
}
