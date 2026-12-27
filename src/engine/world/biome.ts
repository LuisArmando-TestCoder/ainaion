import { gradientNoise3, smoothstep } from './noise.ts';
import { greenedByMount, mountBareAt, warmedByMount } from './mount.ts';
import { saltAt } from './salt-flat.ts';
import { bareAt } from './sierra.ts';
import { dryness } from './terrain.ts';
import { BIOME as B, PLANET, TERRAIN } from './terrain-params.ts';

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

export const coldnessAt = (up: Point, height: number): number => Math.abs(up[1]) + TERRAIN.snowLapse * (height - B.snowReferenceHeight);

export function biomeAt(p: Point, normal: Point, seed: number, hasMount = true): Biome {
  const radius = Math.hypot(...p);
  const up: Point = [p[0] / radius, p[1] / radius, p[2] / radius];
  const steepness = 1 - (normal[0] * up[0] + normal[1] * up[1] + normal[2] * up[2]);
  const height = radius - PLANET.radius;
  const striped = hasMount ? Math.max(bareAt(up, seed), mountBareAt(up, seed)) : bareAt(up, seed);
  const rocky = Math.max(striped, smoothstep(B.rockSteepStart, B.rockSteepEnd, steepness + B.rockNoise * noiseAt(p, B.rockNoiseFrequency, seed + 12)));
  const wildDry = dryness(up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius, seed);
  const dry = hasMount ? greenedByMount(wildDry, up, seed) : wildDry;
  const coldness = coldnessAt(up, height) + B.snowNoise * noiseAt(p, B.snowNoiseFrequency, seed + 14);
  const snowLine = hasMount ? warmedByMount(coldness, up, seed) : coldness;
  const snowy = smoothstep(TERRAIN.snowLatitude, TERRAIN.snowLatitude + B.snowBand, snowLine) * (1 - smoothstep(B.snowSteepStart, B.snowSteepEnd, steepness));
  const edge = B.edgeNoise * (noiseAt(p, B.edgeNoiseFrequency, seed + 17) + B.edgeDetail * noiseAt(p, B.edgeDetailFrequency, seed + 18));
  const green = 1 - smoothstep(B.meadowDryStart, B.meadowDryEnd, dry + edge);
  const tundra = smoothstep(TERRAIN.snowLatitude - B.tundraBand, TERRAIN.snowLatitude - B.tundraGap, snowLine);
  const salt = hasMount ? saltAt(up, seed) : 0;
  const bare = (1 - rocky) * (1 - snowy);
  const open = bare * (1 - tundra);
  return {
    rock: salt + (1 - salt) * (rocky + bare * tundra),
    snow: (1 - salt) * (1 - rocky) * snowy,
    meadow: (1 - salt) * open * green,
    sand: (1 - salt) * open * (1 - green),
    dry,
    scree: smoothstep(TERRAIN.snowLatitude - B.screeBand, TERRAIN.snowLatitude + B.snowBand * 0.5, snowLine),
    straw: 4 * green * (1 - green),
  };
}

export function meadowUnder(eye: Point, seed: number): number {
  const radius = Math.hypot(...eye);
  const up: Point = [eye[0] / radius, eye[1] / radius, eye[2] / radius];
  return biomeAt([up[0] * PLANET.radius, up[1] * PLANET.radius, up[2] * PLANET.radius], up, seed).meadow;
}
