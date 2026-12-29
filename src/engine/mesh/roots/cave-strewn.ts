/** @central Strews the floor of the rift and the deep caves by the rules in world/roots/rift-floor.ts: the rocks and the plants offer their spots here and claim their room in one sowing, so none of them reaches into another. */
import type { Patient } from '../../math/patience.ts';
import { type Placed, sowBiomePatiently } from '../../world/placement-rules.ts';
import { RIFT_FLOOR } from '../../world/roots/rift-floor.ts';
import type { RootPlan } from '../../world/roots/root-plan.ts';
import { boulderSpots } from './cave-boulders.ts';
import { type CavePlant, plantSpots } from './cave-plants.ts';
import type { RootSolid } from './root-mesh.ts';

export const strewCavesPatiently = (plan: RootPlan, ground: RootSolid): Patient<readonly Placed[]> =>
  sowBiomePatiently(RIFT_FLOOR, (kind) => (kind === 'fallen rock' ? boulderSpots(plan, ground) : plantSpots(kind as CavePlant, plan, ground)));
