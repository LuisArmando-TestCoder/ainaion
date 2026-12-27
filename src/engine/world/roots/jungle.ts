/** @central Where the jungle of the planetoid grows. It is a cloud forest: mossy giants set apart, dwarfed and bent where the wind comes over the lip of the rift, tree ferns and giant leaves beneath them, and small plants that glow. Clearings open in it, and it ends where the salt begins. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { PlantRoom } from '../plant-spacing.ts';
import type { ClumpRule } from '../placement-rules.ts';
import { gradientNoise3 } from '../noise.ts';
import { intoWall } from './gorge.ts';
import { saltShare } from './salar.ts';
import { ROOT_STONE } from './root-shape.ts';

export type JungleKind = 'umbrella' | 'spire' | 'gnarled' | 'fern' | 'parasol' | 'funnel' | 'spike';

export interface JungleGrowth {
  readonly perSquare: number;
  readonly room: PlantRoom;
  readonly sizes: readonly [number, number];
  readonly seen: number;
  readonly trunk?: number;
  readonly minds?: 'wind';
  readonly clumps?: ClumpRule;
  readonly inClump?: { readonly perSquare: number; readonly tallest: number; readonly leans: number; readonly swaysMore: number };
}

export const JUNGLE: Readonly<Record<JungleKind, JungleGrowth>> = {
  umbrella: { perSquare: 0.006, room: { stem: 2.7, spread: 6.5, from: 6, to: 20 }, sizes: [0.8, 1.35], seen: 420, trunk: 2.2, minds: 'wind' },
  spire: { perSquare: 0.004, room: { stem: 2, spread: 4.5, from: 4, to: 24 }, sizes: [0.85, 1.3], seen: 420, trunk: 1.7, minds: 'wind' },
  gnarled: { perSquare: 0.005, room: { stem: 2.4, spread: 5.5, from: 3, to: 11 }, sizes: [0.6, 1.05], seen: 300, trunk: 2 },
  fern: { perSquare: 0.03, room: { stem: 0.5, spread: 2.3, from: 2.4, to: 5.8 }, sizes: [0.45, 1.0], seen: 130, clumps: { every: 26, across: [5, 11], strips: 70, grows: [-0.05, 0.3], packs: 0.3, seed: 733 }, inClump: { perSquare: 0.5, tallest: 1.55, leans: 1, swaysMore: 1.6 } },
  parasol: { perSquare: 0.045, room: { stem: 0.2, spread: 1.6, from: 0.3, to: 2.3 }, sizes: [0.6, 1.4], seen: 85 },
  funnel: { perSquare: 0.048, room: { stem: 0.15, spread: 0.85, from: 0.1, to: 1.7 }, sizes: [0.5, 1.3], seen: 70 },
  spike: { perSquare: 0.11, room: { stem: 0.1, spread: 0.55, from: 0, to: 1.6 }, sizes: [0.6, 1.3], seen: 60 },
};

export const JUNGLE_KINDS = Object.keys(JUNGLE) as readonly JungleKind[];

export const JUNGLE_LAND = { seed: 61, above: 140, level: 0.86, clearing: { metres: 74, from: -0.34, to: -0.12 }, windReaches: 85, dwarfed: 0.42, keepsFromPath: 6, trunkTall: 6, noise: 1217, thinsToEdge: { over: 80, ragged: 34, patch: 46, lowOver: 14 } } as const;

export function jungleShare(x: number, z: number, isLow = false): number {
  const { clearing: { metres, from, to }, noise, thinsToEdge: { over: tallOver, ragged, patch, lowOver } } = JUNGLE_LAND;
  const over = isLow ? lowOver : tallOver;
  const { min, max } = ROOT_STONE.bounds;
  const fromEdge = Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z) + ragged * gradientNoise3(x / patch, 1.5, z / patch, noise);
  return (1 - smoothstep(0.02, 0.4, saltShare(x, z))) * smoothstep(from, to, gradientNoise3(x / metres, 0.5, z / metres, noise)) * smoothstep(0, over, fromEdge);
}

export const windDwarfs = (x: number, y: number, z: number): number => JUNGLE_LAND.dwarfed + (1 - JUNGLE_LAND.dwarfed) * smoothstep(0, JUNGLE_LAND.windReaches, intoWall(x, y, z));
