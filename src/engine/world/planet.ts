import type { FaceSpot } from './cube-sphere.ts';
import { type Biome, biomesOf, type Point } from './biome.ts';
import { createHeightGrid, type HeightGrid } from './height-grid.ts';
import type { PlanetPlan, PlanetRecipe } from './planet-recipe.ts';
import { FIRST_PLANET } from './planets/first-planet.ts';

export interface Planet extends PlanetPlan {
  readonly heights: HeightGrid;
  readonly biomeAt: (p: Point, normal: Point) => Biome;
}

export interface GroundHit {
  readonly radius: number;
}

export function growPlanet(plan: PlanetPlan): Planet {
  const { recipe, seed } = plan;
  const { biomeAt } = biomesOf(recipe);
  return { recipe, seed, heights: createHeightGrid(plan), biomeAt: (p, normal) => biomeAt(p, normal, seed) };
}

export const buildPlanet = (seed: number, recipe: PlanetRecipe = FIRST_PLANET): Planet => growPlanet({ recipe, seed });

export const seaRadiusOf = ({ recipe: { shape, terrain } }: PlanetPlan): number => shape.radius + terrain.seaLevel;

export function surfaceRadius(planet: Planet, direction: Point, spot?: FaceSpot): number {
  return planet.recipe.shape.radius + planet.heights.heightAt(direction, spot);
}

export function groundUnder(planet: Planet, direction: Point, spot?: FaceSpot): GroundHit {
  return { radius: surfaceRadius(planet, direction, spot) };
}

export function solidAt(planet: Planet, point: Point): boolean {
  const { shape } = planet.recipe;
  const radius = Math.hypot(...point);
  if (radius < shape.radius) return true;
  if (radius >= shape.radius + shape.terrainCeiling) return false;
  return radius < surfaceRadius(planet, [point[0] / radius, point[1] / radius, point[2] / radius]);
}
