/** @central The measures of the hotel in the wall of the rift, and its own space: ahead goes into the wall, up is up, and aside runs along the wall, all in metres from the sill of the front door. Every other file of the hotel reads its sizes here. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Spot } from '../roots/root-plan.ts';

export const HOTEL = {
  sill: [-157, 34.5, 146],
  storey: 3.4,
  storeys: 4,
  slab: 0.35,
  wall: 0.3,
  front: 0.5,
  room: [0.5, 5],
  corridor: [5.3, 7.3],
  stairs: [7.6, 13],
  half: 11,
  outer: 0.4,
  hall: 4.4,
  stairsHalf: 3,
  steps: { each: 9, tread: 0.3, from: 8.9 },
  door: { half: 0.55, tall: 2.25, rise: 0.4 },
  gate: { half: 1.05, tall: 2.8, rise: 1.05 },
  arch: { half: 2.3, tall: 2.75, rise: 0.75 },
  window: { size: 1.3, sill: 0.85 },
  terrace: { out: 6, from: -11, to: 7, thick: 0.6 },
  approach: { ahead: [-6.2, -3], steps: 17, rise: 0.18, tread: 0.3 },
  reach: 24,
} as const;

export type HotelSpot = Vec3;

export interface Block {
  readonly low: HotelSpot;
  readonly high: HotelSpot;
}

export const block = (ahead: readonly [number, number], up: readonly [number, number], aside: readonly [number, number]): Block => ({ low: [ahead[0], up[0], aside[0]], high: [ahead[1], up[1], aside[1]] });

export const floorOf = (storey: number): number => storey * HOTEL.storey;
export const ceilingOf = (storey: number): number => (storey + 1) * HOTEL.storey - HOTEL.slab;
export const inBlock = ({ low, high }: Block, spot: HotelSpot, more = 0): boolean => spot.every((metres, axis) => metres >= low[axis]! - more && metres <= high[axis]! + more);

const [X, Y, Z] = HOTEL.sill;
export const hotelSpotOf = ([x, y, z]: Spot): HotelSpot => [X - x, y - Y, z - Z];
export const riftSpotOf = ([ahead, up, aside]: HotelSpot): Spot => [X - ahead, Y + up, Z + aside];
