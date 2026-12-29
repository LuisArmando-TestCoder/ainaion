/** @central Strews the floor of the rift and the deep caves by the rules in world/roots/rift-floor.ts: the rocks and the plants offer their spots here and claim their room in one sowing, so none of them reaches into another. */
import type { Patient } from '../../math/patience.ts';
import { type Placed, sowBiomePatiently } from '../../world/placement-rules.ts';
import { RIFT_FLOOR } from '../../world/roots/rift-floor.ts';
import type { RootPlan } from '../../world/roots/root-plan.ts';
import { brokenRocks, brokenRockSpots, type RockMesh } from '../strewn/broken-rocks.ts';
import { meshSpots, type Surface } from '../strewn/mesh-spots.ts';
import { standSpots } from '../strewn/plant-stands.ts';
import { CAVE_BOULDERS } from './cave-boulders.ts';
import { CAVE_PLANTS, type CavePlant } from './cave-plants.ts';
import { caveSurroundings } from './cave-spots.ts';

export function strewCavesPatiently(plan: RootPlan, ground: Surface): Patient<readonly Placed[]> {
  const around = caveSurroundings(plan);
  return sowBiomePatiently(RIFT_FLOOR, (kind) => {
    if (kind === 'fallen rock') return brokenRockSpots(CAVE_BOULDERS, meshSpots(ground, around, CAVE_BOULDERS.strewn));
    const plant = CAVE_PLANTS.sown[kind as CavePlant];
    return standSpots(CAVE_PLANTS.stands, plant, meshSpots(ground, around, plant));
  });
}

export const caveBoulders = (strewn: readonly Placed[]): RockMesh => brokenRocks(CAVE_BOULDERS, strewn.filter(({ kind }) => kind === 'fallen rock'));
