import { anyPerpendicular, normalize, rotateAround, type Vec3 } from '../math/vec3.ts';
import { groundKindAt, type GroundKind } from './ground-kind.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const SEARCH = { rings: 110, ringMetres: 12, bearings: 24 } as const;

export function ringAround(origin: Vec3, metres: number, bearings: number = SEARCH.bearings): Vec3[] {
  const axis = normalize(anyPerpendicular(origin));
  return Array.from({ length: bearings }, (_, bearing) => {
    const tilt = rotateAround(axis, origin, (2 * Math.PI * bearing) / bearings);
    return normalize(rotateAround(origin, tilt, metres / PLANET.radius));
  });
}

export function nearestWhere(origin: Vec3, fits: (direction: Vec3) => boolean, rings: number = SEARCH.rings, ringMetres: number = SEARCH.ringMetres): Vec3 | null {
  const from = normalize(origin);
  if (fits(from)) return from;
  for (let ring = 1; ring <= rings; ring++) {
    const found = ringAround(from, ring * ringMetres).find(fits);
    if (found) return found;
  }
  return null;
}

export const PLACES = ['sand', 'grass', 'gravel', 'rock', 'snow', 'water'] as const;
export type Place = (typeof PLACES)[number];

const SHORE_MARGIN = 1.5;

export function waterDepthAt(planet: Planet, direction: Vec3): number {
  return PLANET.radius + TERRAIN.seaLevel - surfaceRadius(planet, direction);
}

export function isPlace(planet: Planet, place: Place, direction: Vec3, swimDepth: number): boolean {
  const depth = waterDepthAt(planet, direction);
  if (place === 'water') return depth > swimDepth;
  return depth < -SHORE_MARGIN && groundKindAt(planet, direction) === (place satisfies GroundKind);
}

export function nearestPlace(planet: Planet, place: Place, origin: Vec3, swimDepth: number): Vec3 | null {
  return nearestWhere(origin, (direction) => isPlace(planet, place, direction, swimDepth));
}
