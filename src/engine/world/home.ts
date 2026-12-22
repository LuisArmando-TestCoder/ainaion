import { normalize, type Vec3 } from '../math/vec3.ts';
import { biomeOnGround } from './ground-kind.ts';
import { nearestWhere, ringAround } from './places.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const HOME = {
  rings: 30,
  ringMetres: 10,
  bearings: 24,
  greenest: 0.92,
  insideMetres: 12,
  driestMargin: 1.5,
} as const;

export interface Pasture {
  readonly meadow: (direction: Vec3) => number;
  readonly dry: (direction: Vec3) => boolean;
}

export function pastureOf(planet: Planet): Pasture {
  return { meadow: (direction) => biomeOnGround(planet, direction).meadow, dry: (direction) => surfaceRadius(planet, direction) > PLANET.radius + TERRAIN.seaLevel + HOME.driestMargin };
}

export function meadowHomeNear(origin: Vec3, pasture: Pasture): Vec3 {
  const grassy = (direction: Vec3): boolean => pasture.dry(direction) && pasture.meadow(direction) >= HOME.greenest;
  const deepInGrass = (direction: Vec3): boolean => grassy(direction) && ringAround(direction, HOME.insideMetres, HOME.bearings).every(grassy);
  return nearestWhere(origin, deepInGrass, HOME.rings, HOME.ringMetres) ?? normalize(origin);
}
