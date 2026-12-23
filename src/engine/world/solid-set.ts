/** @central Sets of solid things that one pass scatters and draws together: each kind is a list of painted lofts, how it moves and how far off it is drawn. SOLIDS holds how every solid moves, glows and shines, whatever set it is in. */
import { lampLight } from './lamp-light.ts';
import type { GardenPart } from './garden-part.ts';

export const MOTIONS = ['still', 'bob', 'float', 'sway'] as const;
export type Motion = (typeof MOTIONS)[number];

export interface SolidKind {
  readonly parts: readonly GardenPart[];
  readonly motion: Motion;
  readonly reachMetres: number;
}

export type SolidSet<Kind extends string = string> = Readonly<Record<Kind, SolidKind>>;

export const SOLID_FLOATS = 12;
export const SOLIDS_EACH = 1024;

export const SOLIDS = {
  bobMetres: 0.03,
  bobSeconds: 3.4,
  swayPerMetre: 0.011,
  swaySeconds: 4.2,
  glow: lampLight(9),
  glowFollowsPalette: 0.35,
  glowsBelowSun: 0.16,
  fullGlowBelowSun: -0.02,
  shine: 0.05,
  shineSharpness: 28,
  fadesOver: 0.15,
} as const;

export const isAddedLight = (kind: SolidKind): boolean => kind.parts.every((part) => part.matter === 'pool');
