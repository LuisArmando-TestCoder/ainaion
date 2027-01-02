/** @central Sets of solid things that one pass scatters and draws together: each kind is a list of painted lofts, how it moves, how far off it is drawn, from where on a plainer shape will do and along which of its axes each one may be longer than the next. SOLIDS holds how every solid moves, glows and shines, whatever set it is in. */
import type { Vec3 } from '../math/vec3.ts';
import { lampLight } from './lamp-light.ts';
import type { SolidLight } from './lamp-lights.ts';
import type { GardenPart } from './garden-part.ts';

export const MOTIONS = ['still', 'bob', 'float', 'sway'] as const;
export type Motion = (typeof MOTIONS)[number];

export interface Stretch {
  readonly along: Vec3;
  readonly longest: number;
}

export interface SolidKind {
  readonly parts: readonly GardenPart[];
  readonly motion: Motion;
  readonly reachMetres: number;
  readonly light?: SolidLight;
  readonly stretches?: Stretch;
  readonly plainFromMetres?: number;
}

export type SolidSet<Kind extends string = string> = Readonly<Record<Kind, SolidKind>>;

export const SOLID_FLOATS = 16;
export const SOLIDS_EACH = 1024;

export const SOLIDS = {
  bobMetres: 0.03,
  bobSeconds: 3.4,
  stem: { gives: 0.03, limber: 1 },
  blade: 0.02,
  glow: lampLight(9),
  glowFollowsPalette: 0.35,
  glowsBelowSun: 0.16,
  fullGlowBelowSun: -0.02,
  shine: 0.05,
  shineSharpness: 28,
  fadesOver: 0.15,
  stoneWrap: 0.4,
  stoneDarkAtFoot: 0.6,
  stoneFootMetres: 1.5,
  stoneTones: [0.88, 1.12],
} as const;
