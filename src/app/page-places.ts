/** @central Where the loose pages of the magic book come down. PAGE_PLACES gives every chapter the place its story belongs to, by the sign it opens with, and `workWanted` seeks the places of a land, a little at a time, as soon as that land can be stood on. A page itself is laid only when someone comes within `laidWithin` of its place, so no wood is grown for a page nobody is near. From then on it waits there, and physics/page-gathering.ts lets it fall before whoever comes and looks. */
import { distanceBetween, normalize, scale, type Awaiting, type Vec3 } from '../engine/math/index.ts';
import type { PagePlaced } from '../engine/physics/index.ts';
import type { Footing } from '../engine/world/index.ts';
import type { PlanetName } from './planets.ts';
import { FOUND_LANDS, type FoundWay, type Outlooks } from './ways.ts';

export const PAGE_PLACES: Readonly<Record<string, FoundWay>> = {
  i: 'spring',
  n: 'pillars',
  q: 'stone-bridge',
  r: 'canyon',
  g: 'mountain',
  a: 'water',
  s: 'sand',
  f: 'ruins',
  h: 'giant-forest',
  j: 'wood',
  k: 'chalet',
  y: 'garden',
  z: 'golden-valley',
  c: 'waterfall',
  b: 'temple',
  w: 'estuary',
  v: 'roots',
  l: 'cave',
  t: 'tree',
  p: 'jungle',
  x: 'peak',
  u: 'salt',
  e: 'misty-coast',
  o: 'sierra',
  m: 'snow',
};

export const PAGE_LAYING = { planted: 30, laidWithin: 220 } as const;

const PLANET_NAMES = ['terra', 'voluna'] as const satisfies readonly PlanetName[];

export interface PageLand {
  readonly home: Vec3;
  readonly find: Outlooks;
  readonly footingAt: (place: Vec3) => Footing;
  readonly isLandOpen: (planet: PlanetName) => boolean;
  readonly plantAround: (direction: Vec3, metres: number, planet: PlanetName) => Awaiting<void>;
  readonly isFree: (direction: Vec3, way: FoundWay) => boolean;
  readonly isGathered: (chapter: string) => boolean;
  readonly lay: (page: PagePlaced) => void;
}

export interface PagePlace {
  readonly chapter: string;
  readonly at: Vec3;
}

export interface PageLaying {
  readonly workWanted: (being: Vec3) => Awaiting<void> | undefined;
  readonly waiting: () => readonly PagePlace[];
}

interface Sought extends PagePlace {
  readonly way: FoundWay;
}

export function createPageLaying({ home, find, footingAt, isLandOpen, plantAround, isFree, isGathered, lay }: PageLand): PageLaying {
  const sought = new Set<PlanetName>();
  let waiting: readonly Sought[] = [];
  let isAtWork = false;

  const onTheGround = (place: Vec3): Vec3 => {
    const up = normalize(place);
    return scale(up, footingAt(place).under(up).radius);
  };
  function* seekOn(planet: PlanetName): Awaiting<void> {
    for (const [chapter, way] of Object.entries(PAGE_PLACES)) {
      if (FOUND_LANDS[way].planet !== planet || isGathered(chapter)) continue;
      const view = yield* find[way](home);
      if (view) waiting = [...waiting, { chapter, way, at: onTheGround(view.at) }];
      yield;
    }
  }
  function* layAt({ chapter, way, at }: Sought): Awaiting<void> {
    waiting = waiting.filter((each) => each.chapter !== chapter);
    yield* plantAround(normalize(at), PAGE_LAYING.planted, FOUND_LANDS[way].planet);
    if (!isGathered(chapter)) lay({ chapter, at, isFree: (direction) => isFree(direction, way) });
  }
  function* alone(work: Awaiting<void>): Awaiting<void> {
    isAtWork = true;
    try {
      yield* work;
    } finally {
      isAtWork = false;
    }
  }

  return {
    waiting: () => waiting,
    workWanted: (being) => {
      if (isAtWork) return undefined;
      const planet = PLANET_NAMES.find((each) => !sought.has(each) && isLandOpen(each));
      if (planet) {
        sought.add(planet);
        return alone(seekOn(planet));
      }
      const next = waiting.find(({ at }) => distanceBetween(at, being) < PAGE_LAYING.laidWithin);
      return next && alone(layAt(next));
    },
  };
}
