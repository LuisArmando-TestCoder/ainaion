/** @central How it is where a hotel lies, in the words every layer listens to. The rift is dry and bright at its rim and wet and dark at the pool on its floor, so a hotel high in the wall stands in pale stone and one deep down in stone that drinks, blackens and grows moss. It asks only how high the front door lies. */
import { smoothstep } from '../../math/smoothstep.ts';
import { type Place, PLACELESS } from '../../mappings/places/index.ts';
import { RIFT_POOL } from '../roots/cave-rivers.ts';
import { GORGE } from '../roots/gorge.ts';
import type { HotelSite } from './hotel-measures.ts';

export const HOTEL_PLACE = { damp: [0.95, -0.55], rich: [1.15, -0.95], aged: [0.9, 0.45], shaded: 0.5 } as const;

const between = ([deep, high]: readonly [number, number], share: number): number => Math.max(-1, Math.min(1, deep + (high - deep) * share));

export function hotelPlace({ sill }: Pick<HotelSite, 'sill'>): Place {
  const high = smoothstep(RIFT_POOL.level, GORGE.rim, sill[1]);
  return { ...PLACELESS, damp: between(HOTEL_PLACE.damp, high), rich: between(HOTEL_PLACE.rich, high), aged: between(HOTEL_PLACE.aged, high), shaded: HOTEL_PLACE.shaded };
}
