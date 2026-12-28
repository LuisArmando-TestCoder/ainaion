import type { PlanetPlan } from '../world/planet-recipe.ts';
import { isTiled } from '../world/ground-tiles.ts';
import { worldWgsl } from '../world/world.wgsl.ts';
import { BAKE_WORKGROUP, pointToBakeWgsl, todoWgsl } from './height-bake.ts';
import { biomeWgsl, broadNormalWgsl } from './shaders/biome.wgsl.ts';
import { cubeSphereWgsl, terrainFieldWgsl } from './shaders/terrain-field.wgsl.ts';

export const SURFACE_WORDS = 2;
export const TONE_WGSL = `
fn surfaceTone(p: vec3f) -> f32 {
  return 0.5 + 0.5 * gradientNoise3(p * 0.07, SEED + 13u);
}
`;

export function surfaceBakeWgsl(plan: PlanetPlan): string {
  const tiled = isTiled(plan.recipe.shape);
  const point = tiled ? 'point' : 'index';
  return `
${worldWgsl(plan.recipe)}
const SEED: u32 = ${plan.seed >>> 0}u;
${cubeSphereWgsl(plan.recipe.shape)}
@group(0) @binding(0) var<storage, read> heights: array<f32>;
@group(0) @binding(1) var<storage, read_write> surface: array<u32>;
${todoWgsl(plan, 2)}${terrainFieldWgsl(plan)}
${biomeWgsl(plan)}
${broadNormalWgsl(plan.recipe)}
${TONE_WGSL}

@compute @workgroup_size(${BAKE_WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
${pointToBakeWgsl(plan)}
  let i = f32(local % HEIGHT_SIDE) - 1.0;
  let j = f32(local / HEIGHT_SIDE) - 1.0;
  let p = gridDirection(chunk, i, j) * (PLANET_RADIUS + heights[${tiled ? 'HEIGHTS_FROM + point' : 'index'}]);
  let biome = biomeAt(p, broadNormal(p));
  surface[${point} * ${SURFACE_WORDS}u] = pack4x8unorm(vec4f(biome.rock - biome.kept, biome.snow, biome.meadow, biome.sand));
  surface[${point} * ${SURFACE_WORDS}u + 1u] = pack4x8unorm(vec4f(biome.dry, biome.scree, biome.straw, surfaceTone(p)));
}
`;
}
