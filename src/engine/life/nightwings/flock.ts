/** @central One flock of night butterflies in the open air. It is a flock of boids at all times: each keeps its distance, turns the way its neighbours turn and stays with them, so the flock moves as one body through all three dimensions. A turn begins at one butterfly and runs through the rest, which is what folds the flock. The whims that steer it wander up and down as well as along a journey over the land. When someone comes near, a fright runs through it and for some seconds it darts, then it calms down. It never seeks or follows a creature: a giant in its way is a solid thing like a tree, which it parts around and leaves behind. Rays at ever wider angles keep it off the ground and out of solid things, a few rays at each turn, and whoever has found no way yet climbs. */
import type { Restore } from '../../math/restore.ts';
import { type Block, type Blocks, blocksOf } from '../../math/blocks.ts';
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createRng } from '../../rng/rng.ts';
import { clearWay } from './clear-way.ts';
import { flockmatesOf } from './flockmates.ts';
import type { Journey } from './journey.ts';
import { NIGHTWING_CRUISE, NIGHTWING_FLIGHT, NIGHTWING_FLOCK, NIGHTWING_FRIGHT, NIGHTWING_JOURNEY, NIGHTWING_SIGHT, NIGHTWING_SKIN, NIGHTWING_WHIM } from './plan.ts';

export interface NightwingAir {
  readonly groundRadius: (up: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly solids: readonly Block[];
  readonly scares: readonly Vec3[];
}

export interface NightwingFlock {
  readonly keep: () => Restore;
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

interface Whim {
  readonly at: Vec3;
  readonly from: Vec3;
  readonly began: number;
  readonly until: number;
}

interface Pace {
  readonly slowest: number;
  readonly fastest: number;
  readonly hardestSteer: number;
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

function steering(toward: Vec3, speed: Vec3, { fastest, hardestSteer }: Pace): Vec3 {
  if (dot(toward, toward) === 0) return NOWHERE;
  return clamped(sub(scale(normalize(toward), fastest), speed), hardestSteer);
}

const paceOf = (hurried: number): Pace => ({
  slowest: blended(NIGHTWING_CRUISE.slowest, NIGHTWING_FLIGHT.slowest, hurried),
  fastest: blended(NIGHTWING_CRUISE.fastest, NIGHTWING_FLIGHT.fastest, hurried),
  hardestSteer: blended(NIGHTWING_CRUISE.hardestSteer, NIGHTWING_FLIGHT.hardestSteer, hurried),
});

export function createNightwingFlock({ count, seed, journey, metres, groundRadius: groundAtStart }: FlockStart): NightwingFlock {
  const rng = createRng(seed);
  const between = ([least, most]: readonly [number, number]): number => blended(least, most, rng());
  const places = new Float64Array(count * 3);
  const speeds = new Float64Array(count * 3);
  const pushes = new Float64Array(count * 3);
  const hurry = new Float64Array(count);
  const lookedUntil = new Float64Array(count);
  let startledAt = new Float64Array(count).fill(NEVER);
  const own = Array.from({ length: count }, () => [rng(), rng(), rng()] as const);
  const near: (readonly number[])[] = Array.from({ length: count }, () => []);
  const read = (from: Float64Array, index: number): Vec3 => [from[index * 3]!, from[index * 3 + 1]!, from[index * 3 + 2]!];
  const write = (into: Float64Array, index: number, value: Vec3): void => into.set(value, index * 3);

  let now = 0;
  let steps = 0;
  let calmAt = 0;
  let travelled = metres;
  let middle = NOWHERE;
  let whim: Whim = { at: NOWHERE, from: NOWHERE, began: 0, until: 0 };
  let lastWhim = NOWHERE;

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
      const over = besides(around, Math.sqrt(rng()) * NIGHTWING_CRUISE.startsWide);
      write(places, index, scale(over, groundAtStart(over) + between(NIGHTWING_CRUISE.startsHigh)));
      write(speeds, index, scale(normalize(sub(journey.at(metres + 1), start)), NIGHTWING_CRUISE.slowest));
    }
    findMiddle();
    whim = { ...whim, at: middle };
  };

  const isFrightened = (): boolean => now < calmAt;

  const feelScares = (scares: readonly Vec3[]): void => {
    const close = scares.filter((scare) => distanceBetween(scare, middle) < NIGHTWING_FRIGHT.feelsWithin);
    for (let index = steps % NIGHTWING_FLIGHT.turnsEverySteps; index < count && close.length > 0; index += NIGHTWING_FLIGHT.turnsEverySteps) {
      const place = read(places, index);
      const scare = close.find((each) => distanceBetween(each, place) < NIGHTWING_FRIGHT.scaredWithin);
      if (!scare) continue;
      if (!isFrightened()) startledAt = startledAt.map((_, each) => now + distanceBetween(scare, read(places, each)) / NIGHTWING_FRIGHT.spreadsAt + rng() * NIGHTWING_FRIGHT.dawdles);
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
    lastWhim = whim.at;
    whim = { at: scale(over, groundRadius(over) + between(highUp)), from: read(places, Math.floor(rng() * count)), began: now, until: now + between(shiftsAfter) };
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

  const flockPush = (index: number, speed: Vec3, pace: Pace): Vec3 => {
    const mates = flockmatesOf(index, index * LOOK_STRIDE + steps, places, speeds);
    const together = add(scale(steering(mates.heading, speed, pace), NIGHTWING_FLOCK.aligns), scale(steering(mates.middle, speed, pace), NIGHTWING_FLOCK.gathers));
    return add(together, scale(steering(mates.apart, speed, pace), NIGHTWING_FLOCK.parts));
  };

  const wayRound = (index: number, place: Vec3, speed: Vec3, pace: Pace, { groundRadius, holds }: NightwingAir, solids: Blocks, close: readonly number[]): Vec3 => {
    const { looksAhead, looks, elbowRoom, avoids, raysATurn } = NIGHTWING_SIGHT;
    const touching = solids.nearest(place, close);
    if (touching && touching.gap < elbowRoom) return scale(steering(solids.wayOut(place, touching.block), speed, pace), avoids);
    const isLow = length(place) < groundRadius(normalize(place)) + looksAhead * 2;
    const isOpen = (way: Vec3): boolean => {
      for (let look = 1; look <= looks; look++) {
        const point = add(place, scale(way, (looksAhead * look) / looks));
        if (close.some((block) => block < solids.each.length && solids.gap(block, point[0], point[1], point[2]) < elbowRoom)) return false;
        if (holds(point) || (isLow && length(point) < groundRadius(normalize(point)) + elbowRoom)) return false;
      }
      return true;
    };
    const ahead = normalize(speed);
    if (isOpen(ahead)) {
      lookedUntil[index] = 0;
      return NOWHERE;
    }
    const { way, until } = clearWay(ahead, isOpen, lookedUntil[index], raysATurn);
    lookedUntil[index] = until;
    return scale(steering(way ?? normalize(place), speed, pace), avoids);
  };

  const flutter = (index: number, up: Vec3): Vec3 => {
    const [first, second, third] = own[index]!;
    const turn = (now * TAU) / NIGHTWING_CRUISE.flutterSeconds;
    const east = anyPerpendicular(up);
    const aside = add(scale(east, Math.sin(turn * (0.7 + 0.6 * first) + second * TAU)), scale(cross(up, east), Math.sin(turn * (0.5 + 0.9 * second) + first * TAU)));
    return scale(add(aside, scale(up, Math.sin(turn * (0.8 + 0.5 * third) + third * TAU))), NIGHTWING_CRUISE.flutters);
  };

  const whimPush = (place: Vec3, speed: Vec3, pace: Pace): Vec3 => {
    const hasTurned = now - whim.began > distanceBetween(place, whim.from) / NIGHTWING_WHIM.runsAt;
    const toward = sub(hasTurned ? whim.at : lastWhim, mix(middle, place, NIGHTWING_WHIM.eachToItself));
    return scale(steering(toward, speed, pace), NIGHTWING_FLOCK.followsWhim);
  };

  const shunning = (place: Vec3, speed: Vec3, pace: Pace, scares: readonly Vec3[]): Vec3 => {
    const scare = scares.find((each) => distanceBetween(each, place) < NIGHTWING_FRIGHT.shunsWithin);
    return scare ? scale(steering(sub(place, scare), speed, pace), NIGHTWING_FRIGHT.shuns) : NOWHERE;
  };

  const paced = (speed: Vec3, { slowest, fastest }: Pace): Vec3 => {
    const size = length(speed);
    return size > fastest ? scale(speed, fastest / size) : size < slowest && size > 0 ? scale(speed, slowest / size) : speed;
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
    const pace = paceOf(hurry[index]!);
    const isTurning = (index + steps) % NIGHTWING_FLIGHT.turnsEverySteps === 0;
    const speed = isTurning ? liftedOff(place, read(speeds, index), air.groundRadius) : read(speeds, index);
    if (isTurning) {
      near[index] = solids.within(place, NIGHTWING_SIGHT.looksAhead + NIGHTWING_SIGHT.elbowRoom);
      const free = add(add(flockPush(index, speed, pace), whimPush(place, speed, pace)), flutter(index, normalize(place)));
      write(pushes, index, add(free, wayRound(index, place, speed, pace, air, solids, near[index]!)));
    }
    const push = add(read(pushes, index), shunning(place, speed, pace, air.scares));
    const faster = paced(add(speed, scale(push, seconds)), pace);
    write(speeds, index, faster);
    write(places, index, keptOff(add(place, scale(faster, seconds)), solids, near[index]!));
  };

  takeToTheAir();
  return {
    count,
    isFrightened,
    keep: () => {
      const kept = { now, steps, calmAt, travelled, middle, whim, lastWhim, startledAt };
      const flying = [places, speeds, pushes, hurry, lookedUntil];
      const flyingKept = flying.map((each) => Float32Array.from(each));
      return () => {
        ({ now, steps, calmAt, travelled, middle, whim, lastWhim, startledAt } = kept);
        flying.forEach((each, index) => each.set(flyingKept[index]!));
        near.fill([]);
      };
    },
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
