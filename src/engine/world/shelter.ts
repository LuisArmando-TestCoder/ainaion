/** @central How sheltered a point is from the wind, 0 in the open and 1 where the air stands still. Three things shelter: a place that is closed in, declared once as a ShelteredPlace; lying beneath the uncarved land, which covers caves and pits by itself; and the lee of whatever rises on the side the wind comes from, or on two opposite sides at once. Only the wind field reads this, and everything that feels wind asks the field, so nothing silences the wind on its own. A place that `isHollow` lies under or over other land, so the wind asked for over the land there, which is what the ears hear rustle around them, is weighed at the very height of the one who asks. */
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { outermostOf, SEA_RADIUS, type Standing, toSanctuary } from './sanctuary-site.ts';
import { SANCTUARY } from './sanctuary-plan.ts';
import { shareInHall, SHRINE, type Shrine } from './shrine.ts';

export const SHELTER = {
  indoors: 0.97,
  buriedFrom: 0.8,
  buriedWhole: 2.4,
  bearings: 8,
  betweenTwo: 0.85,
  blocksFrom: 0.45,
  blocksWhole: 1.1,
  chestHeight: 1,
  deepestLee: 0.9,
  leeFadesFrom: 6,
  leeGoneAt: 25,
  nearMetres: [1.5, 4, 9, 18],
  nearReach: 8,
  feelsSeconds: 0.4,
  court: 0.6,
  gateFades: 3,
} as const;

export interface ShelteredPlace {
  readonly middle: Vec3;
  readonly reach: number;
  readonly shutAt: (position: Vec3) => number;
  readonly floor?: number;
  readonly isHollow?: boolean;
}

export interface Shelter {
  readonly places: () => readonly ShelteredPlace[];
  readonly shutAt: (position: Vec3) => number;
  readonly hollowAt: (position: Vec3) => number;
}

export const OPEN_AIR: Shelter = { places: () => [], shutAt: () => 0, hollowAt: () => 0 };

export const shutWithin = ({ middle, reach, shutAt }: ShelteredPlace, position: Vec3): number => (distanceBetween(position, middle) < reach ? shutAt(position) * SHELTER.indoors : 0);

const mostShut = (places: readonly ShelteredPlace[], position: Vec3, least = 0): number => places.reduce((most, place) => Math.max(most, shutWithin(place, position)), least);

export function createShelter(places: () => readonly ShelteredPlace[], landOver: (direction: Vec3) => number): Shelter {
  return {
    places,
    shutAt: (position) => {
      const buried = smoothstep(SHELTER.buriedFrom, SHELTER.buriedWhole, landOver(normalize(position)) - length(position));
      return mostShut(places(), position, buried * SHELTER.indoors);
    },
    hollowAt: (position) => mostShut(places().filter(({ isHollow }) => isHollow), position),
  };
}

export const blockedBy = (rise: number, metres: number): number => smoothstep(SHELTER.blocksFrom, SHELTER.blocksWhole, (rise - SHELTER.chestHeight) / metres);

export function leeFrom(blockedToward: (bearing: number) => number): number {
  const blocked = Array.from({ length: SHELTER.bearings }, (_, bearing) => blockedToward(bearing));
  const upwind = (2 * blocked[0]! + blocked[1]! + blocked[SHELTER.bearings - 1]!) / 4;
  const half = SHELTER.bearings / 2;
  let between = 0;
  for (let bearing = 0; bearing < half; bearing++) between = Math.max(between, Math.min(blocked[bearing]!, blocked[bearing + half]!));
  return (1 - (1 - upwind) * (1 - SHELTER.betweenTwo * between)) * SHELTER.deepestLee;
}

export function shrinePlace(shrine: Shrine): ShelteredPlace {
  return { middle: shrine.floor, reach: SHRINE.hallReach + SHRINE.well.tall, floor: length(shrine.floor), shutAt: (position) => shareInHall([shrine], position) };
}

export function sanctuaryPlace({ sanctuary, lift }: Standing): ShelteredPlace {
  const { floorRadius } = sanctuary.plan;
  return {
    middle: scale(sanctuary.up, SEA_RADIUS),
    reach: outermostOf(sanctuary),
    floor: SEA_RADIUS + SANCTUARY.floor + lift,
    shutAt: (position) => {
      if (lift <= -SANCTUARY.sunk || dot(position, sanctuary.up) <= 0) return 0;
      const [x, height, z] = toSanctuary(sanctuary, position);
      const radius = Math.sqrt(x * x + z * z);
      const within = smoothstep(0, SHELTER.gateFades, floorRadius - SANCTUARY.terrace - radius);
      const underWalls = 1 - smoothstep(SANCTUARY.rampartHeight * 0.7, SANCTUARY.wallHeight, height - lift);
      const inHalls = smoothstep(-SHELTER.gateFades, 0, radius - SANCTUARY.heartRadius);
      return within * underWalls * (SHELTER.court + (1 - SHELTER.court) * inHalls);
    },
  };
}
