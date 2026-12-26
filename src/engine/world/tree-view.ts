/** @central Where one arrives to see the tree of light: far enough that the whole crown stands in the picture, on dry snow, and as far as can be from any garden, so that nothing else shines nearby. */
import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import { gardenSites } from './garden-sites.ts';
import type { TreeSite } from './glow-tree.ts';
import { biomeOnGround } from './ground-kind.ts';
import { ringAround } from './rings.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const TREE_VIEW = { metres: 190, lookUp: 0.4, snowiest: 0.9, driestMargin: 1.5 } as const;

export function treeViewOn(planet: Planet, { up }: TreeSite): Vec3 {
  const gardens = gardenSites(planet.seed).map(({ centre }) => normalize(centre));
  const alone = (place: Vec3): number => Math.min(...gardens.map((garden) => distanceBetween(garden, place)));
  const isDry = (place: Vec3): boolean => surfaceRadius(planet, place) > PLANET.radius + TERRAIN.seaLevel + TREE_VIEW.driestMargin;
  const isSnowy = (place: Vec3): boolean => biomeOnGround(planet, place).snow >= TREE_VIEW.snowiest;
  const ring = ringAround(up, TREE_VIEW.metres);
  const dry = ring.filter(isDry);
  const snowy = dry.filter(isSnowy);
  const choices = [snowy, dry, ring].find((places) => places.length > 0)!;
  return choices.reduce((best, place) => (alone(place) > alone(best) ? place : best));
}
