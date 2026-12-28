/** @central The villages in the walls of the rift, by the light of their windows alone. A village is a place on a wall and a reach round it; its windows are cut only into bare steep wall, never into a root or an arch, stand apart from one another and level in rows. */
import { gorgeStone } from './gorge.ts';
import { standsInHotel } from '../hotel/hotel-hollow.ts';
import type { Spot } from './root-plan.ts';

export const WALL_VILLAGES = {
  places: [[-1, -62, 96], [1, -28, 58], [-1, 34, 168], [1, 48, 232], [1, -84, 150], [-1, -20, -70], [1, 16, -130], [-1, 70, 300], [1, -40, 330], [-1, 10, 430]],
  reach: [11, 26],
  windows: 15,
  steepest: 0.42,
  storey: 3.4,
  apart: 2.3,
  inWall: 6,
  offHotel: 2,
  seed: 83,
} as const;

export interface VillagePlace {
  readonly side: 1 | -1;
  readonly y: number;
  readonly z: number;
}

export const villagePlaces = (): readonly VillagePlace[] => WALL_VILLAGES.places.map(([side, y, z]) => ({ side, y, z }));

export const villageShare = ({ side, y, z }: VillagePlace, [x, high, along]: Spot): number => (Math.sign(x) === side ? Math.max(0, 1 - Math.hypot((high - y) / WALL_VILLAGES.reach[0], (along - z) / WALL_VILLAGES.reach[1])) : 0);

const isByHotel = ([x, y, z]: Spot): boolean => [-WALL_VILLAGES.offHotel, 0, WALL_VILLAGES.offHotel].some((along) => standsInHotel([x, y, z + along]));

export const holdsWindow = ([x, y, z]: Spot, rises: number): boolean => Math.abs(rises) < WALL_VILLAGES.steepest && !isByHotel([x, y, z]) && Math.abs(gorgeStone(x, y, z)) < WALL_VILLAGES.inWall;
