/** @central The night's butterflies in the player's world. It wakes the flocks of the gardens near the player, or near the garden a portal looks into, once the sun is down there, tells each what is close enough to scare it or to be circled, and hands their shapes to the picture. By day, and far away, no flock exists and nothing is spent on them. */
import { NIGHTWING_FLOATS, type NightwingsShown, MOST_NIGHTWING_FLOCKS } from '../engine/gpu/index.ts';
import { type NightwingFlock, createNightwingFlock, gapToHost, type Host } from '../engine/life/index.ts';
import { add, type Block, blockOfRod, distanceBetween, dot, normalize, scale, type Vec3 } from '../engine/math/index.ts';
import { type NightwingGarden, nightwingGardens, nightwingLight, nightwingPerches, type Forest, type GardenGate, gateOf, hasDarkNights, KINDS, NIGHTWINGS, type Perch } from '../engine/world/index.ts';
import { createInBetween } from './in-between.ts';

export const NIGHTWING_NIGHTS = { wakesWithin: 300, keptWithin: 400, treesWithin: 45, treeTrunk: 0.62, farthestMove: 2 } as const;

export interface NightLand {
  readonly seed: number;
  readonly groundRadius: (up: Vec3) => number;
  readonly holds: (point: Vec3) => boolean;
  readonly trees: Forest['plots'];
}

export interface NightMoment {
  readonly walker: Vec3;
  readonly beyond: Vec3 | undefined;
  readonly sun: Vec3;
  readonly now: number;
  readonly scares: readonly Vec3[];
  readonly hosts: () => readonly Host[];
}

export interface Nightwings {
  readonly step: (moment: NightMoment, seconds: number) => void;
  readonly gatherRoundCreature: () => void;
  readonly wayIn: (from: Vec3) => GardenGate | undefined;
  readonly shown: (blend: number) => readonly NightwingsShown[];
  readonly flocks: () => readonly NightwingFlock[];
}

interface Awake {
  readonly garden: NightwingGarden;
  readonly flock: NightwingFlock;
  readonly perches: readonly Perch[];
  readonly slot: number;
  readonly fresh: Float32Array;
  readonly glide: ReturnType<typeof createInBetween>;
  readonly own: readonly number[];
  revision: number;
  settledAs: Float32Array | undefined;
  reach: number;
}

const unitOf = (index: number, stride: number): number => (index * stride) % 1;
const GOLDEN = 0.6180339887;
const PLASTIC = 0.7548776662;

export function createNightwings({ seed, groundRadius, holds, trees }: NightLand): Nightwings {
  const gardens = nightwingGardens(seed);
  let awake: readonly Awake[] = [];
  let revisions = 0;
  let steppedAt = 0;
  let isGathering = false;

  const nearestOf = (from: Vec3, among: readonly NightwingGarden[]): NightwingGarden | undefined => among.reduce<NightwingGarden | undefined>((best, garden) => (best && dot(best.up, from) >= dot(garden.up, from) ? best : garden), undefined);

  const wake = (garden: NightwingGarden, taken: readonly Awake[]): Awake => {
    const perches = nightwingPerches(garden, groundRadius);
    const flock = createNightwingFlock(perches, garden.site.id);
    const slot = Array.from({ length: MOST_NIGHTWING_FLOCKS }, (_, index) => index).find((index) => taken.every((each) => each.slot !== index))!;
    const size = flock.count * NIGHTWING_FLOATS;
    return { garden, flock, perches, slot, fresh: new Float32Array(size), glide: createInBetween(size, { stride: NIGHTWING_FLOATS, farthestMove: NIGHTWING_NIGHTS.farthestMove }), own: Array.from({ length: flock.count }, (_, index) => unitOf(index, GOLDEN)), revision: 0, settledAs: undefined, reach: 0 };
  };

  const chosen = ({ walker, beyond, sun }: NightMoment): readonly Awake[] => {
    const away = (at: Vec3): number => Math.min(distanceBetween(at, walker), beyond ? distanceBetween(at, beyond) : Infinity);
    const isNight = (up: Vec3): boolean => nightwingLight(dot(sun, up)) > 0;
    const kept = awake.filter(({ flock }) => away(flock.middle()) < NIGHTWING_NIGHTS.keptWithin && isNight(normalize(flock.middle())));
    const waking = gardens
      .filter(({ site, up }) => away(site.centre) < NIGHTWING_NIGHTS.wakesWithin && isNight(up) && kept.every(({ garden }) => garden.site.id !== site.id))
      .sort((a, b) => away(a.site.centre) - away(b.site.centre))
      .slice(0, MOST_NIGHTWING_FLOCKS - kept.length);
    return waking.reduce<readonly Awake[]>((all, garden) => [...all, wake(garden, all)], kept);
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

  const pack = ({ flock, perches, fresh, own }: Awake): Float32Array => {
    for (let index = 0; index < flock.count; index++) {
      const at = index * NIGHTWING_FLOATS;
      fresh.set(flock.placeOf(index), at);
      fresh[at + 3] = own[index]!;
      fresh.set(flock.aheadOf(index), at + 4);
      fresh[at + 7] = flock.calmOf(index);
      fresh[at + 8] = perches[index]!.dances * flock.danceOf(index);
      fresh[at + 9] = unitOf(index, PLASTIC);
    }
    return fresh;
  };

  const reachOf = ({ flock }: Awake): number => {
    const middle = flock.middle();
    let reach = 0;
    for (let index = 0; index < flock.count; index++) reach = Math.max(reach, distanceBetween(middle, flock.placeOf(index)));
    return reach + NIGHTWINGS.dances[1];
  };

  const posesOf = (each: Awake, blend: number): Float32Array => {
    if (each.flock.isStill()) {
      if (each.settledAs) return each.settledAs;
      each.settledAs = pack(each);
    } else {
      each.settledAs = undefined;
    }
    each.reach = reachOf(each);
    each.revision = ++revisions;
    return each.settledAs ?? each.glide.mix(pack(each), each.flock.count, steppedAt, blend);
  };

  const gatherRound = (host: Host, walker: Vec3): void => {
    const nearest = nearestOf(walker, gardens);
    if (!nearest) return;
    const others = awake.filter(({ garden }) => garden !== nearest).slice(0, MOST_NIGHTWING_FLOCKS - 1);
    const gathered = awake.find(({ garden }) => garden === nearest) ?? wake(nearest, others);
    gathered.flock.surround(host);
    awake = [gathered, ...others];
  };

  return {
    step: (moment, seconds) => {
      steppedAt = moment.now;
      const host = isGathering ? moment.hosts().find((each) => gapToHost(moment.walker, each) < each.draws) : undefined;
      if (host) gatherRound(host, moment.walker);
      isGathering &&= !host;
      awake = chosen(moment);
      if (awake.length === 0) return;
      const hosts = moment.hosts();
      awake.forEach(({ flock }) => flock.step({ groundRadius, holds, solids: flock.isStill() ? [] : treeTrunks(flock.middle()), scares: moment.scares, hosts }, seconds));
    },
    gatherRoundCreature: () => {
      isGathering = true;
    },
    wayIn: (from) => {
      const nearest = nearestOf(from, gardens.filter(({ up }) => hasDarkNights(up)));
      return nearest && gateOf(nearest.site);
    },
    shown: (blend) => awake.map((each) => {
      const poses = posesOf(each, blend);
      return { slot: each.slot, count: each.flock.count, middle: each.flock.middle(), reach: each.reach, revision: each.revision, poses };
    }),
    flocks: () => awake.map(({ flock }) => flock),
  };
}
