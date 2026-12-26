/** @central What a pair of eyes in the caves needs to know about the place it is in: how deep it is, whether the rock around is still rock or already a white wall, and the nearest water. The picture, the sound and the air all read this. */
import { CHAMBERS } from './cave-look.ts';
import { type CavePlan, lookOf, type Spot, spotIn } from './cave-plan.ts';
import { CAVE_ROCK, FILM_SILL, type CaveShape } from './cave-shape.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { CaveSpace } from './cave-space.ts';

export interface CaveSeen {
  readonly eye: Spot;
  readonly being: Spot;
  readonly depth: number;
  readonly square: number;
  readonly pool: CavePools | undefined;
}

export interface CavePools {
  readonly at: Spot;
  readonly radius: number;
  readonly isFilm: boolean;
}

export interface CaveView {
  readonly space: CaveSpace;
  readonly gallery: Spot;
  readonly swirlsRound: Spot;
  readonly pools: readonly CavePools[];
  readonly seenFrom: (eye: Vec3, being: Vec3) => CaveSeen | undefined;
}

export const POOL_SHORE = 1.04;

export function cavePools({ places }: CavePlan): readonly CavePools[] {
  return places.flatMap((place): CavePools[] => {
    const look = lookOf(place);
    if (!look) return [];
    const pools = look.pools.map(({ along, aside, radius }) => ({ at: spotIn(place, along, aside, -CAVE_ROCK.waterBelowFloor), radius, isFilm: false }));
    return look.film > 0 ? [...pools, { at: spotIn(place, 0, 0, look.film), radius: (look.radius + FILM_SILL.waterEnds) / POOL_SHORE, isFilm: true }] : pools;
  });
}

export function createCaveView(space: CaveSpace, shape: CaveShape): CaveView {
  const { plan } = shape;
  const pools = cavePools(plan);
  const squared = (a: Spot, b: Spot): number => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  let depth = 0;
  return {
    space,
    gallery: plan.gallery,
    swirlsRound: plan.places.at(-1)!.at,
    pools,
    seenFrom: (eye, being) => {
      if (!space.holds(eye)) return undefined;
      const at = space.localOf(eye);
      const column = shape.column(at[0], at[2]);
      const isInside = at[2] > plan.gallery[2];
      depth = isInside ? CHAMBERS.length - 1 : (column?.depth ?? depth);
      return {
        eye: at,
        being: space.localOf(being),
        depth,
        square: isInside ? 1 : (column?.square ?? 0),
        pool: pools.reduce<CavePools | undefined>((nearest, pool) => (!nearest || squared(pool.at, at) < squared(nearest.at, at) ? pool : nearest), undefined),
      };
    },
  };
}
