/** @central One flock of night butterflies. It sleeps on its perches and costs nothing until something comes near; then a fright runs through it and it rises as one, darting after a whim that keeps shifting. A large creature close by draws it in, and it circles that body until the creature is gone. When all is calm it glides home and settles. Flying follows the three rules of boids, and rays at ever wider angles keep it off the ground and out of solid things. */
import { add, anyPerpendicular, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createRng } from '../../rng/rng.ts';
import { clearWay } from './clear-way.ts';
import { flockmatesOf } from './flockmates.ts';
import { type Host, orbitWish, type Seat, seatedAt, seatsAround } from './orbit.ts';
import { BUTTERFLY_FLIGHT, BUTTERFLY_FLOCK, BUTTERFLY_FRIGHT, BUTTERFLY_LANDING, BUTTERFLY_ORBIT, BUTTERFLY_SIGHT, BUTTERFLY_WHIM } from './plan.ts';
import { roomsOf, type Room, type Rooms } from './rooms.ts';

export type FlockMood = 'resting' | 'roaming' | 'circling' | 'homing';

export interface RestingPlace {
  readonly at: Vec3;
  readonly ahead: Vec3;
}

export interface ButterflyAir {
  readonly groundRadius: (up: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly rooms: readonly Room[];
  readonly scares: readonly Vec3[];
  readonly hosts: readonly Host[];
}

export interface ButterflyFlock {
  readonly count: number;
  readonly mood: () => FlockMood;
  readonly middle: () => Vec3;
  readonly isStill: () => boolean;
  readonly placeOf: (index: number) => Vec3;
  readonly aheadOf: (index: number) => Vec3;
  readonly calmOf: (index: number) => number;
  readonly step: (air: ButterflyAir, seconds: number) => void;
  readonly surround: (host: Host) => void;
}

const NOWHERE: Vec3 = [0, 0, 0];
const NEVER = Infinity;
const LOOK_STRIDE = 197;

function clamped(push: Vec3, most: number): Vec3 {
  const size = length(push);
  return size > most ? scale(push, most / size) : push;
}

function steering(toward: Vec3, speed: Vec3): Vec3 {
  if (dot(toward, toward) === 0) return NOWHERE;
  return clamped(sub(scale(normalize(toward), BUTTERFLY_FLIGHT.fastest), speed), BUTTERFLY_FLIGHT.hardestSteer);
}

function nearestLimbEnd(at: Vec3, { limbs }: Host): Vec3 {
  return limbs.flatMap(({ from, to }) => [from, to]).reduce((nearest, end) => (distanceBetween(at, end) < distanceBetween(at, nearest) ? end : nearest));
}

export const gapToHost = (at: Vec3, host: Host): number => distanceBetween(at, nearestLimbEnd(at, host));

export function createButterflyFlock(perches: readonly RestingPlace[], seed: number): ButterflyFlock {
  const count = perches.length;
  const rng = createRng(seed);
  const between = ([least, most]: readonly [number, number]): number => least + (most - least) * rng();
  const garden = scale(perches.reduce((sum, { at }) => add(sum, at), NOWHERE), 1 / count);
  const places = new Float64Array(count * 3);
  const speeds = new Float64Array(count * 3);
  const pushes = new Float64Array(count * 3);
  const isFlying = new Uint8Array(count);
  const calm = new Float64Array(count).fill(1);
  const leavesAt = new Float64Array(count).fill(NEVER);
  const read = (from: Float64Array, index: number): Vec3 => [from[index * 3]!, from[index * 3 + 1]!, from[index * 3 + 2]!];
  const write = (into: Float64Array, index: number, value: Vec3): void => into.set(value, index * 3);
  perches.forEach(({ at, ahead }, index) => {
    write(places, index, at);
    write(speeds, index, ahead);
  });

  let mood: FlockMood = 'resting';
  let isStill = true;
  let now = 0;
  let steps = 0;
  let calmAt = 0;
  let middle = garden;
  let whim: { readonly at: Vec3; readonly until: number } = { at: garden, until: 0 };
  let seats: readonly Seat[] = [];

  const nearestScare = (at: Vec3, scares: readonly Vec3[]): Vec3 | undefined =>
    scares.reduce<Vec3 | undefined>((nearest, scare) => (nearest && distanceBetween(nearest, at) <= distanceBetween(scare, at) ? nearest : scare), undefined);

  const frighten = (scare: Vec3): void => {
    for (let index = 0; index < count; index++) {
      if (isFlying[index] || leavesAt[index] !== NEVER) continue;
      leavesAt[index] = now + distanceBetween(scare, read(places, index)) / BUTTERFLY_FRIGHT.spreadsAt + rng() * BUTTERFLY_FRIGHT.dawdles;
    }
    calmAt = now + between(BUTTERFLY_FRIGHT.fliesFor);
    if (mood !== 'circling') mood = 'roaming';
  };

  const feelScares = ({ scares, hosts }: ButterflyAir): void => {
    if (mood === 'roaming' || mood === 'circling') return;
    const close = scares.filter((scare) => distanceBetween(scare, garden) < BUTTERFLY_FRIGHT.gardenReach + BUTTERFLY_FRIGHT.scaredWithin);
    const scare = close.find((each) => perches.some(({ at }, index) => !isFlying[index] && distanceBetween(at, each) < BUTTERFLY_FRIGHT.scaredWithin));
    const giant = hosts.find((host) => gapToHost(garden, host) < host.startles);
    if (scare) frighten(scare);
    else if (giant) frighten(nearestLimbEnd(garden, giant));
  };

  const decide = ({ hosts, scares }: ButterflyAir): Host | undefined => {
    if (mood === 'resting') return undefined;
    const patience = mood === 'circling' ? BUTTERFLY_ORBIT.lostBeyond : 1;
    const host = hosts.find((each) => gapToHost(middle, each) < each.draws * patience);
    if (host && mood === 'roaming') {
      seats = seatsAround(host, count, rng);
      mood = 'circling';
    }
    if (!host && mood === 'circling') mood = 'homing';
    if (mood === 'roaming' && now > calmAt) {
      const isWatched = scares.some((scare) => distanceBetween(scare, garden) < BUTTERFLY_FRIGHT.gardenReach);
      if (isWatched) calmAt = now + BUTTERFLY_FRIGHT.asksAgainAfter;
      else mood = 'homing';
    }
    return mood === 'circling' ? host : undefined;
  };

  const shiftWhim = ({ groundRadius, scares }: ButterflyAir): void => {
    if (mood !== 'roaming' || now < whim.until) return;
    const visitor = nearestScare(garden, scares);
    const around = visitor && distanceBetween(visitor, garden) < BUTTERFLY_WHIM.followsWithin ? visitor : garden;
    const up = normalize(around);
    const east = anyPerpendicular(up);
    const turn = rng() * 2 * Math.PI;
    const aside = add(scale(east, Math.cos(turn)), scale(cross(up, east), Math.sin(turn)));
    const over = normalize(add(around, scale(aside, between(BUTTERFLY_WHIM.farOut))));
    whim = { at: scale(over, groundRadius(over) + between(BUTTERFLY_WHIM.highUp)), until: now + between(BUTTERFLY_WHIM.shiftsAfter) };
  };

  const flockPush = (index: number, speed: Vec3): Vec3 => {
    const mates = flockmatesOf(index, index * LOOK_STRIDE + steps, places, speeds, isFlying);
    const together = add(scale(steering(mates.heading, speed), BUTTERFLY_FLOCK.aligns), scale(steering(mates.middle, speed), BUTTERFLY_FLOCK.gathers));
    return add(together, scale(steering(mates.apart, speed), BUTTERFLY_FLOCK.parts));
  };

  const wayRound = (place: Vec3, speed: Vec3, { groundRadius, holds }: ButterflyAir, rooms: Rooms): Vec3 => {
    const { looksAhead, looks, elbowRoom, avoids } = BUTTERFLY_SIGHT;
    const near = rooms.within(place, looksAhead + elbowRoom);
    const inside = near.find((room) => rooms.gap(room, place[0], place[1], place[2]) < elbowRoom);
    if (inside !== undefined) return scale(steering(rooms.wayOut(place, inside), speed), avoids);
    const isOpen = (way: Vec3): boolean => {
      for (let look = 1; look <= looks; look++) {
        const point = add(place, scale(way, (looksAhead * look) / looks));
        if (near.some((room) => rooms.gap(room, point[0], point[1], point[2]) < elbowRoom)) return false;
        if (length(point) < groundRadius(normalize(point)) + elbowRoom || holds(point)) return false;
      }
      return true;
    };
    const way = clearWay(normalize(speed), isOpen);
    return way ? scale(steering(way, speed), avoids) : NOWHERE;
  };

  const goalPush = (index: number, place: Vec3, speed: Vec3, host: Host | undefined): Vec3 => {
    if (host) return scale(sub(orbitWish(place, seats[index]!, host, now), speed), BUTTERFLY_ORBIT.holds);
    if (mood === 'homing') {
      const offset = sub(perches[index]!.at, place);
      const wish = scale(normalize(offset), Math.max(BUTTERFLY_LANDING.slowest, BUTTERFLY_FLIGHT.cruise * Math.min(1, length(offset) / BUTTERFLY_LANDING.slowsWithin)));
      return scale(sub(wish, speed), BUTTERFLY_LANDING.eases);
    }
    return scale(steering(sub(whim.at, mix(middle, place, BUTTERFLY_WHIM.eachToItself)), speed), BUTTERFLY_FLOCK.followsWhim);
  };

  const shunning = (place: Vec3, speed: Vec3, scares: readonly Vec3[]): Vec3 => {
    const scare = scares.find((each) => distanceBetween(each, place) < BUTTERFLY_FRIGHT.shunsWithin);
    return scare ? scale(steering(sub(place, scare), speed), BUTTERFLY_FRIGHT.shuns) : NOWHERE;
  };

  const paced = (speed: Vec3, host: Host | undefined): Vec3 => {
    const most = host ? BUTTERFLY_ORBIT.rushes + length(host.drift) : BUTTERFLY_FLIGHT.fastest;
    const least = mood === 'roaming' ? BUTTERFLY_FLIGHT.slowest : 0;
    const size = length(speed);
    return size > most ? scale(speed, most / size) : size < least && size > 0 ? scale(speed, least / size) : speed;
  };

  const liftedOff = (place: Vec3, speed: Vec3, groundRadius: ButterflyAir['groundRadius']): Vec3 => {
    const up = normalize(place);
    const sinks = -dot(speed, up);
    const isLow = length(place) < groundRadius(up) + BUTTERFLY_SIGHT.elbowRoom;
    return isLow && sinks > -BUTTERFLY_FLIGHT.climbs ? add(speed, scale(up, sinks + BUTTERFLY_FLIGHT.climbs)) : speed;
  };

  const leave = (index: number, scares: readonly Vec3[]): void => {
    const place = read(places, index);
    const up = normalize(place);
    const scare = nearestScare(place, scares);
    const away = scare ? normalize(sub(place, scare)) : read(speeds, index);
    isFlying[index] = 1;
    leavesAt[index] = NEVER;
    write(pushes, index, NOWHERE);
    write(speeds, index, add(scale(up, BUTTERFLY_FRIGHT.leapsUp * (0.7 + 0.6 * rng())), scale(away, BUTTERFLY_FRIGHT.leapsAway)));
  };

  const land = (index: number): void => {
    isFlying[index] = 0;
    write(places, index, perches[index]!.at);
    write(speeds, index, perches[index]!.ahead);
  };

  const fly = (index: number, air: ButterflyAir, rooms: Rooms, host: Host | undefined, seconds: number): void => {
    const place = read(places, index);
    const isTurning = (index + steps) % BUTTERFLY_FLIGHT.turnsEverySteps === 0;
    const isLanding = mood === 'homing' && distanceBetween(place, perches[index]!.at) < BUTTERFLY_LANDING.slowsWithin;
    const speed = isTurning && !isLanding ? liftedOff(place, read(speeds, index), air.groundRadius) : read(speeds, index);
    if (isTurning) write(pushes, index, isLanding ? NOWHERE : add(host ? NOWHERE : flockPush(index, speed), wayRound(place, speed, air, rooms)));
    const push = add(add(read(pushes, index), goalPush(index, place, speed, host)), shunning(place, speed, air.scares));
    const faster = paced(add(speed, scale(push, seconds)), host);
    const next = add(place, scale(faster, seconds));
    write(speeds, index, faster);
    write(places, index, next);
    if (isLanding && distanceBetween(next, perches[index]!.at) < BUTTERFLY_LANDING.lands) land(index);
  };

  const settle = (seconds: number): void => {
    const share = 1 - Math.exp(-BUTTERFLY_FLIGHT.easesDown * seconds);
    for (let index = 0; index < count; index++) calm[index]! += ((isFlying[index] ? 0 : 1) - calm[index]!) * (isFlying[index] ? Math.min(1, share * 6) : share);
  };

  const findMiddle = (): void => {
    let sum = NOWHERE;
    let flying = 0;
    for (let index = 0; index < count; index++) {
      if (!isFlying[index]) continue;
      flying += 1;
      sum = add(sum, read(places, index));
    }
    middle = flying > 0 ? scale(sum, 1 / flying) : garden;
    if (flying === 0 && mood === 'homing') mood = 'resting';
  };

  return {
    count,
    mood: () => mood,
    middle: () => middle,
    isStill: () => isStill,
    placeOf: (index) => read(places, index),
    aheadOf: (index) => normalize(read(speeds, index)),
    calmOf: (index) => calm[index]!,
    surround: (host) => {
      seats = seatsAround(host, count, rng);
      mood = 'circling';
      for (let index = 0; index < count; index++) {
        const place = seatedAt(seats[index]!, host, rng() * 2 * Math.PI);
        isFlying[index] = 1;
        leavesAt[index] = NEVER;
        calm[index] = 0;
        write(places, index, place);
        write(speeds, index, orbitWish(place, seats[index]!, host, now));
      }
      findMiddle();
      isStill = false;
    },
    step: (air, seconds) => {
      now += seconds;
      steps += 1;
      feelScares(air);
      const host = decide(air);
      isStill = mood === 'resting' && calm.every((share) => share > 0.999);
      if (isStill) return;
      shiftWhim(air);
      const rooms = roomsOf(host ? [...air.rooms, ...host.limbs] : air.rooms);
      for (let index = 0; index < count; index++) {
        if (leavesAt[index]! <= now) leave(index, air.scares);
        if (isFlying[index]) fly(index, air, rooms, host, seconds);
      }
      settle(seconds);
      findMiddle();
    },
  };
}
