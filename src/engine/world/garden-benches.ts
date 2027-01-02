/** @central The benches of the gardens as places to rest, out of the one list of what stands in a garden (garden-furniture.ts). Whoever sits on one looks at the path beside it. */
import { type Accepting, takesSitter } from '../mappings/levels/index.ts';
import { madeOnce } from '../math/made-once.ts';
import type { Vec3 } from '../math/vec3.ts';
import { BENCH_SEAT, gardenFurnitureOn, type LaidFurniture } from './garden-furniture.ts';
import { nearOf } from './laid-list.ts';
import type { Planet } from './planet.ts';
import { type RestingPlace, restsIn } from './resting-places.ts';

export const GARDEN_BENCHES = { seenWithin: 8 } as const;

export interface GardenBenches {
  readonly all: readonly LaidFurniture[];
  readonly rests: (position: Vec3) => readonly RestingPlace[];
}

const { deep, half, tall } = BENCH_SEAT;
const SITS: readonly Accepting[] = [takesSitter({ front: deep, back: -deep, tall, half, on: 'hard' })];

function benchesIn(planet: Planet): GardenBenches {
  const all = gardenFurnitureOn(planet).all.filter(({ kind }) => kind === 'bench');
  const restsOf = madeOnce((bench: LaidFurniture) => restsIn(bench, SITS));
  const near = nearOf(all, () => GARDEN_BENCHES.seenWithin);
  return { all, rests: (position) => near(position).flatMap(restsOf) };
}

export const gardenBenchesOn = madeOnce(benchesIn);
