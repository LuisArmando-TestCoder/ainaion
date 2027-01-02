/** @central Where the medusas swim. Each kind has one flock, and every medusa is about as tall as the being that watches them. The flocks chase the night: each has a place around the watcher, or at the nearest edge of the dark while the watcher stands in the day, and drifts there with the turning planet. No path is laid out. Each medusa is carried by the night current, keeps loosely with its flock, wheels around its middle, winds a slow spiral around its own course, and gives way before its strands touch a neighbour, the watcher or the tree of light. Flocks steer around each other as a whole, and over trees and rocks. The body turns towards its course like a soft spring, and the bell bends after it. A flock left far behind, under the horizon of everyone who looks, is carried to a nearer place that is still under it. Only a leap of the clock lays the flocks down anew. */
import { type Capsule, nearestOn } from '../math/capsule.ts';
import { keepTuples } from '../math/packed.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { liftAt, type Medusa, MEDUSA_KINDS, type MedusaKindName, type MedusaPose } from './medusa.ts';
import { nightCurrentAt } from './night-current.ts';
import type { Restore } from '../math/restore.ts';
import type { SunAt } from './planet-turn.ts';
import { sunDirection } from './sky.ts';
import { PLANET } from './terrain-params.ts';

export const MEDUSA_FLOCK = { size: 9, bodyMetres: 1.85, smallest: 0.84, largest: 1.12, beatSeconds: 2.4 } as const;

const GOLDEN_SHARE = 0.618034;
const F = MEDUSA_FLOCK;

function flockOf(kind: MedusaKindName): readonly Medusa[] {
  const { tall, armsLong } = MEDUSA_KINDS[kind];
  return Array.from({ length: F.size }, (_, index) => {
    const share = (index * GOLDEN_SHARE + 0.9) % 1;
    const size = F.smallest + (F.largest - F.smallest) * share;
    return { kind, radius: (F.bodyMetres * size) / (tall + armsLong), beatSeconds: F.beatSeconds * size, startsAt: (index * GOLDEN_SHARE) % 1 };
  });
}

export const MEDUSA_FLOCKS: readonly (readonly Medusa[])[] = (Object.keys(MEDUSA_KINDS) as MedusaKindName[]).map(flockOf);

export const MEDUSA_DANCE = {
  places: { nearest: 11, apart: 12, turnsIn: 900 },
  darkEnough: -0.42,
  duskFrom: -0.25,
  duskPace: 2.4,
  chase: { pace: 0.8, from: 2.5, fullAt: 10, hurries: 1.8, hurriesFrom: 22, hurriesAt: 55 },
  gathers: { from: 2.4, fullAt: 6.5, pace: 0.6 },
  room: { metres: 22, pace: 3.2, stepsAside: 0.7, foresees: 2.5 },
  wheels: { pace: 0.24, at: 3, turnsIn: 97 },
  spirals: { least: 0.14, most: 0.4, seconds: 10, swellsIn: 47, courseSeconds: 4 },
  gapMetres: 1.8,
  foresees: 1.1,
  girth: 1,
  trails: 5.6,
  pushes: 2.2,
  fastest: 2.8,
  easeSeconds: 1.2,
  height: { above: 4.5, apart: 0.7, eases: 1, rises: 2.6, sinks: 0.5, looksAhead: [0, 3, 8], smooths: 0.12, slowsBelow: 0.9, slows: 1.6 },
  leansPerPace: 0.42,
  mostLean: 0.7,
  turnSpring: 1.3,
  turnDamping: 1.45,
  spins: 0.13,
  bendSeconds: 1.1,
  sways: 0.13,
  mostBend: 0.42,
  livelier: 0.3,
  walker: { tall: 1.8, wide: 0.5 },
} as const;

export const MEDUSA_SHOAL = { stepSeconds: 1 / 60, leapSeconds: 0.5, settledSeconds: 30, settlingStep: 0.1, thinksEvery: 3, feelsPerStep: 4, leftBehind: 150, outOfSight: 112 } as const;

export interface Night {
  readonly skyline: (direction: Vec3) => number;
  readonly closed: readonly Capsule[];
  readonly sunAt?: SunAt;
}

export interface MedusaShoal {
  readonly medusas: readonly Medusa[];
  readonly lay: (viewer: Vec3, seconds: number) => void;
  readonly step: (viewer: Vec3, seconds: number, eyes?: readonly Vec3[]) => void;
  readonly poses: (blend: number) => readonly MedusaPose[];
  readonly middleOf: (flock: number) => Vec3;
  readonly keep: () => Restore;
}

interface Wish {
  readonly velocity: Vec3;
  readonly hurry: number;
}

interface Swimmer {
  readonly medusa: Medusa;
  readonly flock: number;
  readonly own: number;
  readonly at: Vec3;
  readonly velocity: Vec3;
  readonly course: Vec3;
  readonly axis: Vec3;
  readonly side: Vec3;
  readonly turning: Vec3;
  readonly bend: Vec3;
  readonly beat: number;
  readonly floor: number;
  readonly wanted: Wish;
}

const VECTORS_EACH = 9;
type SwimmerVectors = readonly [Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3, Vec3];

const vectorsOf = ({ at, velocity, course, axis, side, turning, bend, wanted, beat, floor }: Swimmer): SwimmerVectors => [at, velocity, course, axis, side, turning, bend, wanted.velocity, [wanted.hurry, beat, floor]];
const swimmerFrom = (swimmer: Swimmer, [at, velocity, course, axis, side, turning, bend, wish, [hurry, beat, floor]]: SwimmerVectors): Swimmer => ({ ...swimmer, at, velocity, course, axis, side, turning, bend, beat, floor, wanted: { velocity: wish, hurry } });

const TAU = 2 * Math.PI;
const GOLDEN = 2.399963;
const NOWHERE: Vec3 = [0, 0, 0];
const D = MEDUSA_DANCE;

const atMost = (v: Vec3, most: number): Vec3 => scale(v, Math.min(1, most / Math.max(length(v), 1e-9)));
const easing = (seconds: number, over: number): number => 1 - Math.exp(-seconds / over);

export function bodyOf({ radius }: Medusa, at: Vec3, axis: Vec3): Capsule {
  return { from: at, to: sub(at, scale(axis, radius * D.trails)), radius: radius * D.girth };
}

export function darkNear(direction: Vec3, sun: Vec3): Vec3 {
  const height = dot(direction, sun);
  if (height <= D.darkEnough) return direction;
  const outward = normalize(tangentPart(direction, sun));
  return normalize(add(scale(outward, Math.sqrt(1 - D.darkEnough ** 2)), scale(sun, D.darkEnough)));
}

function placeUnder(sun: Vec3, flock: number, watcher: Vec3, seconds: number): Vec3 {
  const around = darkNear(normalize(watcher), sun);
  const turn = flock * GOLDEN + (TAU * seconds) / D.places.turnsIn;
  const aside = anyPerpendicular(around);
  const offset = add(scale(aside, Math.cos(turn)), scale(cross(around, aside), Math.sin(turn)));
  return normalize(add(around, scale(offset, (D.places.nearest + D.places.apart * flock) / PLANET.radius)));
}

const spanOf = ({ from, to, radius }: Capsule): number => distanceBetween(from, to) / 2 + radius;

function isApart(body: Capsule, other: Capsule): boolean {
  const room = spanOf(body) + spanOf(other) + D.gapMetres;
  const [x, y, z] = [0, 1, 2].map((axis) => (body.from[axis]! + body.to[axis]! - other.from[axis]! - other.to[axis]!) / 2) as [number, number, number];
  return x * x + y * y + z * z > room * room;
}

function givesWay(body: Capsule, other: Capsule): Vec3 {
  if (isApart(body, other)) return NOWHERE;
  let nearest = Infinity;
  let away = NOWHERE;
  for (const share of [0, 0.25, 0.5, 0.75, 1]) {
    const own = mix(body.from, body.to, share);
    const aside = sub(own, nearestOn(other, own));
    const metres = length(aside);
    if (metres < nearest) [nearest, away] = [metres, aside];
  }
  const gap = nearest - body.radius - other.radius;
  if (gap >= D.gapMetres) return NOWHERE;
  const near = 1 - gap / D.gapMetres;
  return scale(normalize(away), D.pushes * near * near);
}

export function createMedusaShoal(flocks: readonly (readonly Medusa[])[], { skyline, closed, sunAt = sunDirection }: Night, viewer: Vec3, now: number): MedusaShoal {
  const placeOf = (flock: number, watcher: Vec3, seconds: number): Vec3 => placeUnder(sunAt(seconds), flock, watcher, seconds);
  const medusas = flocks.flat();
  const flockAt = flocks.flatMap((flock, index) => flock.map(() => index));
  let swimmers: readonly Swimmer[] = [];
  let before: readonly Swimmer[] = [];
  let last = now;
  let tick = 0;
  let stepsApart = 1;

  const middleOf = (flock: number): Vec3 => {
    const members = swimmers.filter((swimmer) => swimmer.flock === flock);
    return scale(members.reduce<Vec3>((sum, { at }) => add(sum, at), NOWHERE), 1 / members.length);
  };
  const driftOf = (flock: number): Vec3 => {
    const members = swimmers.filter((swimmer) => swimmer.flock === flock);
    return scale(members.reduce<Vec3>((sum, { velocity }) => add(sum, velocity), NOWHERE), 1 / members.length);
  };
  const makingRoom = (middles: readonly Vec3[], soon: readonly Vec3[], flock: number): Vec3 => {
    const own = middles[flock]!;
    const up = normalize(own);
    const pushed = middles.reduce<Vec3>((sum, other, index) => {
      const metres = Math.min(distanceBetween(own, other), distanceBetween(soon[flock]!, soon[index]!));
      if (index === flock || metres >= D.room.metres) return sum;
      const away = normalize(tangentPart(sub(own, other), up));
      return add(sum, scale(add(away, scale(cross(up, away), D.room.stepsAside)), D.room.pace * (1 - metres / D.room.metres)));
    }, NOWHERE);
    return pushed;
  };

  const steered = (swimmer: Swimmer, index: number, middle: Vec3, goal: Vec3, room: Vec3, sun: Vec3, bodies: readonly Capsule[], seconds: number): Wish => {
    const { at, own, course, floor, flock } = swimmer;
    const height = length(at);
    const up = scale(at, 1 / height);
    const toGoal = tangentPart(sub(scale(goal, length(middle)), middle), up);
    const left = length(toGoal);
    const chase = scale(normalize(toGoal), D.chase.pace * smoothstep(D.chase.from, D.chase.fullAt, left) + D.chase.hurries * smoothstep(D.chase.hurriesFrom, D.chase.hurriesAt, left));
    const inward = tangentPart(sub(middle, at), up);
    const apart = length(inward);
    const gathers = scale(normalize(inward), D.gathers.pace * smoothstep(D.gathers.from, D.gathers.fullAt, apart));
    const wheeling = Math.sin((TAU * seconds) / D.wheels.turnsIn + flock * 2);
    const wheels = scale(cross(up, inward), (D.wheels.pace * wheeling) / Math.max(D.wheels.at, apart));
    const swell = 0.5 + 0.5 * Math.sin((TAU * seconds) / D.spirals.swellsIn + own * 9);
    const winding = ((TAU * seconds) / D.spirals.seconds) * (0.8 + 0.4 * own) * (index % 2 === 0 ? 1 : -1) + own * TAU;
    const across = normalize(cross(up, course));
    const spirals = scale(add(scale(across, Math.cos(winding)), scale(up, 0.75 * Math.sin(winding))), D.spirals.least + (D.spirals.most - D.spirals.least) * swell);
    const dusk = scale(normalize(tangentPart(scale(sun, -1), up)), D.duskPace * smoothstep(D.duskFrom, D.duskFrom + 0.1, dot(up, sun)));
    const wantedHeight = floor + D.height.above + D.height.apart * Math.sin(own * 40 + index);
    const climbs = scale(up, Math.max(-D.height.sinks, Math.min(D.height.rises, (wantedHeight - height) * D.height.eases)));
    const roomed = bodies.reduce<Vec3>((sum, other, at) => (at === index ? sum : add(sum, givesWay(bodies[index]!, other))), NOWHERE);
    const tooLow = Math.max(0, wantedHeight - height - D.height.slowsBelow);
    const onward = scale([chase, gathers, wheels, dusk].reduce(add), 1 / (1 + tooLow * D.height.slows));
    const played = [onward, spirals, climbs, nightCurrentAt(at, seconds)].reduce(add);
    const hurry = length(roomed);
    return { velocity: atMost(add(scale(atMost(played, D.fastest), 1 / (1 + hurry + length(room))), add(room, roomed)), D.fastest), hurry };
  };

  const turned = (swimmer: Swimmer, velocity: Vec3, up: Vec3, hurry: number, seconds: number, passed: number): Pick<Swimmer, 'axis' | 'side' | 'turning' | 'bend'> => {
    const { own } = swimmer;
    const onward = tangentPart(velocity, up);
    const pace = length(onward);
    const lean = Math.min(D.mostLean, (pace * D.leansPerPace) / (1 + hurry));
    const wanted = add(scale(up, Math.cos(lean)), scale(onward, Math.sin(lean) / Math.max(pace, 1e-6)));
    const turning = add(scale(swimmer.turning, Math.exp(-D.turnDamping * passed)), scale(cross(swimmer.axis, wanted), D.turnSpring * passed));
    const moved = (v: Vec3): Vec3 => add(v, scale(cross(turning, v), passed));
    const axis = normalize(moved(swimmer.axis));
    const spin = D.spins * (own < 0.5 ? -1 : 1) * (0.6 + 0.8 * own) * passed;
    const side = normalize(tangentPart(rotateAround(moved(swimmer.side), axis, spin), axis));
    const over = cross(side, axis);
    const swayAt = (rate: number): number => D.sways * Math.sin(seconds * rate + own * 50);
    const lags = add(scale(cross(turning, axis), D.bendSeconds), add(scale(side, swayAt(0.43)), scale(over, swayAt(0.31))));
    return { axis, side, turning, bend: atMost(mix(swimmer.bend, lags, easing(passed, 0.8)), D.mostBend) };
  };

  const roofOver = (at: Vec3, velocity: Vec3): number => Math.max(...D.height.looksAhead.map((metres) => skyline(normalize(add(at, scale(normalize(velocity), metres))))));
  const felt = (swimmer: Swimmer, index: number, at: Vec3, velocity: Vec3): number => {
    if ((index + tick * MEDUSA_SHOAL.feelsPerStep) % swimmers.length >= MEDUSA_SHOAL.feelsPerStep) return swimmer.floor;
    const roof = roofOver(at, velocity);
    return roof > swimmer.floor ? roof : swimmer.floor + (roof - swimmer.floor) * D.height.smooths;
  };

  const swum = (watcher: Vec3, seconds: number, passed: number): readonly Swimmer[] => {
    tick += 1;
    const thinksAll = passed > 1 / 30;
    const middles = flocks.map((_, flock) => middleOf(flock));
    const goals = flocks.map((_, flock) => placeOf(flock, watcher, seconds));
    const soon = middles.map((middle, flock) => add(middle, scale(driftOf(flock), D.room.foresees)));
    const rooms = flocks.map((_, flock) => makingRoom(middles, soon, flock));
    const sun = sunAt(seconds);
    const foreseen = swimmers.map(({ medusa, at, axis, velocity, turning }) => bodyOf(medusa, add(at, scale(velocity, D.foresees)), normalize(add(axis, scale(cross(turning, axis), D.foresees)))));
    const being: Capsule = { from: watcher, to: add(watcher, scale(normalize(watcher), D.walker.tall)), radius: D.walker.wide };
    const bodies = [...foreseen, being, ...closed];
    return swimmers.map((swimmer, index) => {
      const { medusa, flock, course } = swimmer;
      const thinks = thinksAll || index % MEDUSA_SHOAL.thinksEvery === tick % MEDUSA_SHOAL.thinksEvery;
      const wanted = thinks ? steered(swimmer, index, middles[flock]!, goals[flock]!, rooms[flock]!, sun, bodies, seconds) : swimmer.wanted;
      const velocity = mix(swimmer.velocity, wanted.velocity, easing(passed, D.easeSeconds / (1 + wanted.hurry)));
      const at = add(swimmer.at, scale(velocity, passed));
      const up = normalize(at);
      const effort = Math.min(1, length(velocity) / D.fastest);
      return {
        ...swimmer,
        ...turned(swimmer, velocity, up, wanted.hurry, seconds, passed),
        at,
        velocity,
        wanted,
        course: mix(course, velocity, easing(passed, D.spirals.courseSeconds)),
        beat: swimmer.beat + (passed / medusa.beatSeconds) * (1 - D.livelier / 2 + D.livelier * effort),
        floor: felt(swimmer, index, at, velocity),
      };
    });
  };

  const fetched = (watcher: Vec3, eyes: readonly Vec3[], seconds: number): void => {
    const everyone = [watcher, ...eyes];
    const nearestTo = (place: Vec3): number => Math.min(...everyone.map((eye) => distanceBetween(eye, place)));
    flocks.forEach((_, flock) => {
      const middle = middleOf(flock);
      const goal = scale(placeOf(flock, watcher, seconds), length(middle));
      if (distanceBetween(middle, goal) < MEDUSA_SHOAL.leftBehind || nearestTo(middle) < MEDUSA_SHOAL.leftBehind) return;
      const outward = normalize(tangentPart(sub(middle, goal), normalize(goal)));
      const others = flocks.map((_, index) => middleOf(index)).filter((_, index) => index !== flock);
      const isFree = (place: Vec3): boolean => nearestTo(place) >= MEDUSA_SHOAL.outOfSight && others.every((other) => distanceBetween(place, scale(normalize(other), length(place))) > D.room.metres);
      const offsets = [NOWHERE, ...[0, 0.35, -0.35, 0.7, -0.7].map((turn) => scale(rotateAround(outward, normalize(goal), turn), MEDUSA_SHOAL.outOfSight + D.places.apart))];
      const place = offsets.map((offset) => darkNear(normalize(add(goal, offset)), sunAt(seconds))).find((up) => isFree(scale(up, length(middle))));
      if (!place) return;
      const fresh = laid(watcher, seconds, place);
      swimmers = swimmers.map((swimmer, index) => (swimmer.flock === flock ? fresh[index]! : swimmer));
      before = before.map((swimmer, index) => (swimmer.flock === flock ? fresh[index]! : swimmer));
    });
  };

  const laid = (watcher: Vec3, seconds: number, place?: Vec3): readonly Swimmer[] =>
    medusas.map((medusa, index) => {
      const flock = flockAt[index]!;
      const seat = index - flockAt.indexOf(flock);
      const middle = place ?? placeOf(flock, watcher, seconds);
      const aside = anyPerpendicular(middle);
      const out = rotateAround(aside, middle, seat * GOLDEN);
      const up = normalize(add(middle, scale(out, (1.9 * Math.sqrt(seat + 0.4)) / PLANET.radius)));
      const floor = roofOver(scale(up, PLANET.radius), out);
      const at = scale(up, floor + D.height.above);
      return { medusa, flock, own: (index * GOLDEN_SHARE + 0.31) % 1, at, velocity: NOWHERE, course: out, axis: up, side: normalize(tangentPart(out, up)), turning: NOWHERE, bend: NOWHERE, beat: medusa.startsAt, floor, wanted: { velocity: NOWHERE, hurry: 0 } };
    });
  const lay = (watcher: Vec3, seconds: number): void => {
    const start = seconds - MEDUSA_SHOAL.settledSeconds;
    swimmers = laid(watcher, start);
    for (let at = start; at < seconds; at += MEDUSA_SHOAL.settlingStep) swimmers = swum(watcher, at, MEDUSA_SHOAL.settlingStep);
    before = swimmers;
    last = seconds;
  };
  lay(viewer, now);

  return {
    medusas,
    lay,
    middleOf,
    keep: () => {
      const kept = { last, tick };
      const vectorsKept = keepTuples(swimmers.flatMap(vectorsOf));
      return () => {
        const vectors = vectorsKept();
        before = swimmers;
        swimmers = swimmers.map((swimmer, index) => swimmerFrom(swimmer, vectors.slice(index * VECTORS_EACH, (index + 1) * VECTORS_EACH) as readonly Vec3[] as SwimmerVectors));
        ({ last, tick } = kept);
      };
    },
    step: (watcher, seconds, eyes = []) => {
      const passed = seconds - last;
      if (passed < 0 || passed > MEDUSA_SHOAL.leapSeconds) return lay(watcher, seconds);
      if (passed === 0) return;
      before = swimmers;
      stepsApart = Math.max(1, Math.round(passed / MEDUSA_SHOAL.stepSeconds));
      swimmers = swum(watcher, seconds, passed);
      last = seconds;
      fetched(watcher, eyes, seconds);
    },
    poses: (blend) => {
      const share = 1 - (1 - blend) / stepsApart;
      return swimmers.map((now, index) => {
        const was = before[index]!;
        const axis = normalize(mix(was.axis, now.axis, share));
        const beat = was.beat + (now.beat - was.beat) * share;
        return {
          at: add(mix(was.at, now.at, share), scale(axis, now.medusa.radius * liftAt(beat))),
          axis,
          side: normalize(tangentPart(mix(was.side, now.side, share), axis)),
          bend: mix(was.bend, now.bend, share),
          beat,
        };
      });
    },
  };
}
