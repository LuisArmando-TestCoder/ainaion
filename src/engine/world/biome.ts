/** @central What covers the ground of a planet at a point: rock, snow, meadow or sand. `biomesOf` reads it from a recipe; biome.wgsl.ts is its twin on the graphics card. */
import { sandWhenDry } from './meadow-paint.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { mostOf, type PlanetRecipe, reshaped } from './planet-recipe.ts';
import { FIRST_PLANET } from './planets/first-planet.ts';
import { terrainOf } from './terrain.ts';

export type Point = readonly [number, number, number];

export interface Biome {
  readonly rock: number;
  readonly snow: number;
  readonly meadow: number;
  readonly sand: number;
  readonly dry: number;
  readonly scree: number;
  readonly straw: number;
}

const noiseAt = (p: Point, frequency: number, seed: number): number => gradientNoise3(p[0] * frequency, p[1] * frequency, p[2] * frequency, seed);

export interface Biomes {
  readonly coldnessAt: (up: Point, height: number) => number;
  readonly biomeAt: (p: Point, normal: Point, seed: number) => Biome;
}

export function biomesOf({ shape, terrain, biome: B, cover, turf }: PlanetRecipe): Biomes {
  const sandy = sandWhenDry(turf);
  const { dryness } = terrainOf(terrain);
  const coldnessAt = (up: Point, height: number): number => Math.abs(up[1]) + terrain.snowLapse * (height - B.snowReferenceHeight);

  const biomeAt = (p: Point, normal: Point, seed: number): Biome => {
    const radius = Math.hypot(...p);
    const up: Point = [p[0] / radius, p[1] / radius, p[2] / radius];
    const steepness = 1 - (normal[0] * up[0] + normal[1] * up[1] + normal[2] * up[2]);
    const height = radius - shape.radius;
    const striped = mostOf(cover.bare, up, seed);
    const rocky = Math.max(striped, smoothstep(B.rockSteepStart, B.rockSteepEnd, steepness + B.rockNoise * noiseAt(p, B.rockNoiseFrequency, seed + 12)));
    const dry = reshaped(cover.dryness, dryness(up[0] * shape.radius, up[1] * shape.radius, up[2] * shape.radius, seed), up, seed);
    const snowLine = reshaped(cover.cold, coldnessAt(up, height) + B.snowNoise * noiseAt(p, B.snowNoiseFrequency, seed + 14), up, seed);
    const snowy = smoothstep(terrain.snowLatitude, terrain.snowLatitude + B.snowBand, snowLine) * (1 - smoothstep(B.snowSteepStart, B.snowSteepEnd, steepness));
    const edge = B.edgeNoise * (noiseAt(p, B.edgeNoiseFrequency, seed + 17) + B.edgeDetail * noiseAt(p, B.edgeDetailFrequency, seed + 18));
    const green = 1 - smoothstep(B.meadowDryStart, B.meadowDryEnd, dry + edge);
    const tundra = smoothstep(terrain.snowLatitude - B.tundraBand, terrain.snowLatitude - B.tundraGap, snowLine);
    const salt = mostOf(cover.salt, up, seed);
    const bare = (1 - rocky) * (1 - snowy);
    const open = bare * (1 - tundra);
    return {
      rock: salt + (1 - salt) * (rocky + bare * tundra),
      snow: (1 - salt) * (1 - rocky) * snowy,
      meadow: (1 - salt) * open * (green + (1 - green) * (1 - sandy)),
      sand: (1 - salt) * open * (1 - green) * sandy,
      dry,
      scree: smoothstep(terrain.snowLatitude - B.screeBand, terrain.snowLatitude + B.snowBand * 0.5, snowLine),
      straw: 4 * green * (1 - green),
    };
  };

  return { coldnessAt, biomeAt };
}

export const { coldnessAt, biomeAt } = biomesOf(FIRST_PLANET);

export function meadowUnder(eye: Point, seed: number): number {
  const radius = Math.hypot(...eye);
  const up: Point = [eye[0] / radius, eye[1] / radius, eye[2] / radius];
  return biomeAt([up[0] * FIRST_PLANET.shape.radius, up[1] * FIRST_PLANET.shape.radius, up[2] * FIRST_PLANET.shape.radius], up, seed).meadow;
}
