/** @central The bare colour of every ground a foot can stand on. The land is painted with it, and whatever the ground throws up when it is struck takes it from here too, so dust over snow is snow; `DUST_SHINES` says how much brighter or darker the loose grains look in the air than lying. Grass gives the earth its turf stands in, which each planet may name for itself. */
import { scale, type Vec3 } from '../math/vec3.ts';
import type { GroundKind } from './ground-kind.ts';
import { TRODDEN_EARTH, type Paint } from './meadow-paint.ts';

export const GROUND_COLOURS = {
  sand: [0.8, 0.6, 0.42],
  gravel: [0.6, 0.58, 0.55],
  rock: [0.56, 0.37, 0.27],
  snow: [0.3, 0.34, 0.42],
  wood: [0.43, 0.32, 0.215],
} as const satisfies Record<Exclude<GroundKind, 'grass'>, Paint>;

export function groundColour(kind: GroundKind, earth: Paint = TRODDEN_EARTH): Paint {
  return kind === 'grass' ? earth : GROUND_COLOURS[kind];
}

export const DUST_SHINES = { sand: 0.45, grass: 0.3, gravel: 0.45, rock: 0.5, snow: 2, wood: 0.5 } as const satisfies Record<GroundKind, number>;

export function dustColour(kind: GroundKind, earth?: Paint): Vec3 {
  return scale(groundColour(kind, earth), DUST_SHINES[kind]);
}
