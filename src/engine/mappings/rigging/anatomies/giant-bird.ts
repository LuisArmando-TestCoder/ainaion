/** @central The body of a giant bird on four legs, as the little white giant has it. Lengths are metres for a body of 1.8 m, angles are radians. `looks` lists the joints that turn the head, from the tip to the root: three of the neck do most, and the chest and the hips help only when the neck cannot. `weighs` is how heavy each part is, by the last word of its name. Another bird, older, heavier or stiffer, is another list. */
import type { Catching } from '../balance.ts';
import type { CarriageBuild } from '../carriage.ts';
import type { Springiness } from '../springs.ts';
import type { Hinge } from '../turn-chain.ts';

export interface Anatomy {
  readonly looks: { readonly aside: readonly Hinge[]; readonly up: readonly Hinge[] };
  readonly tilts: Springiness;
  readonly banks: Springiness & { readonly leans: number; readonly bends: number };
  readonly stepsRound: { readonly below: number; readonly from: number; readonly until: number };
  readonly weighs: Readonly<Record<string, number>>;
  readonly carriage: CarriageBuild;
  readonly catching: Catching;
  readonly trips: { readonly above: number; readonly from: number; readonly pitches: number; readonly drops: number; readonly holdsUp: number; readonly heedsFor: number };
  readonly moves: { readonly trunk: number };
}

const evenly = (most: number, rate: number, damping: number): Hinge => ({ least: -most, most, rate, damping });

export const GIANT_BIRD = {
  looks: {
    aside: [evenly(0.5, 11, 0.85), evenly(0.42, 9, 0.85), evenly(0.36, 7.5, 0.85), evenly(0.3, 6.5, 0.85), evenly(0.24, 4.6, 0.8), evenly(0.26, 3.6, 0.8)],
    up: [{ least: -0.35, most: 0.4, rate: 11, damping: 0.85 }, { least: -0.3, most: 0.35, rate: 9, damping: 0.85 }, { least: -0.25, most: 0.25, rate: 7.5, damping: 0.85 }, { least: -0.2, most: 0.2, rate: 6.5, damping: 0.85 }, { least: -0.06, most: 0.07, rate: 4.6, damping: 0.8 }, { least: -0.03, most: 0.03, rate: 3.6, damping: 0.8 }],
  },
  tilts: { rate: 8, damping: 0.8 },
  banks: { rate: 9, damping: 0.8, leans: 0.22, bends: 0.3 },
  stepsRound: { below: 0.6, from: 1.5, until: 0.45 },
  weighs: { hips: 0.17, loin: 0.12, back: 0.12, chest: 0.17, low: 0.05, middle: 0.04, high: 0.04, head: 0.07, upper: 0.03, lower: 0.01, foot: 0.005 },
  carriage: { across: { rate: 7.5, damping: 0.42 }, upward: { rate: 15, damping: 0.62 }, keepsSpeed: 0.5, hardest: 4, farthest: 0.1, holds: 0.8, tipsPerMetre: 1.5 },
  catching: { beyond: 0.02, farthest: 0.24, staysDown: 2 },
  trips: { above: 1.15, from: 2.5, pitches: 0.5, drops: 0.9, holdsUp: 0.35, heedsFor: 4 },
  moves: { trunk: 0.06 },
} as const satisfies Anatomy;
