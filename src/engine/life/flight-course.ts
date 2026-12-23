/** @central How a ship flies and how it looks ahead. Turn and height are eased, never jumped to, so every course is a smooth curve that can be drawn before it is flown. `chooseHelm` draws a fan of such curves, turning more or less and passing over or under, holds each against the closed rooms and against the curves the others are about to fly, and takes the clear one nearest to the wish, so avoiding starts early and stays gentle. What lies behind can be reached by turning either way, so a ship whose shorter way is walled off turns the longer way. */
import { type Eased, eased } from './eased.ts';
import { type Capsule, gapTo, nearestOn } from '../math/capsule.ts';
import { add, cross, dot, length, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';

export const COURSE = {
  turnEase: 2.4,
  heightEase: 0.75,
  lookEverySeconds: 0.5,
  surgesWithin: 1.5,
  swingReach: 30,
  fearOfRooms: 30,
  fearOfShips: 30,
  fearOfStaying: 2,
  fearFades: 0.7,
  holdsCourse: 0.3,
  mindsHeight: 0.35,
  longWayRound: 0.8,
} as const;

export interface Flight {
  readonly at: Vec3;
  readonly nose: Vec3;
  readonly speed: number;
  readonly turn: Eased;
  readonly height: Eased;
}

export interface Helm {
  readonly turn: number;
  readonly height: number;
}

export interface Wish extends Helm {
  readonly otherWay: { readonly turn: number; readonly dearerBy: number };
}

export interface Pilot {
  readonly hardestTurn: number;
  readonly turnChoices: number;
  readonly passMetres: readonly number[];
  readonly lookAheadSeconds: number;
  readonly turnsForSeconds: number;
  readonly roomToSpare: number;
}

export interface Outlook {
  readonly turn: number;
  readonly speed: number;
  readonly throttle: (later: number) => number;
}

export type Shown = (flight: Flight, later: number) => Vec3;

export interface Traffic {
  readonly rooms: readonly Capsule[];
  readonly others: readonly (readonly Vec3[])[];
  readonly neverNearer: number;
  readonly elbowRoom: number;
  readonly heights: readonly [number, number];
  readonly outlook: Outlook;
  readonly shown: Shown;
}

export const clampTo = (value: number, [least, most]: readonly [number, number]): number => Math.max(least, Math.min(most, value));
export const steeredBy = (flight: Flight, { turn, height }: Helm): Flight => ({ ...flight, turn: { ...flight.turn, wanted: turn }, height: { ...flight.height, wanted: height } });

export function velocityOf({ at, nose, speed, height }: Flight): Vec3 {
  return add(scale(nose, speed), scale(normalize(at), height.change));
}

export function flownFor(flight: Flight, seconds: number): Flight {
  const turn = eased(flight.turn, COURSE.turnEase, seconds);
  const height = eased(flight.height, COURSE.heightEase, seconds);
  const up = normalize(flight.at);
  const nose = rotateAround(flight.nose, up, ((flight.turn.value + turn.value) / 2) * seconds);
  const axis = cross(up, nose);
  const arc = (flight.speed * seconds) / flight.height.value;
  return { at: scale(rotateAround(up, axis, arc), height.value), nose: normalize(rotateAround(nose, axis, arc)), speed: flight.speed, turn, height };
}

export function courseOf(flight: Flight, { lookAheadSeconds, turnsForSeconds }: Pilot, outlook: Outlook, shown: Shown): readonly Vec3[] {
  let ahead = flight;
  return Array.from({ length: lookAheadSeconds / COURSE.lookEverySeconds }, (_, index) => {
    const later = index * COURSE.lookEverySeconds;
    const speed = later < turnsForSeconds ? flight.speed : outlook.speed;
    const turn = later < turnsForSeconds ? flight.turn.wanted : outlook.turn;
    ahead = flownFor({ ...ahead, speed: speed * outlook.throttle(later + COURSE.lookEverySeconds / 2), turn: { ...ahead.turn, wanted: turn } }, COURSE.lookEverySeconds);
    return shown(ahead, later + COURSE.lookEverySeconds);
  });
}

const crowding = (gap: number, wanted: number): number => (gap >= wanted ? 0 : ((wanted - gap) / wanted) ** 2);

const ORIGIN: Vec3 = [0, 0, 0];
const closestBetween = (from: Vec3, to: Vec3): number => length(nearestOn({ from, to }, ORIGIN));

function danger(course: readonly Vec3[], { rooms, others, neverNearer, elbowRoom }: Traffic, roomToSpare: number): number {
  const fears = course.map((at, moment) => {
    const sureness = 1 - (COURSE.fearFades * moment) / course.length;
    const nearRooms = rooms.reduce((most, room) => Math.max(most, crowding(gapTo(room, at), roomToSpare)), 0);
    const before = Math.max(0, moment - 1);
    const nearShips = others.reduce((most, other) => Math.max(most, crowding(closestBetween(sub(course[before]!, other[before]!), sub(at, other[moment]!)) - neverNearer, elbowRoom)), 0);
    return sureness * (COURSE.fearOfRooms * nearRooms + COURSE.fearOfShips * nearShips);
  });
  return Math.max(...fears) + (COURSE.fearOfStaying * fears.reduce((sum, fear) => sum + fear, 0)) / fears.length;
}

export function turnToward({ at, nose }: Flight, direction: Vec3): number {
  return Math.atan2(dot(cross(normalize(at), nose), direction), dot(nose, direction));
}

export function turningTo(angle: number, eagerness: number, outlookTurn: number, hardestTurn: number): Omit<Wish, 'height'> {
  const steered = (radians: number): number => clampTo(outlookTurn + radians * eagerness, [-hardestTurn, hardestTurn]);
  const theOtherWay = angle - 2 * Math.PI * Math.sign(angle);
  return { turn: steered(angle), otherWay: { turn: steered(theOtherWay), dearerBy: COURSE.longWayRound * (Math.abs(theOtherWay) - Math.abs(angle)) } };
}

export function chooseHelm(flight: Flight, wish: Wish, pilot: Pilot, traffic: Traffic): Helm {
  const fastest = Math.max(1, traffic.outlook.throttle(0), traffic.outlook.throttle(COURSE.surgesWithin));
  const reach = flight.speed * fastest * pilot.lookAheadSeconds + pilot.roomToSpare + COURSE.swingReach;
  const near: Traffic = { ...traffic, rooms: traffic.rooms.filter((room) => gapTo(room, flight.at) < reach) };
  const fan = Array.from({ length: pilot.turnChoices }, (_, index) => pilot.hardestTurn * ((2 * index) / (pilot.turnChoices - 1) - 1));
  const held: Helm = { turn: flight.turn.wanted, height: flight.height.wanted };
  const helms = [held, ...pilot.passMetres.flatMap((pass) => [wish.turn, wish.otherWay.turn, ...fan].map((turn): Helm => ({ turn, height: clampTo(wish.height + pass, traffic.heights) })))];
  const passing = Math.max(1, ...pilot.passMetres);
  const apart = (a: Helm, b: Helm): number => ((a.turn - b.turn) / pilot.hardestTurn) ** 2 + COURSE.mindsHeight * ((a.height - b.height) / passing) ** 2;
  const priced = helms.map((helm) => {
    const asWished = Math.min(apart(helm, wish), apart(helm, { ...wish, turn: wish.otherWay.turn }) + wish.otherWay.dearerBy);
    const cost = asWished + COURSE.holdsCourse * apart(helm, held);
    return { helm, cost };
  }).sort((a, b) => a.cost - b.cost);
  let best = { helm: held, price: Infinity };
  for (const { helm, cost } of priced) {
    if (cost >= best.price) break;
    const price = cost + danger(courseOf(steeredBy(flight, helm), pilot, traffic.outlook, traffic.shown), near, pilot.roomToSpare);
    if (price < best.price) best = { helm, price };
  }
  return best.helm;
}
