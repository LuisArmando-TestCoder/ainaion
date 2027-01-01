import { add, anyPerpendicular, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Biome } from './biome.ts';
import { surfaceRadius, type Planet } from './planet.ts';

export type GroundKind = 'sand' | 'grass' | 'gravel' | 'rock' | 'snow' | 'wood';

export const GROUND_KINDS: readonly GroundKind[] = ['sand', 'grass', 'gravel', 'rock', 'snow', 'wood'];

export type GroundMix = Readonly<Partial<Record<GroundKind, number>>>;

export const PURE = { sand: { sand: 1 }, grass: { grass: 1 }, gravel: { gravel: 1 }, rock: { rock: 1 }, snow: { snow: 1 }, wood: { wood: 1 } } as const satisfies Record<GroundKind, GroundMix>;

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

export const groundMixOf = ({ sand, meadow, snow, rock, scree }: Biome): GroundMix => ({ sand, grass: meadow, snow, [scree > GRAVEL_SCREE ? 'gravel' : 'rock']: rock });

export function sharesIn(mix: GroundMix): readonly (readonly [GroundKind, number])[] {
  return Object.entries(mix) as unknown as readonly (readonly [GroundKind, number])[];
}

export const mostIn = (mix: GroundMix): GroundKind => sharesIn(mix).reduce((best, share) => (share[1] > best[1] ? share : best))[0];

export const groundKindOf = (biome: Biome): GroundKind => mostIn(groundMixOf(biome));

export function groundFacing(planet: Planet, direction: Vec3): Vec3 {
  const { biome, shape } = planet.recipe;
  const ground = (toward: Vec3): Vec3 => scale(toward, surfaceRadius(planet, toward));
  const east = normalize(anyPerpendicular(direction));
  const north = cross(direction, east);
  const beside = (axis: Vec3, sign: number): Vec3 => ground(normalize(add(direction, scale(axis, (sign * biome.slopeSpan) / shape.radius))));
  return normalize(cross(sub(beside(east, 1), beside(east, -1)), sub(beside(north, 1), beside(north, -1))));
}

export const biomeOnGround = (planet: Planet, direction: Vec3): Biome => planet.biomeAt(scale(direction, surfaceRadius(planet, direction)), groundFacing(planet, direction));

export function groundMixAt(planet: Planet, direction: Vec3): GroundMix {
  return groundMixOf(biomeOnGround(planet, normalize(direction)));
}

export function groundKindAt(planet: Planet, direction: Vec3): GroundKind {
  return mostIn(groundMixAt(planet, direction));
}
