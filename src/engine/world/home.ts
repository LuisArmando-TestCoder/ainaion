import { add, anyPerpendicular, cross, normalize, rotateAround, scale, sub, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { BIOME, PLANET, TERRAIN } from './terrain-params.ts';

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
  const ground = (direction: Vec3): Vec3 => scale(direction, surfaceRadius(planet, direction));
  const meadow = (direction: Vec3): number => {
    const east = normalize(anyPerpendicular(direction));
    const north = cross(direction, east);
    const beside = (axis: Vec3, sign: number): Vec3 => ground(normalize(add(direction, scale(axis, (sign * BIOME.slopeSpan) / PLANET.radius))));
    const normal = normalize(cross(sub(beside(east, 1), beside(east, -1)), sub(beside(north, 1), beside(north, -1))));
    return biomeAt(ground(direction), normal, planet.seed).meadow;
  };
  return { meadow, dry: (direction) => surfaceRadius(planet, direction) > PLANET.radius + TERRAIN.seaLevel + HOME.driestMargin };
}

function ringAround(origin: Vec3, metres: number): Vec3[] {
  const axis = normalize(anyPerpendicular(origin));
  return Array.from({ length: HOME.bearings }, (_, bearing) => {
    const tilt = rotateAround(axis, origin, (2 * Math.PI * bearing) / HOME.bearings);
    return normalize(rotateAround(origin, tilt, metres / PLANET.radius));
  });
}

export function meadowHomeNear(origin: Vec3, pasture: Pasture): Vec3 {
  const from = normalize(origin);
  const grassy = (direction: Vec3): boolean => pasture.dry(direction) && pasture.meadow(direction) >= HOME.greenest;
  const deepInGrass = (direction: Vec3): boolean => grassy(direction) && ringAround(direction, HOME.insideMetres).every(grassy);
  const rings = Array.from({ length: HOME.rings }, (_, ring) => ringAround(from, (ring + 1) * HOME.ringMetres));
  return [from, ...rings.flat()].find(deepInGrass) ?? from;
}
