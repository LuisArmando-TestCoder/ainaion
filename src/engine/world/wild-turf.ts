/** @central The grass of every ground that is no meadow: of sand, of snow and of level rock, which is also the ground of the tundra and of the sierra. It is the very grass of the meadows, by the same shader, silk and light; only its colour and its height are the ground's own, and WILD_TURF names them: rust and amber in the sand, frost on the snow, dry mountain gold on the rock, and on the coloured ranges the stripe that a blade stands on. Slow noises gather it into wide patches with a soft, ragged edge, so that in every biome there is grass to stand in and still open sand, snow and stone between. `gathers` says from which height of the noise it starts and where it is full. The finest strands of the meadows are left out here. Steep rock, the wet edge of the sea, the mirror of the salt flat, the cracked mud beside it and the wet stones of a river stay bare. That share is the `kept` of a biome; the baked ground leaves it out of its four shares, so what they lack to a whole is ground that stays bare. `wildTurfAt` answers which share of the ground is such grass, and `wildTurfOn` is its twin in the shaders; whoever paints the ground moves that share from its own biome to the meadow, so everything that holds for a meadow holds there too. `layeredNoise` adds its noises in a loop, because every written call of a noise lengthens the program that sows the blades, and a program that is too long is lost on some graphics cards. `sandGrassAt` is how thick the grass of the sand stands, which the paths ask to find their way. */
import type { Vec3 } from '../math/vec3.ts';
import type { Biome } from './biome.ts';
import type { Paint } from './meadow-paint.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { mostOf, type PlanetRecipe, type Reading } from './planet-recipe.ts';

export const WILD_GROUNDS = ['sand', 'snow', 'rock'] as const;

export type WildGround = (typeof WILD_GROUNDS)[number];

type Rise = readonly [from: number, full: number];

export interface WildGrass {
  readonly gathers: Rise;
  readonly tall: number;
  readonly shade: Paint;
  readonly sunny: Paint;
}

export const WILD_TURF = {
  sand: { gathers: [-0.2, -0.05], tall: 1.4, shade: [0.36, 0.15, 0.06], sunny: [0.6, 0.31, 0.115] },
  snow: { gathers: [-0.16, 0], tall: 1, shade: [0.15, 0.27, 0.42], sunny: [0.36, 0.5, 0.7] },
  rock: { gathers: [-0.3, -0.12], tall: 1.15, shade: [0.2, 0.16, 0.055], sunny: [0.42, 0.33, 0.11] },
} as const satisfies Readonly<Record<WildGround, WildGrass>>;

export const WILD_GROWS = { onRockUntil: [0.18, 0.34], overSea: [0.5, 1.5], paintMetres: 11, finerMetres: 1.7, wearsStripes: 0.72 } as const;

export const GATHERING = {
  regionMetres: 130,
  regionWeight: 0.5,
  patchMetres: 30,
  fringeMetres: 5,
  fringeWeight: 0.3,
  salt: 240,
  thickOnSand: [0.06, 0.17],
} as const;

export interface WildPlace {
  readonly up: Vec3;
  readonly steepness: number;
  readonly height: number;
}

export function gatheredAt(up: Vec3, seed: number, radius: number): number {
  const { regionMetres, regionWeight, patchMetres, fringeMetres, fringeWeight, salt } = GATHERING;
  const noiseOver = (metres: number, layer: number): number => {
    const across = radius / metres;
    return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt + layer);
  };
  return noiseOver(patchMetres, 0) + regionWeight * noiseOver(regionMetres, 1) + fringeWeight * noiseOver(fringeMetres, 2);
}

export const sandGrassAt = (up: Vec3, seed: number, radius: number): number => smoothstep(...GATHERING.thickOnSand, gatheredAt(up, seed, radius));

const keptBare = ({ cover, stripes }: PlanetRecipe): readonly Reading[] => [...cover.salt, ...(stripes ? [] : cover.bare)];

export function wildTurfAt(recipe: PlanetRecipe, { sand, snow, rock }: Biome, { up, steepness, height }: WildPlace, seed: number): Readonly<Record<WildGround, number>> {
  const { terrain, shape } = recipe;
  const gathered = gatheredAt(up, seed, shape.radius);
  const shore = smoothstep(...WILD_GROWS.overSea, height - terrain.seaLevel);
  const level = 1 - smoothstep(...WILD_GROWS.onRockUntil, steepness);
  const grown = (ground: WildGround, share: number): number => {
    const [from, full]: Rise = WILD_TURF[ground].gathers;
    return share * shore * smoothstep(from, full, gathered);
  };
  return { sand: grown('sand', sand), snow: grown('snow', snow), rock: grown('rock', Math.max(rock - mostOf(keptBare(recipe), up, seed), 0) * level) };
}

const f = (value: number): string => value.toFixed(6);
const paint = (colour: Paint): string => `vec3f(${colour.map(f).join(', ')})`;
const layersOf = (at: string, salt: number, layers: readonly (readonly [metres: number, weight: number])[]): string => {
  const [across, weights] = [layers.map(([metres]) => f(1 / metres)), layers.map(([, weight]) => f(weight))].map((values) => [...values, '0.0', '0.0'].slice(0, 3).join(', '));
  return `layeredNoise(${at}, vec3f(${across}), vec3f(${weights}), SEED + ${salt}u)`;
};
const grown = (ground: WildGround): string => `smoothstep(${WILD_TURF[ground].gathers.map(f).join(', ')}, gathered)`;
const together = (each: (ground: WildGround, axis: string) => string): string => WILD_GROUNDS.map((ground, index) => each(ground, `wild.${'xyz'[index]}`)).join(' + ');

export const WILD_TURF_WGSL = `
fn layeredNoise(p: vec3f, across: vec3f, weights: vec3f, salt: u32) -> f32 {
  var sum = 0.0;
  for (var layer = 0u; layer < 3u; layer++) {
    if (weights[layer] > 0.0) {
      sum += weights[layer] * gradientNoise3(p * across[layer], salt + layer);
    }
  }
  return sum;
}

fn wildTurfOn(up: vec3f, rock: f32, snow: f32, sand: f32, steepness: f32, height: f32) -> vec3f {
  let shore = smoothstep(${WILD_GROWS.overSea.map(f).join(', ')}, height - SEA_LEVEL);
  if ((rock + snow + sand) * shore < 0.01) {
    return vec3f(0.0);
  }
  let level = 1.0 - smoothstep(${WILD_GROWS.onRockUntil.map(f).join(', ')}, steepness);
  let gathered = ${layersOf('up * PLANET_RADIUS', GATHERING.salt, [[GATHERING.patchMetres, 1], [GATHERING.regionMetres, GATHERING.regionWeight], [GATHERING.fringeMetres, GATHERING.fringeWeight]])};
  return vec3f(sand, snow, max(rock, 0.0) * level) * vec3f(${WILD_GROUNDS.map(grown).join(', ')}) * shore;
}

fn wildShare(wild: vec3f) -> f32 {
  return wild.x + wild.y + wild.z;
}

fn wildTallness(wild: vec3f, turf: f32) -> f32 {
  return 1.0 + (${together((ground, share) => `${share} * ${f(WILD_TURF[ground].tall - 1)}`)}) / max(turf, 1e-3);
}

fn turfColor(p: vec3f, biome: Biome, wild: vec3f, turf: f32, stripes: vec4f, grown: Growth) -> vec3f {
  let share = clamp(wildShare(wild) / max(turf, 1e-3), 0.0, 1.0);
  var green = vec3f(0.0);
  if (share < 1.0) {
    green = meadowGrown(p, biome, grown);
  }
  if (share <= 0.0) {
    return green;
  }
  let patches = smoothstep(-0.35, 0.45, ${layersOf('p', 15, [[WILD_GROWS.paintMetres, 1], [WILD_GROWS.finerMetres, 0.4]])});
  let own = (${together((ground, axis) => `${axis} * mix(${paint(WILD_TURF[ground].shade)}, ${paint(WILD_TURF[ground].sunny)}, patches)`)}) / wildShare(wild);
  return mix(green, mix(own, stripes.rgb, stripes.a * ${f(WILD_GROWS.wearsStripes)}), share);
}
`;
