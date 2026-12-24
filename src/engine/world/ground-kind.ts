import { add, anyPerpendicular, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { biomeAt, type Biome } from './biome.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { BIOME, PLANET } from './terrain-params.ts';

export type GroundKind = 'sand' | 'grass' | 'gravel' | 'rock' | 'snow' | 'wood';

export const GROUND_KINDS: readonly GroundKind[] = ['sand', 'grass', 'gravel', 'rock', 'snow', 'wood'];

export interface GroundMatter {
  readonly youngMegapascals: number;
  readonly poisson: number;
  readonly cover: number;
  readonly creep: number;
}

export const MATTER: Readonly<Record<GroundKind, GroundMatter>> = {
  sand: { youngMegapascals: 2.25, poisson: 0.5, cover: 1, creep: 1 },
  snow: { youngMegapascals: 0.375, poisson: 0.05, cover: 1, creep: 0.15 },
  grass: { youngMegapascals: 1.25, poisson: 0.35, cover: 0.4, creep: 0 },
  gravel: { youngMegapascals: 20, poisson: 0.3, cover: 1, creep: 0.5 },
  rock: { youngMegapascals: Infinity, poisson: 0, cover: 0, creep: 0 },
  wood: { youngMegapascals: Infinity, poisson: 0, cover: 0, creep: 0 },
};

export const DEEPEST_PRINT = 2.5;

export interface PrintResponse {
  readonly depth: number;
  readonly rim: number;
  readonly creep: number;
}

export function printResponse(kind: GroundKind): PrintResponse {
  const matter = MATTER[kind];
  const softness = MATTER.sand.youngMegapascals / matter.youngMegapascals;
  return { depth: Math.min(DEEPEST_PRINT, softness) * matter.cover, rim: matter.poisson / MATTER.sand.poisson, creep: matter.creep };
}

const GRAVEL_SCREE = 0.5;

export function groundKindOf(biome: Biome): GroundKind {
  const stony: GroundKind = biome.scree > GRAVEL_SCREE ? 'gravel' : 'rock';
  const shares: readonly (readonly [GroundKind, number])[] = [
    ['sand', biome.sand],
    ['grass', biome.meadow],
    ['snow', biome.snow],
    [stony, biome.rock],
  ];
  return shares.reduce((best, share) => (share[1] > best[1] ? share : best))[0];
}

export function biomeOnGround(planet: Planet, direction: Vec3): Biome {
  const ground = (toward: Vec3): Vec3 => scale(toward, surfaceRadius(planet, toward));
  const east = normalize(anyPerpendicular(direction));
  const north = cross(direction, east);
  const beside = (axis: Vec3, sign: number): Vec3 => ground(normalize(add(direction, scale(axis, (sign * BIOME.slopeSpan) / PLANET.radius))));
  const normal = normalize(cross(sub(beside(east, 1), beside(east, -1)), sub(beside(north, 1), beside(north, -1))));
  return biomeAt(ground(direction), normal, planet.seed);
}

export function groundKindAt(planet: Planet, direction: Vec3): GroundKind {
  return groundKindOf(biomeOnGround(planet, normalize(direction)));
}
