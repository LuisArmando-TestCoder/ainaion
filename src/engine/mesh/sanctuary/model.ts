/** @central A whole sanctuary as one mesh, and the shade it casts. The shade is a small volume of the ruin's own frame: red holds stone, green holds the leaves of the tree, so the shade of the tree can fade as the tree lets go. */
import { floraPaintOf } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, stoneFills, type SanctuaryPlan } from '../../world/sanctuary-plan.ts';
import type { Sanctuary } from '../../world/sanctuary-site.ts';
import { bedChores, emberChore } from './beds.ts';
import { createBrush, type SanctuaryMesh } from './brush.ts';
import { seedlingChore } from './seedling.ts';
import { pourFalls, stoneChores, type Chore } from './stone.ts';
import { cloudsOf, treeChores } from './tree.ts';
import { vineChores } from './vines.ts';

export { SANCTUARY_VERTEX, STUFFS, type SanctuaryMesh } from './brush.ts';

export const SHADE_VOLUME = { across: 96, high: 28, cell: 0.5, lowest: -1, channels: 2, leafDensity: 0.55 } as const;

const SHADE_ROWS_EACH_CHORE = 8;

export interface SanctuaryModel {
  readonly mesh: SanctuaryMesh;
  readonly shade: Uint8Array;
}

export interface SanctuaryWork {
  readonly chores: readonly Chore[];
  readonly finished: () => SanctuaryModel;
}

export function sanctuaryWork({ plan, biome }: Pick<Sanctuary, 'plan' | 'biome'>): SanctuaryWork {
  const brush = createBrush();
  const flora = floraPaintOf(biome);
  const shade = new Uint8Array(SHADE_VOLUME.across ** 2 * SHADE_VOLUME.high * SHADE_VOLUME.channels);
  return {
    chores: [
      ...stoneChores(brush, plan),
      ...treeChores(brush, plan, flora),
      seedlingChore(brush, plan, flora),
      ...vineChores(brush, plan, flora),
      ...bedChores(brush, plan, flora),
      emberChore(brush, plan),
      () => pourFalls(brush, plan),
      ...shadeChores(shade, plan),
    ],
    finished: () => ({ mesh: brush.finished(), shade }),
  };
}

export function sanctuaryModel(sanctuary: Pick<Sanctuary, 'plan' | 'biome'>): SanctuaryModel {
  const work = sanctuaryWork(sanctuary);
  work.chores.forEach((chore) => chore());
  return work.finished();
}

function shadeChores(texels: Uint8Array, plan: SanctuaryPlan): readonly Chore[] {
  const { across, high, cell, lowest, channels, leafDensity } = SHADE_VOLUME;
  const clouds = cloudsOf(plan.seed, floorAt(plan, 0));
  const dice = diceOf(plan.seed, 140);
  const fill = (i: number, j: number, k: number): void => {
    const x = (i + 0.5 - across / 2) * cell;
    const y = lowest + (j + 0.5) * cell;
    const z = (k + 0.5 - across / 2) * cell;
    const at = (i + across * (j + high * k)) * channels;
    if (stoneFills(plan, Math.sqrt(x * x + z * z), Math.atan2(z, x), y)) texels[at] = 255;
    const isLeaf = clouds.some((cloud) => ((x - cloud.at[0]) ** 2 + (z - cloud.at[2]) ** 2) / cloud.wide ** 2 + ((y - cloud.at[1]) / cloud.tall) ** 2 < 1);
    if (isLeaf) texels[at + 1] = 255 * leafDensity * (0.35 + 1.3 * dice());
  };
  return Array.from({ length: across / SHADE_ROWS_EACH_CHORE }, (_, chore) => () => {
    for (let k = chore * SHADE_ROWS_EACH_CHORE; k < (chore + 1) * SHADE_ROWS_EACH_CHORE; k++) {
      for (let j = 0; j < high; j++) for (let i = 0; i < across; i++) fill(i, j, k);
    }
  });
}
