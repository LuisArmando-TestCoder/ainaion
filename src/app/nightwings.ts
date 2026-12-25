/** @central The night's butterflies in the player's world. Every flock flies a round of its own over the open land, and where it is follows from the clock (whole rounds a day, so every midnight finds it at the same spot), so a flock that nobody watches costs nothing and is still found further along its way. It wakes the flocks near the player, or near the place a portal looks into, once the sun is down there, tells each what is solid or frightening close by, and hands their shapes to the picture. */
import { NIGHTWING_FLOATS, type NightwingsShown, MOST_NIGHTWING_FLOCKS } from '../engine/gpu/index.ts';
import { createJourney, createNightwingFlock, type Journey, NIGHTWING_JOURNEY, type NightwingFlock } from '../engine/life/index.ts';
import { add, type Block, blockOfRod, distanceBetween, dot, normalize, type Restore, scale, type Vec3 } from '../engine/math/index.ts';
import { DAY_SECONDS, type Forest, hasDarkNights, KINDS, metresFromNearest, nightwingLight, nightwingRounds, NIGHTWINGS } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';
import { nextCrossingOf, type NightwingCrossing, type Track } from './nightwing-crossing.ts';

export const NIGHTWING_NIGHTS = { wakesWithin: 235, keptWithin: 260, treesWithin: 45, treeTrunk: 0.62, clockJump: 2, farthestMove: 2 } as const;

export interface NightLand {
  readonly seed: number;
  readonly groundRadius: (up: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly trees: Forest['plots'];
}

export interface NightMoment {
  readonly walker: Vec3;
  readonly doors: readonly Vec3[];
  readonly sun: Vec3;
  readonly now: number;
  readonly scares: readonly Vec3[];
  readonly obstacles: (at: Vec3) => readonly Block[];
}

export interface Nightwings {
  readonly step: (moment: NightMoment, seconds: number) => void;
  readonly crossing: (tracks: readonly Track[], travelled: number) => NightwingCrossing | undefined;
  readonly nearestAt: (from: Vec3, momentOver: (at: Vec3) => number) => readonly Vec3[];
  readonly shown: (blend: number) => readonly NightwingsShown[];
  readonly flocks: () => readonly NightwingFlock[];
  readonly keep: () => Restore;
}

interface Way {
  readonly id: number;
  readonly journey: Journey;
  readonly phase: number;
}

interface Awake {
  readonly way: Way;
  readonly flock: NightwingFlock;
  readonly slot: number;
  readonly fresh: Float32Array;
  readonly glide: ReturnType<typeof createInBetween>;
  readonly own: readonly number[];
  revision: number;
  reach: number;
}

const unitOf = (index: number, stride: number): number => (index * stride) % 1;
const FLIES_AT = (NIGHTWING_JOURNEY.highUp[0] + NIGHTWING_JOURNEY.highUp[1]) / 2;
const GUESSES = 6;
const GOLDEN = 0.6180339887;
const PLASTIC = 0.7548776662;

const lapsADay = ({ metres }: Journey): number => Math.max(1, Math.round((NIGHTWING_JOURNEY.pace * DAY_SECONDS) / metres));

export function createNightwings({ seed, groundRadius, holds, trees }: NightLand): Nightwings {
  const ways: readonly Way[] = nightwingRounds(seed).map(({ id, stops, phase }) => ({ id, phase, journey: createJourney(stops) }));
  let awake: readonly Awake[] = [];
  let revisions = 0;
  let steppedAt = 0;
  let joining: NightwingCrossing | undefined;

  const metresAt = ({ journey, phase }: Way, now: number): number => ((phase + (now / DAY_SECONDS) * lapsADay(journey)) % 1) * journey.metres;
  const placeAt = (way: Way, now: number): Vec3 => {
    const up = way.journey.at(metresAt(way, now));
    return scale(up, groundRadius(up) + FLIES_AT);
  };

  const foundAt = (way: Way, momentOver: (at: Vec3) => number): Vec3 => {
    let at = placeAt(way, 0);
    for (let guess = 0; guess < GUESSES; guess++) at = placeAt(way, momentOver(at));
    return at;
  };

  const wake = (way: Way, metres: number, taken: readonly Awake[]): Awake => {
    const flock = createNightwingFlock({ count: NIGHTWINGS.each, seed: way.id, journey: way.journey, metres, groundRadius });
    const slot = Array.from({ length: MOST_NIGHTWING_FLOCKS }, (_, index) => index).find((index) => taken.every((each) => each.slot !== index))!;
    const size = flock.count * NIGHTWING_FLOATS;
    return { way, flock, slot, fresh: new Float32Array(size), glide: createInBetween(size, { stride: NIGHTWING_FLOATS, farthestMove: NIGHTWING_NIGHTS.farthestMove }), own: Array.from({ length: flock.count }, (_, index) => unitOf(index, GOLDEN)), revision: 0, reach: 0 };
  };

  const chosen = ({ walker, doors, sun, now }: NightMoment): readonly Awake[] => {
    const away = (at: Vec3): number => metresFromNearest([walker, ...doors], at);
    const isNight = (at: Vec3): boolean => nightwingLight(dot(sun, normalize(at))) > 0;
    const kept = awake.filter(({ flock }) => away(flock.middle()) < NIGHTWING_NIGHTS.keptWithin && isNight(flock.middle()));
    const waking = ways
      .filter((way) => kept.every((each) => each.way !== way))
      .map((way) => ({ way, at: placeAt(way, now) }))
      .filter(({ at }) => away(at) < NIGHTWING_NIGHTS.wakesWithin && isNight(at))
      .sort((a, b) => away(a.at) - away(b.at))
      .slice(0, MOST_NIGHTWING_FLOCKS - kept.length);
    return waking.reduce<readonly Awake[]>((all, { way }) => [...all, wake(way, metresAt(way, now), all)], kept);
  };

  const treeTrunks = (middle: Vec3): readonly Block[] =>
    trees()
      .filter(({ centre, reach }) => distanceBetween(centre, middle) < reach + NIGHTWING_NIGHTS.treesWithin)
      .flatMap((plot) => plot.trees)
      .filter(({ foot }) => distanceBetween(foot, middle) < NIGHTWING_NIGHTS.treesWithin)
      .map(({ kind, foot, up, size }) => {
        const { tall, collar } = KINDS[kind];
        return blockOfRod({ from: foot, to: add(foot, scale(up, tall * size * NIGHTWING_NIGHTS.treeTrunk)), fromRadius: collar * size, toRadius: collar * size });
      });

  const pack = ({ flock, fresh, own }: Awake): Float32Array => {
    for (let index = 0; index < flock.count; index++) {
      const at = index * NIGHTWING_FLOATS;
      fresh.set(flock.placeOf(index), at);
      fresh[at + 3] = own[index]!;
      fresh.set(flock.aheadOf(index), at + 4);
      fresh[at + 7] = unitOf(index, PLASTIC);
    }
    return fresh;
  };

  const reachOf = ({ flock }: Awake): number => {
    const middle = flock.middle();
    let reach = 0;
    for (let index = 0; index < flock.count; index++) reach = Math.max(reach, distanceBetween(middle, flock.placeOf(index)));
    return reach + 1;
  };

  const posesOf = (each: Awake, blend: number): Float32Array => {
    each.reach = reachOf(each);
    each.revision = ++revisions;
    return each.glide.mix(pack(each), each.flock.count, steppedAt, blend);
  };

  const joinOnItsWay = ({ journey, from }: NightwingCrossing): void => {
    const way = ways[journey]!;
    const others = awake.filter((each) => each.way !== way).slice(0, MOST_NIGHTWING_FLOCKS - 1);
    awake = [wake(way, from, others), ...others];
  };

  return {
    step: (moment, seconds) => {
      if (Math.abs(moment.now - steppedAt) > NIGHTWING_NIGHTS.clockJump) awake = [];
      steppedAt = moment.now;
      if (joining) joinOnItsWay(joining);
      joining = undefined;
      awake = chosen(moment);
      awake.forEach(({ flock }) => flock.step({ groundRadius, holds, solids: [...moment.obstacles(flock.middle()), ...treeTrunks(flock.middle())], scares: moment.scares }, seconds));
    },
    crossing: (tracks, travelled) => {
      joining = nextCrossingOf(ways.map(({ journey }) => journey), tracks, travelled, hasDarkNights);
      return joining;
    },
    nearestAt: (from, momentOver) => ways.map((way) => foundAt(way, momentOver)).filter((at) => hasDarkNights(normalize(at))).sort((a, b) => distanceBetween(a, from) - distanceBetween(b, from)),
    shown: (blend) => awake.map((each) => {
      const poses = posesOf(each, blend);
      return { slot: each.slot, count: each.flock.count, middle: each.flock.middle(), reach: each.reach, revision: each.revision, poses };
    }),
    flocks: () => awake.map(({ flock }) => flock),
    keep: () => {
      const kept = { awake, steppedAt };
      const restores = awake.map(({ flock }) => flock.keep());
      return () => {
        ({ awake, steppedAt } = kept);
        restores.forEach((restore) => restore());
      };
    },
  };
}
