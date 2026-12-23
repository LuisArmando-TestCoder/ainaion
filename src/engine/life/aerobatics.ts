/** @central The aerobatics of the flock, flown by every ship at the same moment: a loop, a barrel roll, and a burst that opens like a flower and closes again. A stunt gives each ship its speed onward, upward and aside at every moment, all starting and ending level, so a ship slides in and out of it without a jolt. `flyStunt` is both how a stunt is flown and how it is foreseen: `staysClear` flies the rest of it ahead of time, and a stunt that would come near a room or bring two ships together is not begun, or is left early. */
import { type Flight, flownFor, type Shown } from './flight-course.ts';
import { type Capsule, gapTo } from '../math/capsule.ts';
import { add, cross, distanceBetween, length, normalize, scale, tangentPart, type Vec3 } from '../math/vec3.ts';

export const STUNT = {
  everySeconds: [150, 280],
  seenWithinMetres: 420,
  steadyTurn: 0.26,
  steadyClimb: 5,
  inPlaceMetres: 48,
  longestSeconds: 12,
  loopSeconds: 12,
  loopSlowing: 0.3,
  rollSeconds: 7,
  rollMetres: 20,
  burstSeconds: 11,
  burstLift: 70,
  burstOut: 95,
  foreseeEvery: 0.5,
  roomToSpare: 14,
  apartToSpare: 2,
  surelyClear: 6,
  steerable: 0.5,
  leavingTurn: 0.45,
} as const;

interface Moment {
  readonly onward: number;
  readonly upward: number;
  readonly aside: number;
  readonly top: Vec3;
}

interface StuntPlan {
  readonly seconds: number;
  readonly moment: (progress: number, speed: number, place: Vec3) => Moment;
}

const TURN = 2 * Math.PI;
const begun = (p: number): number => p * p * p * (p * (p * 6 - 15) + 10);
const beginning = (p: number): number => 30 * p * p * (p - 1) * (p - 1);

export const STUNTS = {
  loop: {
    seconds: STUNT.loopSeconds,
    moment: (progress, speed) => {
      const pitch = TURN * begun(progress);
      const pace = speed * (1 - (STUNT.loopSlowing * (1 - Math.cos(pitch))) / 2);
      return { onward: pace * Math.cos(pitch), upward: pace * Math.sin(pitch), aside: 0, top: [0, Math.cos(pitch), -Math.sin(pitch)] };
    },
  },
  barrelRoll: {
    seconds: STUNT.rollSeconds,
    moment: (progress, speed) => {
      const roll = TURN * begun(progress);
      const swing = (STUNT.rollMetres * TURN * beginning(progress)) / STUNT.rollSeconds;
      return { onward: speed, upward: swing * Math.sin(roll), aside: swing * Math.cos(roll), top: [-Math.sin(roll), Math.cos(roll), 0] };
    },
  },
  burst: {
    seconds: STUNT.burstSeconds,
    moment: (progress, speed, [aside, , onward]) => {
      const opening = (Math.PI * Math.sin(TURN * begun(progress)) * beginning(progress)) / STUNT.burstSeconds;
      const out = (STUNT.burstOut * opening) / Math.max(1, Math.hypot(aside, onward));
      return { onward: speed + onward * out, upward: STUNT.burstLift * opening, aside: aside * out, top: [0, 1, 0] };
    },
  },
} as const satisfies Readonly<Record<string, StuntPlan>>;

export type StuntName = keyof typeof STUNTS;
export const STUNT_NAMES = Object.keys(STUNTS) as readonly StuntName[];

export interface StuntFlyer {
  readonly level: Flight;
  readonly place: Vec3;
  readonly slid: number;
  readonly risen: number;
}

export interface Stunt {
  readonly name: StuntName;
  readonly flown: number;
  readonly flyers: readonly StuntFlyer[];
  readonly guide: StuntFlyer;
}

export interface StuntPose extends Flight {
  readonly top: Vec3;
}

const readied = (flight: Flight, place: Vec3): StuntFlyer => ({ level: { ...flight, turn: { ...flight.turn, wanted: 0 } }, place, slid: 0, risen: 0 });

export function beginStunt(name: StuntName, flights: readonly Flight[], places: readonly Vec3[], guide: Flight): Stunt {
  return { name, flown: 0, flyers: flights.map((flight, index) => readied(flight, places[index]!)), guide: readied(guide, [0, 0, 0]) };
}

export const isOver = ({ name, flown }: Stunt): boolean => flown >= STUNTS[name].seconds;

function momentOf({ name, flown }: Stunt, { level, place }: StuntFlyer, later = 0): Moment {
  return STUNTS[name].moment(Math.min(1, (flown + later) / STUNTS[name].seconds), level.speed, place);
}

export function flyStunt(stunt: Stunt, seconds: number): Stunt {
  const onwards = (flyer: StuntFlyer): StuntFlyer => {
    const { onward, upward, aside } = momentOf(stunt, flyer, seconds / 2);
    const level = flownFor({ ...flyer.level, speed: onward }, seconds);
    return { ...flyer, level: { ...level, speed: flyer.level.speed }, slid: flyer.slid + aside * seconds, risen: flyer.risen + upward * seconds };
  };
  return { ...stunt, flyers: stunt.flyers.map(onwards), guide: onwards(stunt.guide), flown: stunt.flown + seconds };
}

function placeOf({ level, slid, risen }: StuntFlyer): Vec3 {
  const up = normalize(level.at);
  return scale(normalize(add(level.at, scale(cross(up, level.nose), slid))), length(level.at) + risen);
}

export function posesOf(stunt: Stunt): readonly StuntPose[] {
  return stunt.flyers.map((flyer) => {
    const { onward, upward, aside, top } = momentOf(stunt, flyer);
    const at = placeOf(flyer);
    const up = normalize(at);
    const ahead = normalize(tangentPart(flyer.level.nose, up));
    const side = cross(up, ahead);
    const over = add(scale(ahead, onward), scale(side, aside));
    const facing = onward < 0 ? -1 : 1;
    const height = { value: length(at), change: upward + flyer.level.height.change, wanted: flyer.level.height.wanted };
    const nose = length(over) > 1e-6 ? scale(normalize(over), facing) : ahead;
    return { at, nose, speed: facing * length(over), turn: flyer.level.turn, height, top: add(add(scale(side, top[0]), scale(up, top[1])), scale(ahead, top[2])) };
  });
}

export function isSteerable(stunt: Stunt): boolean {
  return stunt.flyers.every((flyer) => momentOf(stunt, flyer).onward > STUNT.steerable * flyer.level.speed);
}

export function leftEarly(pose: Flight, turning: number): Flight {
  const forward = pose.speed < 0 ? -1 : 1;
  return { at: pose.at, nose: scale(pose.nose, forward), speed: pose.speed * forward, turn: { value: turning, change: 0, wanted: 0 }, height: pose.height };
}

export function staysClear(stunt: Stunt, closed: readonly Capsule[], neverNearer: number, shown: readonly Shown[], extra = 0): boolean {
  let ahead = stunt;
  while (!isOver(ahead)) {
    ahead = flyStunt(ahead, STUNT.foreseeEvery);
    const later = ahead.flown - stunt.flown;
    const spots = ahead.flyers.map((flyer, index) => shown[index]!({ ...flyer.level, at: placeOf(flyer) }, later));
    if (spots.some((at) => closed.some((room) => gapTo(room, at) < STUNT.roomToSpare + extra))) return false;
    if (spots.some((at, index) => spots.slice(index + 1).some((other) => distanceBetween(at, other) < neverNearer + STUNT.apartToSpare + extra))) return false;
  }
  return true;
}

export function isSteady({ turn, height, at }: Flight, place: Vec3): boolean {
  return Math.abs(turn.value) < STUNT.steadyTurn && Math.abs(height.change) < STUNT.steadyClimb && distanceBetween(at, place) < STUNT.inPlaceMetres;
}
