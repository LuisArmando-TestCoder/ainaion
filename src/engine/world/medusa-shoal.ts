/** @central Where the medusas swim. They live in small flocks that chase the night: every flock has a place in the dark that moves with it, and the flock nearest to the watcher makes for the sky around them, as far as the dark reaches. No path is laid out. Each medusa is carried by the night current, keeps loosely with its flock, wheels around its middle, winds a slow spiral around its own course, and gives way before its strands touch a neighbour, a landmark or the ground. The body turns towards its course like a soft spring, and the bell bends after it. Only a leap of the clock lays the flocks down anew. */
import { type Capsule, nearestOn } from '../math/capsule.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { liftAt, type Medusa, type MedusaPose } from './medusa.ts';
import { nightCurrentAt } from './night-current.ts';
import { SKY_FRAME, sunDirection } from './sky.ts';
import { PLANET } from './terrain-params.ts';

export const MEDUSA_FLOCKS: readonly (readonly Medusa[])[] = [
  [
    { kind: 'blossom', radius: 6.4, beatSeconds: 4.6, startsAt: 0 },
    { kind: 'violet', radius: 4.4, beatSeconds: 3.7, startsAt: 0.4 },
    { kind: 'lagoon', radius: 5, beatSeconds: 4.1, startsAt: 0.7 },
    { kind: 'ember', radius: 3.8, beatSeconds: 3.4, startsAt: 0.2 },
    { kind: 'rose', radius: 4.6, beatSeconds: 4.3, startsAt: 0.55 },
    { kind: 'blossom', radius: 3.4, beatSeconds: 3.2, startsAt: 0.85 },
  ],
  [
    { kind: 'lagoon', radius: 6, beatSeconds: 4.5, startsAt: 0.1 },
    { kind: 'blossom', radius: 4.6, beatSeconds: 3.9, startsAt: 0.5 },
    { kind: 'lagoon', radius: 3.6, beatSeconds: 3.3, startsAt: 0.8 },
    { kind: 'violet', radius: 5, beatSeconds: 4.2, startsAt: 0.3 },
    { kind: 'rose', radius: 3.8, beatSeconds: 3.5, startsAt: 0.65 },
  ],
  [
    { kind: 'ember', radius: 5.6, beatSeconds: 4.4, startsAt: 0.6 },
    { kind: 'rose', radius: 4.8, beatSeconds: 4, startsAt: 0.15 },
    { kind: 'ember', radius: 3.6, beatSeconds: 3.3, startsAt: 0.45 },
    { kind: 'blossom', radius: 4.2, beatSeconds: 3.8, startsAt: 0.9 },
  ],
];

export const MEDUSA_DANCE = {
  homes: [0, 0.8, -0.8],
  darkEnough: -0.42,
  duskFrom: -0.3,
  duskPace: 3,
  circles: { metres: 40, seconds: 260 },
  staysWithin: 110,
  chase: { pace: 2.8, from: 6, fullAt: 80 },
  gathers: { from: 20, fullAt: 52, pace: 1.6 },
  wheels: { pace: 0.55, at: 22, turnsIn: 170 },
  spirals: { least: 0.5, most: 1.2, seconds: 23, swellsIn: 73, courseSeconds: 7 },
  gapMetres: 16,
  foresees: 1.6,
  girth: 1,
  trails: 5.6,
  pushes: 5,
  fastest: 3.3,
  easeSeconds: 2.1,
  height: { above: 58, apart: 11, eases: 0.16, fastest: 1.3, looksAhead: 26, smooths: 0.4 },
  leansPerPace: 0.2,
  mostLean: 0.65,
  turnSpring: 0.7,
  turnDamping: 1.05,
  spins: 0.09,
  bendSeconds: 1.5,
  sways: 0.13,
  mostBend: 0.42,
  livelier: 0.3,
} as const;

export const MEDUSA_SHOAL = { leapSeconds: 0.5, settledSeconds: 40, settlingStep: 0.1 } as const;

export interface Night {
  readonly skyline: (direction: Vec3) => number;
  readonly closed: readonly Capsule[];
}

export interface MedusaShoal {
  readonly medusas: readonly Medusa[];
  readonly lay: (viewer: Vec3, seconds: number) => void;
  readonly step: (viewer: Vec3, seconds: number) => void;
  readonly poses: (blend: number) => readonly MedusaPose[];
  readonly middleOf: (flock: number) => Vec3;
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
}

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

function homeOf(flock: number, sun: Vec3): Vec3 {
  return rotateAround(scale(sun, -1), SKY_FRAME.axis, D.homes[flock % D.homes.length]!);
}

function circling(around: Vec3, seconds: number): Vec3 {
  const turn = (TAU * seconds) / D.circles.seconds;
  const aside = anyPerpendicular(around);
  const offset = add(scale(aside, Math.cos(turn)), scale(cross(around, aside), Math.sin(turn)));
  return normalize(add(around, scale(offset, D.circles.metres / PLANET.radius)));
}

function givesWay(body: Capsule, other: Capsule): Vec3 {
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

export function createMedusaShoal(flocks: readonly (readonly Medusa[])[], { skyline, closed }: Night, viewer: Vec3, now: number): MedusaShoal {
  const medusas = flocks.flat();
  const flockOf = flocks.flatMap((flock, index) => flock.map(() => index));
  let swimmers: readonly Swimmer[] = [];
  let before: readonly Swimmer[] = [];
  let last = now;
  let nearestFlock = 0;
  let measured = 0;

  const middleOf = (flock: number): Vec3 => {
    const members = swimmers.filter((swimmer) => swimmer.flock === flock);
    return scale(members.reduce<Vec3>((sum, { at }) => add(sum, at), NOWHERE), 1 / members.length);
  };
  const goalOf = (flock: number, watcher: Vec3, seconds: number): Vec3 => {
    const sun = sunDirection(seconds);
    return darkNear(flock === nearestFlock ? circling(darkNear(normalize(watcher), sun), seconds) : homeOf(flock, sun), sun);
  };
  const chooseNearest = (middles: readonly Vec3[], watcher: Vec3): void => {
    const metres = middles.map((middle) => distanceBetween(middle, watcher));
    const closest = metres.indexOf(Math.min(...metres));
    if (metres[closest]! + D.staysWithin < metres[nearestFlock]!) nearestFlock = closest;
  };

  const steered = (swimmer: Swimmer, index: number, middle: Vec3, goal: Vec3, sun: Vec3, bodies: readonly Capsule[], seconds: number): { readonly velocity: Vec3; readonly hurry: number } => {
    const { at, own, course, floor, flock } = swimmer;
    const height = length(at);
    const up = scale(at, 1 / height);
    const toGoal = tangentPart(sub(scale(goal, length(middle)), middle), up);
    const chase = scale(normalize(toGoal), D.chase.pace * smoothstep(D.chase.from, D.chase.fullAt, length(toGoal)));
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
    const climbs = scale(up, Math.max(-D.height.fastest, Math.min(2 * D.height.fastest, (wantedHeight - height) * D.height.eases)));
    const roomed = [...bodies.filter((_, other) => other !== index), ...closed].reduce<Vec3>((sum, other) => add(sum, givesWay(bodies[index]!, other)), NOWHERE);
    const played = [chase, gathers, wheels, spirals, dusk, climbs, nightCurrentAt(at, seconds)].reduce(add);
    const hurry = length(roomed);
    return { velocity: atMost(add(scale(atMost(played, D.fastest), 1 / (1 + hurry)), roomed), D.fastest), hurry };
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

  const swum = (watcher: Vec3, seconds: number, passed: number): readonly Swimmer[] => {
    const middles = flocks.map((_, flock) => middleOf(flock));
    chooseNearest(middles, watcher);
    const goals = flocks.map((_, flock) => goalOf(flock, watcher, seconds));
    const sun = sunDirection(seconds);
    const bodies = swimmers.map(({ medusa, at, axis, velocity, turning }) => bodyOf(medusa, add(at, scale(velocity, D.foresees)), normalize(add(axis, scale(cross(turning, axis), D.foresees)))));
    measured = (measured + 1) % swimmers.length;
    return swimmers.map((swimmer, index) => {
      const { medusa, flock, course } = swimmer;
      const wanted = steered(swimmer, index, middles[flock]!, goals[flock]!, sun, bodies, seconds);
      const velocity = mix(swimmer.velocity, wanted.velocity, easing(passed, D.easeSeconds / (1 + wanted.hurry)));
      const at = add(swimmer.at, scale(velocity, passed));
      const up = normalize(at);
      const effort = Math.min(1, length(velocity) / D.fastest);
      const floor = index === measured ? swimmer.floor + (groundAhead(at, velocity) - swimmer.floor) * D.height.smooths : swimmer.floor;
      return {
        ...swimmer,
        ...turned(swimmer, velocity, up, wanted.hurry, seconds, passed),
        at,
        velocity,
        course: mix(course, velocity, easing(passed, D.spirals.courseSeconds)),
        beat: swimmer.beat + (passed / medusa.beatSeconds) * (1 - D.livelier / 2 + D.livelier * effort),
        floor,
      };
    });
  };
  const groundAhead = (at: Vec3, velocity: Vec3): number => {
    const ahead = add(at, scale(normalize(velocity), D.height.looksAhead));
    return Math.max(skyline(normalize(at)), skyline(normalize(ahead)));
  };

  const laid = (watcher: Vec3, seconds: number): readonly Swimmer[] =>
    medusas.map((medusa, index) => {
      const flock = flockOf[index]!;
      const place = index - flockOf.indexOf(flock);
      const middle = goalOf(flock, watcher, seconds);
      const aside = anyPerpendicular(middle);
      const out = rotateAround(aside, middle, place * GOLDEN);
      const floor = skyline(middle);
      const at = add(scale(middle, floor + D.height.above), scale(out, 12 + 14 * Math.sqrt(place)));
      const up = normalize(at);
      return { medusa, flock, own: (index * 0.618034 + 0.31) % 1, at, velocity: NOWHERE, course: out, axis: up, side: normalize(tangentPart(out, up)), turning: NOWHERE, bend: NOWHERE, beat: medusa.startsAt, floor };
    });
  const lay = (watcher: Vec3, seconds: number): void => {
    nearestFlock = 0;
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
    step: (watcher, seconds) => {
      const passed = seconds - last;
      if (passed < 0 || passed > MEDUSA_SHOAL.leapSeconds) return lay(watcher, seconds);
      if (passed === 0) return;
      before = swimmers;
      swimmers = swum(watcher, seconds, passed);
      last = seconds;
    },
    poses: (blend) =>
      swimmers.map((now, index) => {
        const was = before[index]!;
        const axis = normalize(mix(was.axis, now.axis, blend));
        const beat = was.beat + (now.beat - was.beat) * blend;
        return {
          at: add(mix(was.at, now.at, blend), scale(axis, now.medusa.radius * liftAt(beat))),
          axis,
          side: normalize(tangentPart(mix(was.side, now.side, blend), axis)),
          bend: mix(was.bend, now.bend, blend),
          beat,
        };
      }),
  };
}
