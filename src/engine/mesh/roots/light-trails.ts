/** @central Lays the white flowers that lead through the rift (world/roots/light-flowers.ts) as sods that bear nothing but a flower each, so the drawer of the little flowers draws them as it draws those of the lawns. */
import { lightTufts, type LightTuft } from '../../world/roots/light-flowers.ts';
import type { Stone } from '../../world/roots/lit-ways.ts';
import type { RootPlan } from '../../world/roots/root-plan.ts';
import { laySods, type SodPlot } from '../strewn/sods.ts';

export interface LightFlowers {
  readonly rows: ArrayBuffer;
  readonly plots: readonly SodPlot[];
}

export interface LightTrails {
  readonly flowers: LightFlowers;
  readonly tufts: readonly LightTuft[];
}

const EVERY_SOD = 1;

export function layLightTrails(plan: RootPlan, stone: Stone): LightTrails {
  const tufts = lightTufts(plan, stone);
  const { rows, plots } = laySods(tufts.flatMap(({ flowers }) => flowers.map(({ at, seed }) => ({ at, seed, normal: [0, 1, 0] as const, tall: 1, grows: 1, light: 1 }))), EVERY_SOD);
  return { flowers: { rows, plots }, tufts };
}
