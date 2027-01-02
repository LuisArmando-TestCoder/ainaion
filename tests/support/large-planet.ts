/** @central A planet too large to keep whole, for an engine that must draw it in tiles: eleven times as wide as the first one, dry, with ranges to be seen from far away, a level flat of salt, and an opening in the ground through which something else may be shown. */
import { FIRST_NIGHT } from '../../src/engine/world/planets/first-planet.ts';
import { SUNNY_MEADOW } from '../../src/engine/world/meadow-paint.ts';
import { cross, distanceBetween, dot, normalize, type Vec3 } from '../../src/engine/math/vec3.ts';
import { smoothstep } from '../../src/engine/world/noise.ts';
import { type PlanetRecipe, type Reading, type Reshape, twin } from '../../src/engine/world/planet-recipe.ts';
import { BIOME, PLANET, TERRAIN } from '../../src/engine/world/terrain-params.ts';

const RADIUS = 4767;
const FLAT = { middle: normalize([0.62, 0.55, 0.56]), level: 6, whole: 260, ends: 420 } as const;
const HOLE = { across: 45, along: 90 } as const;
const ACROSS = normalize(cross(FLAT.middle, [0, 1, 0]));
const ALONG = cross(FLAT.middle, ACROSS);

const written = (v: Vec3): string => `vec3f(${v.join(', ')})`;
const flatShare = (up: Vec3): number => 1 - smoothstep(FLAT.whole, FLAT.ends, distanceBetween(up, FLAT.middle) * RADIUS);
const flatWgsl = (): string => `
fn flatShare(up: vec3f) -> f32 {
  return 1.0 - smoothstep(${FLAT.whole.toFixed(1)}, ${FLAT.ends.toFixed(1)}, length(up - ${written(FLAT.middle)}) * ${RADIUS.toFixed(1)});
}
fn ontoFlat(height: f32, up: vec3f) -> f32 {
  return mix(height, ${FLAT.level.toFixed(1)}, flatShare(up));
}`;

const LEVEL: Reshape = twin('ontoFlat', (height, up) => height + (FLAT.level - height) * flatShare(up), flatWgsl);
const SALT: Reading = twin('flatShare', flatShare, flatWgsl);
const OPENING: Reading = twin('openHere', (up) => Number(dot(up, FLAT.middle) > 0 && Math.abs(dot(up, ACROSS)) * RADIUS < HOLE.across && Math.abs(dot(up, ALONG)) * RADIUS < HOLE.along), () => `
fn openHere(up: vec3f) -> f32 {
  let isIn = dot(up, ${written(FLAT.middle)}) > 0.0 && abs(dot(up, ${written(ACROSS)})) * ${RADIUS.toFixed(1)} < ${HOLE.across.toFixed(1)} && abs(dot(up, ${written(ALONG)})) * ${RADIUS.toFixed(1)} < ${HOLE.along.toFixed(1)};
  return select(0.0, 1.0, isIn);
}`);

export const LARGE: PlanetRecipe = {
  name: 'large planet',
  shape: { ...PLANET, radius: RADIUS, chunksPerFace: 128 },
  terrain: { ...TERRAIN, seaLevel: -500, mountainAmplitude: 55, moistureNoise: 0.5 },
  biome: BIOME,
  landforms: [LEVEL],
  cover: { bare: [], dryness: [], cold: [], salt: [SALT] },
  meadow: SUNNY_MEADOW,
  growsOverSea: 0.25,
  night: FIRST_NIGHT,
  sunlight: [1, 0.96, 0.9],
  mechanics: { gravity: 7 },
  hasGardens: false,
  places: () => ({}),
  openings: [OPENING],
};

export const ON_THE_FLAT: Vec3 = FLAT.middle;
export const ALONG_THE_FLAT: Vec3 = ALONG;
export const FLAT_LEVEL = FLAT.level;
export const HOLE_EDGE = HOLE.along;
