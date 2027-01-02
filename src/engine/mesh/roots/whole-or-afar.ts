/** @central Which tiles of the stone of the rift are drawn whole and which in their afar version. Both are cut on the same tiles, but their triangles do not end on the same line, so wherever a whole tile meets an afar one, the afar version is drawn under both and no crack opens between them. */
import { distanceBetween } from '../../math/vec3.ts';
import { sunkenIn } from '../../world/roots/rift-haze.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { ROOT_STONE } from '../../world/roots/root-shape.ts';
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { ROOT_LOAD } from './root-load.ts';

export const WHOLE_STONE = { fine: { clear: 125, sunken: 92 }, coarse: { clear: 280, sunken: 150 }, laps: 42, seam: 24 } as const;

export const FARTHEST_WHOLE = Math.max(...[WHOLE_STONE.fine, WHOLE_STONE.coarse].flatMap(({ clear, sunken }) => [clear, sunken]));

const { core } = ROOT_STONE;
const LOW: Spot = [core.min[0], GREAT_CAVE.box.min[1] - WHOLE_STONE.seam, core.min[2]];

const isCoarse = (centre: Spot, seam: number): boolean => centre.some((metres, axis) => metres < LOW[axis]! + seam || metres > core.max[axis]! - seam);

interface Reach {
  readonly clear: number;
  readonly sunken: number;
}

export interface StoneDrawn {
  readonly isWhole: (centre: Spot) => boolean;
  readonly isAfar: (centre: Spot) => boolean;
}

export function stoneDrawnFrom(eye: Spot): StoneDrawn {
  const sunken = sunkenIn(eye);
  const reachOf = ({ clear, sunken: under }: Reach): number => clear + (under - clear) * sunken;
  const [surelyWhole, surelyAfar] = [reachOf(WHOLE_STONE.fine), reachOf(WHOLE_STONE.coarse)];
  const isWithin = (centre: Spot, seam: number, laps: number): boolean => {
    const metres = distanceBetween(centre, eye) + laps;
    return metres < surelyWhole || (metres < surelyAfar && metres < wholeUntil(centre, seam));
  };
  const wholeUntil = (centre: Spot, seam: number): number => {
    const reach = isCoarse(centre, seam) ? WHOLE_STONE.coarse : WHOLE_STONE.fine;
    return reachOf(reach);
  };
  return {
    isWhole: (centre) => isWithin(centre, WHOLE_STONE.seam, 0),
    isAfar: (centre) => !isWithin(centre, WHOLE_STONE.seam - ROOT_LOAD.tile, WHOLE_STONE.laps),
  };
}
