/** @central The crystals on the walls of the first caves. cave-life.ts says where each stands and how large it is, as for every plant; here each becomes a cluster of the one crystal system, turned the way its wall faces and lit as the wall is. CAVE_CRYSTALS holds how such a cluster is built and which sorts grow there. */
import type { CavePlant } from '../../world/cave/cave-life.ts';
import type { Spot } from '../../world/cave/cave-plan.ts';
import { clusterFrom, type CrystalCluster } from '../../world/crystal/crystal-cluster.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';

export const CAVE_CRYSTALS = {
  cluster: { lesser: 6, aside: 0.07, leans: [0.3, 0.95], tall: [0.25, 0.72], girth: [0.05, 0.1] },
  sinks: 0.16,
  sorts: ['quartz', 'auraQuartz', 'amethyst', 'flint'],
  seed: 6121,
} as const;

export function crystalsOnWalls(plants: readonly CavePlant[], lightAt: (plant: CavePlant) => Spot): readonly CrystalCluster[] {
  const { cluster, sinks, sorts, seed } = CAVE_CRYSTALS;
  return plants.filter(({ kind }) => kind === 'crystal').map((plant, index): CrystalCluster => {
    const { at, along, size, depth, phase } = plant;
    const foot: Spot = [at[0] - along[0] * sinks * size, at[1] - along[1] * sinks * size, at[2] - along[2] * sinks * size];
    return { crystals: clusterFrom(cluster, { foot, along, size }, diceOf(seed, index)), sort: sorts[Math.floor(phase * sorts.length) % sorts.length]!, room: depth, light: lightAt(plant) };
  });
}
