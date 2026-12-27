/** @central Where the jungle of the planetoid grows. It is a cloud forest: mossy giants set apart, dwarfed and bent where the wind comes over the lip of the rift, tree ferns and giant leaves beneath them, and small plants that glow. Clearings open in it, and it ends where the salt begins. */
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3 } from '../noise.ts';
import { intoWall, saltShare } from './gorge.ts';

export type JungleKind = 'umbrella' | 'spire' | 'gnarled' | 'fern' | 'parasol' | 'funnel' | 'spike';

export interface JungleGrowth {
  readonly perSquare: number;
  readonly apart: number;
  readonly sizes: readonly [number, number];
  readonly seen: number;
  readonly trunk?: number;
  readonly minds?: 'wind';
}

export const JUNGLE: Readonly<Record<JungleKind, JungleGrowth>> = {
  umbrella: { perSquare: 0.006, apart: 11, sizes: [0.8, 1.35], seen: 420, trunk: 2.2, minds: 'wind' },
  spire: { perSquare: 0.004, apart: 9, sizes: [0.85, 1.3], seen: 420, trunk: 1.7, minds: 'wind' },
  gnarled: { perSquare: 0.005, apart: 8, sizes: [0.6, 1.05], seen: 300, trunk: 2 },
  fern: { perSquare: 0.022, apart: 4.2, sizes: [0.65, 1.25], seen: 130 },
  parasol: { perSquare: 0.03, apart: 3, sizes: [0.6, 1.4], seen: 85 },
  funnel: { perSquare: 0.03, apart: 1.6, sizes: [0.5, 1.3], seen: 70 },
  spike: { perSquare: 0.07, apart: 1.1, sizes: [0.6, 1.3], seen: 60 },
};

export const JUNGLE_KINDS = Object.keys(JUNGLE) as readonly JungleKind[];

export const JUNGLE_LAND = { seed: 61, above: 140, level: 0.86, clearing: { metres: 74, from: -0.34, to: -0.12 }, windReaches: 85, dwarfed: 0.42, keepsFromPath: 6, trunkTall: 6, noise: 1217 } as const;

export function jungleShare(x: number, z: number): number {
  const { clearing: { metres, from, to }, noise } = JUNGLE_LAND;
  return (1 - smoothstep(0.02, 0.4, saltShare(x, z))) * smoothstep(from, to, gradientNoise3(x / metres, 0.5, z / metres, noise));
}

export const windDwarfs = (x: number, y: number, z: number): number => JUNGLE_LAND.dwarfed + (1 - JUNGLE_LAND.dwarfed) * smoothstep(0, JUNGLE_LAND.windReaches, intoWall(x, y, z));
