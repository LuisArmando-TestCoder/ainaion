/** @central The shining red butterflies that keep to the paths through the green. Each one owns a short stretch of a path, given as BUTTERFLIES.knots points on the ground, and flies up and down it for ever; the shader works out where it is from the time alone, so nothing is simulated. They gather in loose flocks where a slow noise is high. */
import { scale, type Vec3 } from '../math/vec3.ts';
import { biomeAt } from './biome.ts';
import { gradientNoise3, hash3 } from './noise.ts';
import type { Path } from './paths.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { PLANET } from './terrain-params.ts';

export const BUTTERFLIES = {
  knots: 6,
  most: 4096,
  everySteps: 1,
  onEachStep: 3,
  flockMetres: 26,
  flockFrom: -0.25,
  greenest: 0.7,
  halfLength: 0.1,
  wingSpan: 0.15,
  leastAngle: 0.0024,
  lowest: 0.45,
  highest: 1.9,
  bob: 0.22,
  sway: 0.95,
  laps: 0.34,
  flapsPerSecond: 3.6,
  startledWithin: 1.7,
  fadeStart: 60,
  fadeEnd: 85,
  glowsByDay: 3.4,
  glowsByNight: 1.5,
  salt: 250,
} as const;

export const BUTTERFLY_FLOATS = BUTTERFLIES.knots * 4;

const unitOf = (hash: number): number => (hash >>> 8) / 0x1000000;

export function butterfliesOver(paths: readonly Path[], planet: Planet): Float32Array<ArrayBuffer> {
  const { knots, most, everySteps, onEachStep, flockMetres, flockFrom, greenest, salt } = BUTTERFLIES;
  const across = PLANET.radius / flockMetres;
  const isGreen = (up: Vec3): boolean => biomeAt(scale(up, surfaceRadius(planet, up)), up, planet.seed).meadow > greenest;
  const flocks = (up: Vec3): boolean => gradientNoise3(up[0] * across, up[1] * across, up[2] * across, planet.seed + salt) > flockFrom;
  const packed = paths.flatMap(({ points }, path) =>
    points.flatMap((middle, step) => {
      if (step % everySteps !== 0 || step + knots > points.length || !flocks(middle)) return [];
      const stretch = points.slice(step, step + knots);
      if (!isGreen(stretch[0]!) || !isGreen(stretch.at(-1)!)) return [];
      const ground = stretch.map((up) => scale(up, surfaceRadius(planet, up)));
      return Array.from({ length: onEachStep }, (_, each) => ground.flatMap((point, knot) => [...point, unitOf(hash3(path, step, each * knots + knot, planet.seed + salt + 1))])).flat();
    }),
  );
  return new Float32Array(packed.slice(0, most * BUTTERFLY_FLOATS));
}
