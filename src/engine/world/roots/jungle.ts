/** @central Where the jungle of the planetoid grows. It is a cloud forest: mossy giants set apart, dwarfed and bent where the wind comes over the lip of the rift, tree ferns and giant leaves beneath them, and small plants that glow. The tree ferns are its palms: they stand as firm as the giants, and a `stem` stops the feet as a trunk does, while what `yields` bends aside. Clearings open in it, and toward the salt each kind stops where its `fromSalt` says, the giants first and the low rosettes last, for that ground is dry and bitter. */
import { smoothstep } from '../../math/smoothstep.ts';
import type { Yielding } from '../plant-bending.ts';
import type { PlantRoom } from '../plant-spacing.ts';
import type { ClumpRule } from '../placement-rules.ts';
import { gradientNoise3 } from '../noise.ts';
import { intoWall } from './gorge.ts';
import { SALT_FRINGE } from '../salt-fringe.ts';
import { SALAR, saltInland } from './salar.ts';
import type { GiantKind } from './jungle-trees.ts';
import type { Spot } from './root-plan.ts';
import { ROOT_STONE } from './root-shape.ts';

export type JungleKind = GiantKind | 'fern' | 'parasol' | 'funnel' | 'spike';

export interface JungleGrowth extends Yielding {
  readonly perSquare: number;
  readonly room: PlantRoom;
  readonly sizes: readonly [number, number];
  readonly seen: number;
  readonly fromSalt: readonly [number, number];
  readonly trunk?: number;
  readonly stem?: number;
  readonly minds?: 'wind';
  readonly clumps?: ClumpRule;
  readonly inClump?: { readonly perSquare: number; readonly tallest: number; readonly leans: number; readonly swaysMore: number };
}

export const JUNGLE: Readonly<Record<JungleKind, JungleGrowth>> = {
  umbrella: { perSquare: 0.0014, room: { stem: 7, spread: 15, from: 30, to: 90 }, sizes: [0.7, 1.15], seen: 1100, fromSalt: [54, 90], yields: false, trunk: 8, minds: 'wind' },
  spire: { perSquare: 0.0009, room: { stem: 6, spread: 10, from: 38, to: 125 }, sizes: [0.7, 1.1], seen: 1100, fromSalt: [60, 90], yields: false, trunk: 7, minds: 'wind' },
  gnarled: { perSquare: 0.0014, room: { stem: 6, spread: 11, from: 14, to: 40 }, sizes: [0.55, 1.05], seen: 700, fromSalt: [24, 78], yields: false, trunk: 7 },
  fern: { perSquare: 0.03, room: { stem: 0.5, spread: 2.3, from: 2.4, to: 5.8 }, sizes: [0.45, 1.0], seen: 130, fromSalt: [28, 68], yields: false, stem: 0.24, clumps: { every: 26, across: [5, 11], strips: 70, grows: [-0.05, 0.3], packs: 0.3, seed: 733 }, inClump: { perSquare: 0.5, tallest: 1.55, leans: 1, swaysMore: 1.6 } },
  parasol: { perSquare: 0.045, room: { stem: 0.2, spread: 1.6, from: 0.3, to: 2.3 }, sizes: [0.6, 1.4], seen: 85, fromSalt: [20, 58], yields: true },
  funnel: { perSquare: 0.048, room: { stem: 0.15, spread: 0.85, from: 0.1, to: 1.7 }, sizes: [0.5, 1.3], seen: 70, fromSalt: [12, 50], yields: true },
  spike: { perSquare: 0.11, room: { stem: 0.1, spread: 0.55, from: 0, to: 1.6 }, sizes: [0.6, 1.3], seen: 60, fromSalt: [6, 42], yields: true },
};

export const JUNGLE_KINDS = Object.keys(JUNGLE) as readonly JungleKind[];

export const JUNGLE_LAND = { seed: 61, above: 140, level: 0.86, clearing: { metres: 74, from: -0.34, to: -0.12 }, windReaches: 85, dwarfed: 0.42, keepsFromPath: 6, trunkTall: 8, rootsReach: 22, dropsUnder: 3, hangsUnder: 9, noise: 1217, thinsToEdge: { over: 80, ragged: 34, patch: 46, flora: { trees: 150, plants: 14 }, youngest: 0.42 } } as const;

export function offSalt(x: number, z: number, [from, to]: readonly [number, number]): number {
  const inland = saltInland(x, z);
  if (inland <= SALT_FRINGE.barren) return 0;
  const { by, metres, noise } = SALT_FRINGE.frays;
  return smoothstep(from, to, inland + by * gradientNoise3(x / metres, 2.5, z / metres, noise) * (1 - inland / SALAR.fringe));
}

export function jungleShare(x: number, z: number, over: number = JUNGLE_LAND.thinsToEdge.flora.plants, fromSalt: readonly [number, number] = JUNGLE.umbrella.fromSalt): number {
  const { clearing: { metres, from, to }, noise, thinsToEdge: { ragged, patch } } = JUNGLE_LAND;
  const { min, max } = ROOT_STONE.bounds;
  const fromEdge = Math.min(x - min[0], max[0] - x, z - min[2], max[2] - z) + ragged * gradientNoise3(x / patch, 1.5, z / patch, noise);
  return offSalt(x, z, fromSalt) * smoothstep(from, to, gradientNoise3(x / metres, 0.5, z / metres, noise)) * smoothstep(0, over, fromEdge);
}

export const windDwarfs = (x: number, y: number, z: number): number => JUNGLE_LAND.dwarfed + (1 - JUNGLE_LAND.dwarfed) * smoothstep(0, JUNGLE_LAND.windReaches, intoWall(x, y, z));

export const GROUND_SAMPLES = { turns: 8, rings: [0.42, 1] } as const;

export function groundRound([x, y, z]: Spot, metres: number, groundAt: (x: number, y: number, z: number) => number): readonly number[] {
  return GROUND_SAMPLES.rings.flatMap((ring) => Array.from({ length: GROUND_SAMPLES.turns }, (_, index) => {
    const turn = (index / GROUND_SAMPLES.turns) * 2 * Math.PI;
    return Math.max(groundAt(x + Math.cos(turn) * metres * ring, y, z + Math.sin(turn) * metres * ring) - y, -JUNGLE_LAND.hangsUnder);
  }));
}

export const holdsGiant = (lies: readonly number[]): boolean => lies.slice(0, GROUND_SAMPLES.turns).every((metres) => Math.abs(metres) < JUNGLE_LAND.dropsUnder);
