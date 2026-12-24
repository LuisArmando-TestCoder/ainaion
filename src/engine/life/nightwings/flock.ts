/** @central One flock of night butterflies in the open air. It drifts the way the fireflies do: the slow night air carries it, every butterfly wanders on a rhythm of its own, and the whole flock is only loosely drawn along its journey over the land. When someone comes near, a fright runs through it, and for some seconds it is a tight, darting flock before it calms down and drifts on. It never seeks or follows a creature: a giant in its way is a solid thing like a tree, which it parts around and leaves behind. Flying follows the three rules of boids, and rays at ever wider angles keep it off the ground and out of solid things. */
import { type Block, type Blocks, blocksOf } from '../../math/blocks.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createRng } from '../../rng/rng.ts';
import { clearWay } from './clear-way.ts';
import { flockmatesOf } from './flockmates.ts';
import type { Journey } from './journey.ts';
import { NIGHTWING_DRIFT, NIGHTWING_FLIGHT, NIGHTWING_FLOCK, NIGHTWING_FRIGHT, NIGHTWING_JOURNEY, NIGHTWING_SIGHT, NIGHTWING_SKIN, NIGHTWING_WHIM } from './plan.ts';

export interface NightwingAir {
  readonly groundRadius: (up: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly currentAt: (at: Vec3) => Vec3;
  readonly solids: readonly Block[];
  readonly scares: readonly Vec3[];
}

export interface NightwingFlock {
  readonly count: number;
  readonly isFrightened: () => boolean;
  readonly travelled: () => number;
  readonly middle: () => Vec3;
  readonly placeOf: (index: number) => Vec3;
  readonly aheadOf: (index: number) => Vec3;
  readonly step: (air: NightwingAir, seconds: number) => void;
}

export interface FlockStart {
  readonly count: number;
  readonly seed: number;
  readonly journey: Journey;
  readonly metres: number;
  readonly groundRadius: NightwingAir['groundRadius'];
}

type Whims = Readonly<Record<'farOut' | 'highUp' | 'shiftsAfter', readonly [number, number]>>;

const NOWHERE: Vec3 = [0, 0, 0];
const NEVER = Infinity;
const LOOK_STRIDE = 197;
const TAU = 2 * Math.PI;

const blended = (from: number, to: number, share: number): number => from + (to - from) * share;

function clamped(push: Vec3, most: number): Vec3 {
  const size = length(push);
  return size > most ? scale(push, most / size) : push;
}

function steering(toward: Vec3, speed: Vec3): Vec3 {
  if (dot(toward, toward) === 0) return NOWHERE;
  return clamped(sub(scale(normalize(toward), NIGHTWING_FLIGHT.fastest), speed), NIGHTWING_FLIGHT.hardestSteer);
}

export function createNightwingFlock({ count, seed, journey, metres, groundRadius: groundAtStart }: FlockStart): NightwingFlock {
  const rng = createRng(seed);
  const between = ([least, most]: readonly [number, number]): number => blended(least, most, rng());
  const places = new Float64Array(count * 3);
  const speeds = new Float64Array(count * 3);
  const pushes = new Float64Array(count * 3);
  const hurry = new Float64Array(count);
  const startledAt = new Float64Array(count).fill(NEVER);
  const own = Array.from({ length: count }, () => [rng(), rng(), rng()] as const);
  const near: (readonly number[])[] = Array.from({ length: count }, () => []);
  const read = (from: Float64Array, index: number): Vec3 => [from[index * 3]!, from[index * 3 + 1]!, from[index * 3 + 2]!];
  const write = (into: Float64Array, index: number, value: Vec3): void => into.set(value, index * 3);

  let now = 0;
  let steps = 0;
  let calmAt = 0;
  let travelled = metres;
  let middle = NOWHERE;
  let whim = { at: NOWHERE, until: 0 };

  const besides = (around: Vec3, far: number): Vec3 => {
    const up = normalize(around);
    const east = anyPerpendicular(up);
    const turn = rng() * TAU;
    return normalize(add(around, add(scale(east, Math.cos(turn) * far), scale(cross(up, east), Math.sin(turn) * far))));
  };

  const findMiddle = (): void => {
    let sum = NOWHERE;
    for (let index = 0; index < count; index++) sum = add(sum, read(places, index));
    middle = scale(sum, 1 / count);
  };

  const takeToTheAir = (): void => {
    const start = journey.at(metres);
    const around = scale(start, groundAtStart(start));
    for (let index = 0; index < count; index++) {
      const over = besides(around, Math.sqrt(rng()) * NIGHTWING_DRIFT.spreadsWide);
      write(places, index, scale(over, groundAtStart(over) + between(NIGHTWING_DRIFT.highUp)));
      write(speeds, index, scale(normalize(sub(journey.at(metres + 1), start)), NIGHTWING_JOURNEY.pace));
    }
    findMiddle();
  };

  const isFrightened = (): boolean => now < calmAt;

  const feelScares = (scares: readonly Vec3[]): void => {
    const close = scares.filter((scare) => distanceBetween(scare, middle) < NIGHTWING_FRIGHT.feelsWithin);
    for (let index = steps % NIGHTWING_FLIGHT.turnsEverySteps; index < count && close.length > 0; index += NIGHTWING_FLIGHT.turnsEverySteps) {
      const place = read(places, index);
      const scare = close.find((each) => distanceBetween(each, place) < NIGHTWING_FRIGHT.scaredWithin);
      if (!scare) continue;
      if (!isFrightened()) for (let each = 0; each < count; each++) startledAt[each] = now + distanceBetween(scare, read(places, each)) / NIGHTWING_FRIGHT.spreadsAt + rng() * NIGHTWING_FRIGHT.dawdles;
      calmAt = now + between(NIGHTWING_FRIGHT.fliesFor);
      return;
    }
  };

  const hurryOn = (seconds: number): void => {
    const rises = 1 - Math.exp(-NIGHTWING_FRIGHT.rises * seconds);
    const calms = 1 - Math.exp(-NIGHTWING_FRIGHT.calms * seconds);
    for (let index = 0; index < count; index++) {
      const isStartled = isFrightened() && startledAt[index]! <= now;
      hurry[index]! += ((isStartled ? 1 : 0) - hurry[index]!) * (isStartled ? rises : calms);
    }
  };

  const whimRound = (around: Vec3, { farOut, highUp, shiftsAfter }: Whims, groundRadius: NightwingAir['groundRadius']): void => {
    const over = besides(around, between(farOut));
    whim = { at: scale(over, groundRadius(over) + between(highUp)), until: now + between(shiftsAfter) };
  };

  const shiftWhim = (groundRadius: NightwingAir['groundRadius']): void => {
    if (now < whim.until && !(isFrightened() && whim.until - now > NIGHTWING_WHIM.shiftsAfter[1])) return;
    if (isFrightened()) return whimRound(middle, NIGHTWING_WHIM, groundRadius);
    const ahead = journey.at(travelled + NIGHTWING_JOURNEY.leads);
    whimRound(scale(ahead, groundRadius(ahead)), NIGHTWING_JOURNEY, groundRadius);
  };

  const travel = (groundRadius: NightwingAir['groundRadius'], seconds: number): void => {
    const mark = journey.at(travelled);
    if (distanceBetween(scale(mark, groundRadius(mark)), middle) < NIGHTWING_JOURNEY.waitsBeyond) travelled = (travelled + NIGHTWING_JOURNEY.pace * seconds) % journey.metres;
  };

  const flockPush = (index: number, speed: Vec3): Vec3 => {
    const mates = flockmatesOf(index, index * LOOK_STRIDE + steps, places, speeds);
    const together = add(scale(steering(mates.heading, speed), NIGHTWING_FLOCK.aligns), scale(steering(mates.middle, speed), NIGHTWING_FLOCK.gathers));
    return add(together, scale(steering(mates.apart, speed), NIGHTWING_FLOCK.parts));
  };

  const wayRound = (place: Vec3, speed: Vec3, { groundRadius, holds }: NightwingAir, solids: Blocks, close: readonly number[]): Vec3 => {
    const { looksAhead, looks, elbowRoom, avoids } = NIGHTWING_SIGHT;
    const touching = solids.nearest(place, close);
    if (touching && touching.gap < elbowRoom) return scale(steering(solids.wayOut(place, touching.block), speed), avoids);
    const isLow = length(place) < groundRadius(normalize(place)) + looksAhead * 2;
    const isOpen = (way: Vec3): boolean => {
      for (let look = 1; look <= looks; look++) {
        const point = add(place, scale(way, (looksAhead * look) / looks));
        if (close.some((block) => block < solids.each.length && solids.gap(block, point[0], point[1], point[2]) < elbowRoom)) return false;
        if (holds(point) || (isLow && length(point) < groundRadius(normalize(point)) + elbowRoom)) return false;
      }
      return true;
    };
    const way = clearWay(normalize(speed), isOpen);
    return way ? scale(steering(way, speed), avoids) : NOWHERE;
  };

  const wander = (index: number, up: Vec3): Vec3 => {
    const [first, second, third] = own[index]!;
    const turn = (now * TAU) / NIGHTWING_DRIFT.wanderSeconds;
    const east = anyPerpendicular(up);
    const aside = add(scale(east, Math.sin(turn * (0.7 + 0.6 * first) + second * TAU)), scale(cross(up, east), Math.sin(turn * (0.5 + 0.9 * second) + first * TAU)));
    return scale(add(aside, scale(up, 0.6 * Math.sin(turn * 1.7 + third * TAU))), NIGHTWING_DRIFT.wanders);
  };

  const spotOf = (index: number): Vec3 => {
    const [turns, out, tall] = own[index]!;
    const up = normalize(whim.at);
    const east = anyPerpendicular(up);
    const far = Math.sqrt(out) * NIGHTWING_DRIFT.spreadsWide;
    const beside = add(scale(east, Math.cos(turns * TAU) * far), scale(cross(up, east), Math.sin(turns * TAU) * far));
    return add(whim.at, add(beside, scale(up, (tall - 0.5) * NIGHTWING_DRIFT.spreadsTall)));
  };

  const driftPush = (index: number, place: Vec3, speed: Vec3, { currentAt }: NightwingAir): Vec3 => {
    const toSpot = sub(spotOf(index), place);
    const far = length(toSpot);
    const drawn = scale(toSpot, (Math.min(1, far / NIGHTWING_DRIFT.leash) * NIGHTWING_DRIFT.draws) / Math.max(far, 1));
    const wish = add(add(scale(currentAt(place), NIGHTWING_DRIFT.carried), wander(index, normalize(place))), drawn);
    return scale(sub(wish, speed), NIGHTWING_DRIFT.eases);
  };

  const dartPush = (index: number, place: Vec3, speed: Vec3): Vec3 =>
    add(flockPush(index, speed), scale(steering(sub(whim.at, mix(middle, place, NIGHTWING_WHIM.eachToItself)), speed), NIGHTWING_FLOCK.followsWhim));

  const shunning = (place: Vec3, speed: Vec3, scares: readonly Vec3[]): Vec3 => {
    const scare = scares.find((each) => distanceBetween(each, place) < NIGHTWING_FRIGHT.shunsWithin);
    return scare ? scale(steering(sub(place, scare), speed), NIGHTWING_FRIGHT.shuns) : NOWHERE;
  };

  const paced = (speed: Vec3, hurried: number): Vec3 => {
    const most = blended(NIGHTWING_DRIFT.fastest, NIGHTWING_FLIGHT.fastest, hurried);
    const least = NIGHTWING_FLIGHT.slowest * hurried;
    const size = length(speed);
    return size > most ? scale(speed, most / size) : size < least && size > 0 ? scale(speed, least / size) : speed;
  };

  const liftedOff = (place: Vec3, speed: Vec3, groundRadius: NightwingAir['groundRadius']): Vec3 => {
    const up = normalize(place);
    const sinks = -dot(speed, up);
    const isLow = length(place) < groundRadius(up) + NIGHTWING_SIGHT.elbowRoom;
    return isLow && sinks > -NIGHTWING_FLIGHT.climbs ? add(speed, scale(up, sinks + NIGHTWING_FLIGHT.climbs)) : speed;
  };

  const keptOff = (place: Vec3, solids: Blocks, close: readonly number[]): Vec3 => {
    let kept = place;
    for (let tried = 0; tried < NIGHTWING_SKIN.tries; tried++) {
      const skin = solids.nearest(kept, close);
      if (!skin || skin.gap >= NIGHTWING_SKIN.room) return kept;
      kept = add(kept, scale(solids.wayOut(kept, skin.block), NIGHTWING_SKIN.room - skin.gap));
    }
    return kept;
  };

  const fly = (index: number, air: NightwingAir, solids: Blocks, seconds: number): void => {
    const place = read(places, index);
    const hurried = hurry[index]!;
    const isTurning = (index + steps) % NIGHTWING_FLIGHT.turnsEverySteps === 0;
    const speed = isTurning ? liftedOff(place, read(speeds, index), air.groundRadius) : read(speeds, index);
    if (isTurning) {
      near[index] = solids.within(place, NIGHTWING_SIGHT.looksAhead + NIGHTWING_SIGHT.elbowRoom);
      const darts = hurried > NIGHTWING_FRIGHT.felt ? dartPush(index, place, speed) : NOWHERE;
      const free = mix(driftPush(index, place, speed, air), darts, hurried);
      write(pushes, index, add(free, scale(wayRound(place, speed, air, solids, near[index]!), blended(NIGHTWING_DRIFT.swerves, 1, hurried))));
    }
    const push = add(read(pushes, index), shunning(place, speed, air.scares));
    const faster = paced(add(speed, scale(push, seconds)), hurried);
    write(speeds, index, faster);
    write(places, index, keptOff(add(place, scale(faster, seconds)), solids, near[index]!));
  };

  takeToTheAir();
  return {
    count,
    isFrightened,
    travelled: () => travelled,
    middle: () => middle,
    placeOf: (index) => read(places, index),
    aheadOf: (index) => normalize(read(speeds, index)),
    step: (air, seconds) => {
      now += seconds;
      steps += 1;
      feelScares(air.scares);
      hurryOn(seconds);
      shiftWhim(air.groundRadius);
      travel(air.groundRadius, seconds);
      const solids = blocksOf(air.solids);
      for (let index = 0; index < count; index++) fly(index, air, solids, seconds);
      findMiddle();
    },
  };
}
