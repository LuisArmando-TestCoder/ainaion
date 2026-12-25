/** @central Everything people walk on that somebody built, told to the plants: the stairs, landings, ramps and bridges of the canyons, and the stairway, landings and floors of the temple. Each is a run of places with room for a walker above it. `isEnteredBy` answers whether a tree would grow into that room, and `lowPlaces` are the discs of ground under what lies low, where grass, flowers and pillars stay away. CROWN_ROOM is how much air a whole tree of each kind may fill at size one, leaves and all; WAY_ROOM is the air a walker and the eye behind it need. */
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { PlantedTree, TreeKind } from './forest.ts';
import type { Disc } from './ground-map.ts';
import { PILLARS } from './sand-landmarks.ts';
import { levelsOf, TEMPLE, type Temple, templePlace } from './temple.ts';
import type { Timberwork } from './timberwork.ts';

export const WAY_ROOM = { tall: 3, beside: 0.4, leaves: 0.35, crownFrom: 1.95, apart: 1, onLevels: 2, lowBelow: PILLARS.heightMax + PILLARS.capitalHeight } as const;

export const CROWN_ROOM = {
  leaner: { trunk: 3.8, crown: 8.9, tall: 10.6 },
  crown: { trunk: 2.9, crown: 7, tall: 8.6 },
  umbrella: { trunk: 2.2, crown: 7.8, tall: 10.1 },
  weeper: { trunk: 2.2, crown: 5.3, tall: 9.1 },
  sapling: { trunk: 2.4, crown: 2.5, tall: 5.6 },
} as const satisfies Record<TreeKind, unknown>;

export interface WayPlace {
  readonly at: Vec3;
  readonly up: Vec3;
  readonly half: number;
}

interface Run {
  readonly middle: Vec3;
  readonly reach: number;
  readonly places: readonly WayPlace[];
}

export type EntersWay = (tree: Pick<PlantedTree, 'kind' | 'foot' | 'up' | 'size' | 'wide'>) => boolean;

export interface Walkways {
  readonly places: readonly WayPlace[];
  readonly isEnteredBy: EntersWay;
  readonly lowPlaces: (groundAt: (direction: Vec3) => number) => readonly Disc[];
}

const placed = (at: Vec3, half: number): WayPlace => ({ at, up: normalize(at), half });

function runOf(places: readonly WayPlace[]): Run {
  const middle = scale(places.reduce<Vec3>((sum, { at }) => add(sum, at), [0, 0, 0]), 1 / places.length);
  return { middle, places, reach: Math.max(...places.map(({ at, half }) => distanceBetween(at, middle) + half)) };
}

function alongDeck({ at, half }: Timberwork['decks'][number]): readonly WayPlace[] {
  return at.flatMap((from, index) => {
    const to = at[index + 1];
    const count = to ? Math.max(1, Math.ceil(distanceBetween(from, to) / WAY_ROOM.apart)) : 1;
    return Array.from({ length: count }, (_, step) => placed(to ? add(scale(from, 1 - step / count), scale(to, step / count)) : from, half));
  });
}

const evenly = (from: number, to: number): readonly number[] => {
  const count = Math.max(1, Math.ceil((to - from) / WAY_ROOM.onLevels));
  return Array.from({ length: count }, (_, index) => from + ((index + 0.5) * (to - from)) / count);
};

function onTemple(temple: Temple): readonly (readonly WayPlace[])[] {
  const stair = temple.treads.map(({ from, to, top }) => placed(templePlace(temple, [(from + to) / 2, top, 0]), TEMPLE.stair.half));
  const floors = levelsOf(temple).map(({ x, z, top }) => evenly(...x).flatMap((ahead) => evenly(...z).map((aside) => placed(templePlace(temple, [ahead, top, aside]), WAY_ROOM.onLevels * Math.SQRT1_2))));
  return [stair, ...floors];
}

export function walkwaysOf({ decks }: Pick<Timberwork, 'decks'>, temple?: Temple): Walkways {
  const runs = [...decks.map(alongDeck), ...(temple ? onTemple(temple) : [])].filter((places) => places.length > 0).map(runOf);
  const wooden = decks.flatMap(alongDeck);
  return {
    places: runs.flatMap(({ places }) => places),
    isEnteredBy: ({ kind, foot, up, size, wide }) => {
      const { trunk, crown, tall } = CROWN_ROOM[kind];
      const [low, high, top] = [trunk * size * wide + WAY_ROOM.leaves, crown * size * wide + WAY_ROOM.leaves, tall * size + WAY_ROOM.leaves];
      return runs.some(({ middle, reach, places }) => {
        if (distanceBetween(middle, foot) > reach + high + top + WAY_ROOM.tall) return false;
        return places.some(({ at, half }) => {
          const away = sub(at, foot);
          const height = dot(away, up);
          if (height > top || height + WAY_ROOM.tall < 0) return false;
          const across = length(sub(away, scale(up, height))) - half - WAY_ROOM.beside;
          return across < (height + WAY_ROOM.tall > WAY_ROOM.crownFrom * size ? high : low);
        });
      });
    },
    lowPlaces: (groundAt) => wooden.filter(({ at, up }) => length(at) - groundAt(up) < WAY_ROOM.lowBelow).map(({ up, half }) => ({ up, radius: half })),
  };
}
