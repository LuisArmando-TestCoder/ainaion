/** @central Where the loose pages of the magic book lie. PAGE_PLACES gives every chapter the place its story belongs to, by the sign it opens with, and `workWanted` seeks the places of a land, a little at a time, as soon as that land can be stood on. A page itself is laid only when someone comes within `laidWithin` of its place, so no wood is grown for a page nobody is near. The ground itself is chosen by pageSpot in engine/world/clues/page-spot.ts, a few steps before the outlook of the place, so whoever visits the place sees the page. */
import { distanceBetween, normalize, scale, type Patient, type Vec3 } from '../engine/math/index.ts';
import { type Footing, PAGE_LAYING, pageSpot } from '../engine/world/index.ts';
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
  k: 'village',
  y: 'garden',
  z: 'golden-valley',
  d: 'grass',
  c: 'waterfall',
  b: 'temple',
  x: 'peak',
  u: 'salt',
  w: 'cave',
  e: 'misty-coast',
  l: 'tree',
  o: 'sierra',
  t: 'roots',
  m: 'snow',
  v: 'jungle',
  p: 'estuary',
};

const PLANET_NAMES = ['terra', 'voluna'] as const satisfies readonly PlanetName[];

export interface PageLand {
  readonly home: Vec3;
  readonly find: Outlooks;
  readonly footingAt: (place: Vec3) => Footing;
  readonly isLandOpen: (planet: PlanetName) => boolean;
  readonly plantAround: (direction: Vec3, metres: number, planet: PlanetName) => Patient<void>;
  readonly isFree: (direction: Vec3, way: FoundWay) => boolean;
  readonly isGathered: (chapter: string) => boolean;
  readonly isClear: (ground: Vec3) => boolean;
  readonly lay: (chapter: string, ground: Vec3) => void;
}

export interface PagePlace {
  readonly chapter: string;
  readonly at: Vec3;
}

export interface PageLaying {
  readonly workWanted: (being: Vec3) => Patient<void> | undefined;
  readonly waiting: () => readonly PagePlace[];
}

interface Sought extends PagePlace {
  readonly way: FoundWay;
  readonly toward: Vec3;
}

export function createPageLaying({ home, find, footingAt, isLandOpen, plantAround, isFree, isGathered, isClear, lay }: PageLand): PageLaying {
  const sought = new Set<PlanetName>();
  let waiting: readonly Sought[] = [];
  let isAtWork = false;

  const onTheGround = (place: Vec3): Vec3 => {
    const up = normalize(place);
    return scale(up, footingAt(place).under(up).radius);
  };
  function* seekOn(planet: PlanetName): Patient<void> {
    for (const [chapter, way] of Object.entries(PAGE_PLACES)) {
      if (FOUND_LANDS[way].planet !== planet || isGathered(chapter)) continue;
      const view = yield* find[way](home);
      if (view) waiting = [...waiting, { chapter, way, toward: view.toward, at: onTheGround(view.at) }];
      yield;
    }
  }
  function* layAt({ chapter, way, at, toward }: Sought): Patient<void> {
    waiting = waiting.filter((each) => each.chapter !== chapter);
    yield* plantAround(normalize(at), PAGE_LAYING.planted, FOUND_LANDS[way].planet);
    const spot = pageSpot({ at, toward }, footingAt(at), { isFree: (direction) => isFree(direction, way), isClear });
    if (spot && !isGathered(chapter)) lay(chapter, spot);
  }
  function* alone(work: Patient<void>): Patient<void> {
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
