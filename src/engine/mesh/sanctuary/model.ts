/** @central A whole sanctuary as one mesh, and the shade it casts. The shade is a small volume of the ruin's own frame: red holds stone, green holds the leaves of the tree, so the shade of the tree can fade as the tree lets go. The same tree can also stand alone, on a floor that is not a sanctuary's, and then it holds one petal more, the only one that can come loose. */
import { refrainOnRuin } from '../../world/clues/refrain.ts';
import type { Writing } from '../../world/writing/bare-walls.ts';
import type { FloraBiome } from '../../world/palettes.ts';
import { floraPaintOf, TREE_PAINT } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, levelAt, SANCTUARY, stoneSpans, type SanctuaryPlan, type Span } from '../../world/sanctuary-plan.ts';
import type { Sanctuary } from '../../world/sanctuary-site.ts';
import type { FeltMesh } from '../../mappings/collision/index.ts';
import { bedChores, emberChore } from './beds.ts';
import { createBrush, type SanctuaryMesh } from './brush.ts';
import { laySods, type LaidSods } from '../strewn/sods.ts';
import { pavingOf } from '../../world/sanctuary-paving.ts';
import { feltBark } from './felt-bark.ts';
import { lawnWork } from './lawn.ts';
import { seedlingChore } from './seedling.ts';
import { pourFalls, stoneChores, type Chore } from './stone.ts';
import { cloudsOf, treeChores } from './tree.ts';
import { vineChores } from './vines.ts';

export { SANCTUARY_VERTEX, STUFFS, stuffIn, type SanctuaryMesh } from './brush.ts';

export const SHADE_VOLUME = { across: 256, high: 52, cell: 0.55, lowest: -1, channels: 2, leafDensity: 0.55 } as const;

const SHADE_ROWS_EACH_CHORE = 8;
const NO_LAWN = laySods([], 0);
const LEAST_SHADE = 1;
const LOOSE_DAB = { at: [0, 0, 0], normal: [0, 1, 0], along: [0, 0, 1], wide: 1, tall: 1 } as const;

export interface SanctuaryModel {
  readonly mesh: SanctuaryMesh;
  readonly lawn: LaidSods;
  readonly shade: Uint8Array;
  readonly written: readonly Writing[];
  readonly bark: FeltMesh;
}

export interface SanctuaryWork {
  readonly chores: readonly Chore[];
  readonly finished: () => SanctuaryModel;
}

const felt = (model: Omit<SanctuaryModel, 'bark'>): SanctuaryModel => ({ ...model, bark: feltBark(model.mesh) });

export function sanctuaryWork({ plan, biome }: Pick<Sanctuary, 'plan' | 'biome'>): SanctuaryWork {
  const brush = createBrush();
  const paving = pavingOf(plan);
  const lawn = lawnWork(plan, paving);
  const flora = floraPaintOf(biome);
  const shade = new Uint8Array(SHADE_VOLUME.across ** 2 * SHADE_VOLUME.high * SHADE_VOLUME.channels);
  return {
    chores: [
      ...stoneChores(brush, plan, paving),
      ...treeChores(brush, plan.seed, floorAt(plan, 0), flora),
      seedlingChore(brush, plan, flora),
      ...vineChores(brush, plan, flora),
      ...bedChores(brush, plan, flora),
      ...lawn.chores,
      emberChore(brush, plan),
      () => pourFalls(brush, plan),
      ...shadeChores(shade, plan),
    ],
    finished: () => felt({ mesh: brush.finished(), lawn: lawn.laid(), shade, written: refrainOnRuin(plan) }),
  };
}

export function loneTreeWork(seed: number, biome: FloraBiome): SanctuaryWork {
  const brush = createBrush();
  const shade = new Uint8Array(SHADE_VOLUME.across ** 2 * SHADE_VOLUME.high * SHADE_VOLUME.channels);
  const fillLeaves = leafFiller(shade, seed, 0);
  const { across, cell } = SHADE_VOLUME;
  const reach = Math.ceil(SANCTUARY.heartRadius / cell);
  const shadeRow = (k: number): void => {
    for (let i = across / 2 - reach; i < across / 2 + reach; i++) fillLeaves(i, k);
  };
  return {
    chores: [...treeChores(brush, seed, 0, floraPaintOf(biome)), () => brush.dab(LOOSE_DAB, { colour: TREE_PAINT.lit[0], stuff: 'petal', own: 0.5 }), () => Array.from({ length: 2 * reach }, (_, row) => shadeRow(across / 2 - reach + row)).length],
    finished: () => felt({ mesh: brush.finished(), lawn: NO_LAWN, shade, written: [] }),
  };
}

export function sanctuaryModel(sanctuary: Pick<Sanctuary, 'plan' | 'biome'>): SanctuaryModel {
  const work = sanctuaryWork(sanctuary);
  work.chores.forEach((chore) => chore());
  return work.finished();
}

function leafFiller(texels: Uint8Array, seed: number, base: number): (i: number, k: number) => void {
  const { across, high, cell, lowest, channels, leafDensity } = SHADE_VOLUME;
  const clouds = cloudsOf(seed, base);
  const dice = diceOf(seed, 140);
  return (i, k) => {
    const [x, z] = [(i + 0.5 - across / 2) * cell, (k + 0.5 - across / 2) * cell];
    if (Math.sqrt(x * x + z * z) >= SANCTUARY.heartRadius) return;
    for (let j = 0; j < high; j++) {
      const y = lowest + (j + 0.5) * cell;
      const isLeaf = clouds.some((cloud) => ((x - cloud.at[0]) ** 2 + (z - cloud.at[2]) ** 2) / cloud.wide ** 2 + ((y - cloud.at[1]) / cloud.tall) ** 2 < 1);
      if (isLeaf) texels[(i + across * (j + high * k)) * channels + 1] = 255 * leafDensity * (0.35 + 1.3 * dice());
    }
  };
}

function shadeChores(texels: Uint8Array, plan: SanctuaryPlan): readonly Chore[] {
  const { across, high, cell, lowest, channels } = SHADE_VOLUME;
  const fillLeaves = leafFiller(texels, plan.seed, floorAt(plan, 0));
  const fillStone = (texel: number, plane: number, spans: readonly Span[], base: number): void => {
    for (let j = 0; j < high; j++) {
      const [low, top] = [lowest + j * cell, lowest + (j + 1) * cell];
      const held = spans.reduce((sum, [bottom, above]) => sum + Math.max(0, Math.min(top, base + above) - Math.max(low, base + bottom)), Math.max(0, Math.min(top, base) - low));
      if (held > 0) texels[texel + j * plane] = 255 * Math.min(1, held / cell);
    }
  };
  const fill = (i: number, k: number): void => {
    const [x, z] = [(i + 0.5 - across / 2) * cell, (k + 0.5 - across / 2) * cell];
    const [radius, angle] = [Math.sqrt(x * x + z * z), Math.atan2(z, x)];
    if (radius > plan.floorRadius) return;
    const texel = (i + across * high * k) * channels;
    const thickened = stoneSpans(plan, radius, angle).map(([bottom, top]): Span => [bottom, Math.max(top, bottom + LEAST_SHADE)]);
    fillStone(texel, across * channels, thickened, levelAt(plan, radius, angle));
    fillLeaves(i, k);
  };
  return Array.from({ length: across / SHADE_ROWS_EACH_CHORE }, (_, chore) => () => {
    for (let k = chore * SHADE_ROWS_EACH_CHORE; k < (chore + 1) * SHADE_ROWS_EACH_CHORE; k++) {
      for (let i = 0; i < across; i++) fill(i, k);
    }
  });
}
