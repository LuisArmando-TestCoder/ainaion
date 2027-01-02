/** @central The places of interest under the plateau of Voluna that a menu may lead to: the hotels in the walls of the rift, the great cave after Hang Son Doong, and what the far caves behind it hold. Nothing is placed here. Each kind asks the plan that made the place where it lies, so a place that moves takes its view along, and a kind with several of them lists them all, to be gone round one after another. `deepRoom` tells standing-views.ts what is floor, water and rock there. A new place is a name in DEEP_PLACES and its wishes in `deepWishes`; the types ask for the rest. */
import { add, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { HOTEL, HOTELS, roomIn, worldOfHotel } from './hotel/index.ts';
import { CAVE_RIVER, isUnder, RIFT_RIVER } from './roots/cave-rivers.ts';
import { CHORD } from './roots/chord.ts';
import { DOLINE, FAR_CAVE, farFloor, STONE_BOAT } from './roots/far-cave.ts';
import { FAR_TEMPLE } from './roots/far-temple.ts';
import { GREAT_CAVE, greatFloor, passageAt } from './roots/great-cave.ts';
import { LIGHT_TREE } from './roots/light-tree.ts';
import type { RootSpace } from './roots/root-space.ts';
import type { Room, ViewWish } from './standing-views.ts';

export const DEEP_PLACES = ['hotel', 'library', 'house', 'great-cave', 'blue-tree', 'cave-temple', 'stone-boat', 'glowworms', 'doline', 'tunnel'] as const;
export type DeepPlace = (typeof DEEP_PLACES)[number];

export const DEEP_VIEWS = {
  stepsUp: 1,
  hotel: { insideEdge: 1, looksUp: 1.8 },
  library: { insideDoor: 0.9, looksUp: 1 },
  'great-cave': { beyondEdge: 18, looksUp: 34 },
  'cave-temple': { before: 9, looksUp: 3.5 },
  'stone-boat': { before: 30, looksUp: 20 },
  glowworms: { stands: [-346, -120], looks: [-346, -60], looksUp: 12 },
  doline: { offMiddle: 0.6, looksUp: 60 },
  tunnel: { before: 14, looksIn: 40 },
} as const;

const LIBRARY = 'the library';

type Flat = readonly [x: number, z: number];

export const isDeepPlace = (name: string | undefined): name is DeepPlace => DEEP_PLACES.some((each) => each === name);

export function deepWishes(space: RootSpace): Readonly<Record<DeepPlace, readonly ViewWish[]>> {
  const V = DEEP_VIEWS;
  const over = (floorAt: (x: number, z: number) => number, [x, z]: Flat, metres = 0): Vec3 => space.worldOf([x, floorAt(x, z) + metres, z]);
  const inFar = (stands: Flat, looks: Flat, looksUp: number): ViewWish => ({ stands: over(farFloor, stands), looks: over(farFloor, looks, looksUp) });
  const underSkylight = ({ at: [x, z], radius }: (typeof GREAT_CAVE.skylights)[number]): ViewWish => {
    const middle = GREAT_CAVE.skylights.reduce((sum, { at }) => sum + at[1], 0) / GREAT_CAVE.skylights.length;
    const away = z + Math.sign(middle - z) * (radius + V['great-cave'].beyondEdge);
    return { stands: over(greatFloor, [passageAt(away).x, away]), looks: over(greatFloor, [x, z], V['great-cave'].looksUp) };
  };
  const before = ([x, z]: Flat, [ahead, aside]: Flat, metres: number): Flat => [x + ahead * metres, z + aside * metres];
  const alongTunnel = (along: number): Vec3 => space.chord.worldOf({ aside: 0, over: -CHORD.trough.under, along });
  const beforeGates = (isDrawn: boolean): readonly ViewWish[] => HOTELS.filter(({ site: { picture } }) => (picture !== undefined) === isDrawn).map(({ frameIn }) => frameIn(space)).map((frame) => ({ stands: worldOfHotel(frame, [V.hotel.insideEdge - HOTEL.porch.paved.out, 0, 0]), looks: worldOfHotel(frame, [0, V.hotel.looksUp, 0]) }));
  return {
    hotel: beforeGates(false),
    house: beforeGates(true),
    library: HOTELS.filter(({ cells }) => cells.some(({ name }) => name === LIBRARY)).map((hotel) => {
      const { spot, deep } = roomIn(hotel.cellNamed(LIBRARY));
      const inWorld = (ahead: number, up: number): Vec3 => worldOfHotel(hotel.frameIn(space), spot(ahead, up, 0));
      return { stands: inWorld(deep - V.library.insideDoor, 0), looks: inWorld(0, V.library.looksUp) };
    }),
    'great-cave': GREAT_CAVE.skylights.map(underSkylight),
    'blue-tree': [{ stands: over(farFloor, FAR_CAVE.trails[1][0]), looks: space.worldOf([LIGHT_TREE.at[0], LIGHT_TREE.foot + LIGHT_TREE.heart, LIGHT_TREE.at[1]]) }],
    'cave-temple': [inFar(before(FAR_TEMPLE.at, FAR_TEMPLE.looks, V['cave-temple'].before), FAR_TEMPLE.at, V['cave-temple'].looksUp)],
    'stone-boat': [inFar(before(STONE_BOAT.at, STONE_BOAT.ahead, -V['stone-boat'].before), STONE_BOAT.at, V['stone-boat'].looksUp)],
    glowworms: [inFar(V.glowworms.stands, V.glowworms.looks, V.glowworms.looksUp)],
    doline: [inFar(before(DOLINE.at, [0, -1], V.doline.offMiddle * DOLINE.radius), DOLINE.at, V.doline.looksUp)],
    tunnel: [{ stands: alongTunnel(-V.tunnel.before), looks: alongTunnel(V.tunnel.looksIn) }],
  };
}

export const deepRoom = (space: Pick<RootSpace, 'localOf'>, { floorUnder, isClear }: Pick<Room, 'floorUnder' | 'isClear'>): Room => ({
  floorUnder: (at) => floorUnder(add(at, scale(normalize(at), DEEP_VIEWS.stepsUp))),
  isClear,
  isDry: (at) => [CAVE_RIVER, RIFT_RIVER].every((course) => !isUnder(course, space.localOf(at))),
});
