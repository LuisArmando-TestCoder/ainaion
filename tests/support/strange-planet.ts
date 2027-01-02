/** @central A planet that shares nothing with the first one but the engine: larger, dry, light underfoot, with terraces and a great bowl that only its own file knows. If it grows, can be walked on and is drawn as it is walked on, the engine knows no planet by name. */
import { FIRST_NIGHT } from '../../src/engine/world/planets/first-planet.ts';
import { SUNNY_MEADOW } from '../../src/engine/world/meadow-paint.ts';
import { dot, normalize, type Vec3 } from '../../src/engine/math/vec3.ts';
import { smoothstep } from '../../src/engine/world/noise.ts';
import type { BiomeRules, PlacedOn } from '../../src/engine/world/placement-rules.ts';
import { type PlanetRecipe, type Reading, type Reshape, twin } from '../../src/engine/world/planet-recipe.ts';
import { BIOME, PLANET, TERRAIN } from '../../src/engine/world/terrain-params.ts';

const BOWL = { middle: normalize([0.3, 0.8, -0.5]), from: 0.98, whole: 0.995, floor: -9 } as const;
const TERRACE = { rises: 4, steepFrom: 0.7 } as const;

const TERRACES: Reshape = twin('terraced', (height) => {
  const step = Math.floor(height / TERRACE.rises);
  return (step + smoothstep(TERRACE.steepFrom, 1, height / TERRACE.rises - step)) * TERRACE.rises;
}, () => `
fn terraced(height: f32, up: vec3f) -> f32 {
  let step = floor(height / ${TERRACE.rises.toFixed(1)});
  return (step + smoothstep(${TERRACE.steepFrom}, 1.0, height / ${TERRACE.rises.toFixed(1)} - step)) * ${TERRACE.rises.toFixed(1)};
}`);

const bowlShare = (up: Vec3): number => smoothstep(BOWL.from, BOWL.whole, dot(up, BOWL.middle));

const bowlWgsl = (): string => `
fn bowlShare(up: vec3f) -> f32 {
  return smoothstep(${BOWL.from}, ${BOWL.whole}, dot(up, vec3f(${BOWL.middle.join(', ')})));
}
fn intoBowl(height: f32, up: vec3f) -> f32 {
  return mix(height, ${BOWL.floor.toFixed(1)}, bowlShare(up));
}`;

const GREAT_BOWL: Reshape = twin('intoBowl', (height, up) => height + (BOWL.floor - height) * bowlShare(up), bowlWgsl);
const BOWL_SALT: Reading = twin('bowlShare', bowlShare, bowlWgsl);

const isDry = ({ wet }: PlacedOn): boolean => wet < 0.5;
const isLevel = ({ slope }: PlacedOn): boolean => slope < 0.4;

export const STRANGE_BIOMES = {
  grove: {
    borders: ['steppe'],
    elements: {
      spire: { room: { stem: 0.8, spread: 5, from: 5, to: 14 }, suits: [isDry, isLevel], keepsFrom: { spire: 2, boulder: 1 } },
      boulder: { room: { stem: 1.5, spread: 1.5, from: 0, to: 2 }, suits: [isLevel] },
      vine: { room: { stem: 0.05, spread: 0.6, from: 0, to: 6 }, suits: [], touches: ['spire'], needs: { kind: 'spire', within: 1.2 } },
      flower: { room: { stem: 0.02, spread: 0.2, from: 0, to: 0.5 }, suits: [isDry] },
    },
  },
  steppe: { borders: ['grove'], elements: { tussock: { room: { stem: 0.1, spread: 0.4, from: 0, to: 0.6 }, suits: [] } } },
} as const satisfies Readonly<Record<string, BiomeRules>>;

export const STRANGE: PlanetRecipe = {
  name: 'strange planet',
  shape: { ...PLANET, radius: 900, chunksPerFace: 8 },
  terrain: { ...TERRAIN, seaLevel: -500, craterChance: 0.4, mountainAmplitude: 18, moistureNoise: 0.3 },
  biome: BIOME,
  landforms: [TERRACES, GREAT_BOWL],
  cover: { bare: [], dryness: [], cold: [], salt: [BOWL_SALT] },
  meadow: { ...SUNNY_MEADOW, shade: [0.31, 0.07, 0.42], blades: { ...SUNNY_MEADOW.blades, glow: [0.13, 0.37, 0.93] } },
  growsOverSea: 0.75,
  night: FIRST_NIGHT,
  sunlight: [1, 0.7, 0.5],
  mechanics: { gravity: 3.7 },
  places: () => ({}),
  hasGardens: false,
  biomes: STRANGE_BIOMES,
};

export const IN_THE_BOWL: Vec3 = BOWL.middle;
export const BOWL_FLOOR = BOWL.floor;
