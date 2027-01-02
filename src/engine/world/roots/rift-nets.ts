/** @central How the nets of world/nets grow in the rift. Here stand all the measures of its labyrinth and of the mycelium that leads off from its ways, the paths to the doors of the hotels, and everything that is to stay clear of them: the pass into the caves, the hole over the great cave, the stream and the hotels. The nets themselves know none of these, and another land grows its own by writing a file like this one. */
import { HOTEL_NAMES, HOTEL_SITES, type HotelName, type HotelSite } from '../hotel/hotel-measures.ts';
import { metresToHotel } from '../hotel/hotel-mouth.ts';
import { growLabyrinth, type LabyrinthRecipe, linkThreads } from '../nets/labyrinth.ts';
import { growMycelium, type MyceliumRecipe } from '../nets/mycelium.ts';
import { type Door, type PathRecipe, pathToDoor } from '../nets/path-to-door.ts';
import { clearBall, clearPillar, clearWater, type Ground, type KeptClear, type Surroundings } from '../nets/surroundings.ts';
import type { Spot, Thread } from '../nets/thread.ts';
import { RIFT_RIVER } from './cave-rivers.ts';
import { intoWall } from './gorge.ts';
import type { Root, RootKind } from './root-plan.ts';

export const LABYRINTH = {
  noise: 1229,
  cell: 78,
  turned: 0.61,
  starts: [17, -31, 169],
  within: { x: [-215, 215], z: [-240, 500], up: 148 },
  grows: { from: -150, flat: 0.72, by: 0.0016 },
  bends: [{ metres: 150, by: 26 }, { metres: 47, by: 7 }],
  bows: 0.17,
  girth: { low: 3.4, high: 7.2, over: [-150, 130], uneven: 0.28, atKnots: 0.58, knotReach: 0.36 },
  pieces: 9,
  anchored: { wall: 5, floor: 4, away: 24 },
  clear: { middle: 6.5, pushes: 17, keeps: 12.5 },
  links: { within: 60, pieces: 8, turnsBack: 0.8, bends: 0.45, clearOfWays: 9 },
  level: { steepest: 0.5, lawn: 0.32 },
} as const satisfies LabyrinthRecipe;

export const MYCELIUM = {
  seed: 23,
  salt: 11,
  food: 150,
  land: { x: [-215, 215], y: [-128, 120], z: [28, 520], inWall: 6, airMetres: 26, overFloor: 4 },
  clear: { aside: 7, head: [1.2, 10] },
  rounded: 2,
  meets: 4,
  bends: 0.6,
  inAir: 0.6,
  smells: 150,
  eats: 20,
  step: 7,
  rounds: 90,
  keepsOn: 0.9,
  steepest: 0.36,
  startsEvery: 9,
  girth: { tip: 3.3, gathers: 2.6, most: 5.6 },
  fuses: { within: 34, kin: 12 },
  lawn: 0.34,
} as const satisfies MyceliumRecipe;

export const HOTEL_WAYS = {
  dusk: { leaves: 'climb', out: 6.6, along: 0.4, toward: [0.87, 0.49], straight: 14, rises: 0 },
  dawn: { leaves: 'way', out: 6.6, along: 0, toward: [-1, 0], straight: 14, rises: 0 },
  house: { leaves: 'climb', out: 6.6, along: 0, toward: [1, 0], straight: 14, rises: 0 },
} as const satisfies Readonly<Record<HotelName, Omit<Door, 'name' | 'sill'> & { readonly leaves: 'way' | 'climb'; readonly out: number; readonly along: number }>>;

export function doorOf(hotel: HotelName): Door {
  const { side, sill: [x, y, z] }: HotelSite = HOTEL_SITES[hotel];
  const { out, along, toward, straight, rises } = HOTEL_WAYS[hotel];
  return { name: `the hotel ${hotel}`, sill: [x - side * out, y, z + along], toward, straight, rises };
}

export const HOTEL_PATH = {
  girth: { atWay: 4.6, atDoor: 3.3 },
  lawn: 0.34,
  steepest: 0.33,
  within: 170,
  swings: [0.3, 0.5, 0.8, 1.2],
  step: 5,
  keeps: { intoWall: 4, overFloor: 6 },
  passes: { aside: 12, head: 13, after: 34 },
} as const satisfies PathRecipe;

export const RIFT_CLEAR = {
  pass: { limbs: 46, threads: 40 },
  hotel: { limbs: 13, threads: 8 },
  hole: { at: [0, 118], radius: 46, below: -118 },
  stream: { aside: 17, over: 16 },
  mouth: 30,
} as const;

const R = RIFT_CLEAR;
const clearOfHotel = (metres: number): KeptClear => ({ name: 'the openings of the hotels', holds: (at) => metresToHotel(at) < metres });
const rooted = (kind: RootKind, threads: readonly Thread[]): readonly Root[] => threads.map((thread) => ({ kind, ...thread }));

export interface RiftWays {
  readonly way: Root;
  readonly climb: Root;
  readonly descent: Root;
  readonly pass: Spot;
}

export interface RiftNets {
  readonly toHotels: readonly Root[];
  readonly roots: readonly Root[];
}

export function growRiftNets({ way, climb, descent, pass }: RiftWays, floorUnder: Ground['floorUnder'], stepped: (y: number) => number): RiftNets {
  const ground: Ground = { intoWall, floorUnder };
  const forThreads: Surroundings = { ground, keptClear: [clearPillar('the mouth', [0, 0], R.mouth), clearPillar('the pass', [pass[0], pass[2]], R.pass.threads), clearOfHotel(R.hotel.threads)] };
  const forLimbs: Surroundings = { ground, keptClear: [clearBall('the pass', pass, R.pass.limbs), clearPillar('the hole', R.hole.at, R.hole.radius, R.hole.below), clearOfHotel(R.hotel.limbs), clearWater('the stream', RIFT_RIVER.plan.still.level, RIFT_RIVER.toBank, R.stream)] };
  const toHotels = HOTEL_NAMES.map((hotel) => pathToDoor(HOTEL_PATH, doorOf(hotel), [{ climb, way }[HOTEL_WAYS[hotel].leaves]], forThreads));
  const paths = [way, climb, ...toHotels];
  const threads = growMycelium(MYCELIUM, paths, forThreads);
  const limbs = growLabyrinth(LABYRINTH, [descent, ...paths, ...threads], forLimbs, stepped);
  const links = linkThreads(LABYRINTH, threads, limbs, [descent, ...paths], forLimbs);
  const strands = rooted('strand', [...toHotels, ...threads]);
  return { toHotels: strands.slice(0, toHotels.length), roots: [...strands, ...rooted('limb', limbs), ...rooted('link', links)] };
}
