/** @central What the hotel is made of: the name of every surface, and which of them a room of each kind wears on its floor, its walls and its ceiling. How each looks is painted in gpu/shaders/hotel.wgsl.ts. */
import type { CellKind } from './hotel-cells.ts';

export const HOTEL_PAINTS = ['paving', 'boards', 'parquet', 'runner', 'treads', 'plaster', 'panels', 'beams', 'wood', 'darkwood', 'linen', 'quilt', 'books', 'brass', 'ashlar', 'carved', 'slate', 'glow', 'fire', 'pottery', 'leaf', 'rug', 'keys', 'picture', 'front'] as const;
export type HotelPaint = (typeof HOTEL_PAINTS)[number];

export interface Finish {
  readonly floor: HotelPaint;
  readonly wall: HotelPaint;
  readonly ceiling: HotelPaint;
}

export const HOTEL_FINISHES: Readonly<Record<CellKind, Finish>> = {
  hall: { floor: 'paving', wall: 'panels', ceiling: 'beams' },
  dining: { floor: 'parquet', wall: 'panels', ceiling: 'beams' },
  library: { floor: 'parquet', wall: 'panels', ceiling: 'beams' },
  stairs: { floor: 'paving', wall: 'plaster', ceiling: 'beams' },
  corridor: { floor: 'runner', wall: 'panels', ceiling: 'plaster' },
  room: { floor: 'boards', wall: 'panels', ceiling: 'beams' },
};
