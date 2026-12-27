import { heightWgsl, type PlanetPlan } from '../world/planet-recipe.ts';
import { isTiled } from '../world/ground-tiles.ts';
import { worldWgsl } from '../world/world.wgsl.ts';
import { cubeSphereWgsl, TILE_DIRECTION_WGSL } from './shaders/terrain-field.wgsl.ts';

export const BAKE_WORKGROUP = 64;

export const pointToBakeWgsl = ({ recipe: { shape } }: PlanetPlan): string => (isTiled(shape) ? `  if (index >= arrayLength(&todo) * HEIGHTS_PER_CHUNK) {
    return;
  }
  let local = index % HEIGHTS_PER_CHUNK;
  let chunk = todo[index / HEIGHTS_PER_CHUNK];
  let point = chunk * HEIGHTS_PER_CHUNK + local;` : `  if (index >= CHUNK_COUNT * HEIGHTS_PER_CHUNK) {
    return;
  }
  let chunk = index / HEIGHTS_PER_CHUNK;
  let local = index - chunk * HEIGHTS_PER_CHUNK;`);

export const todoWgsl = ({ recipe: { shape } }: PlanetPlan, binding: number): string => (isTiled(shape) ? `@group(0) @binding(${binding}) var<storage, read> todo: array<u32>;\n` : '');

export function bakeWgsl(plan: PlanetPlan): string {
  const tiled = isTiled(plan.recipe.shape);
  return `
${worldWgsl(plan.recipe)}
${heightWgsl(plan)}
${cubeSphereWgsl(plan.recipe.shape)}
@group(0) @binding(0) var<storage, read_write> heights: array<f32>;
${todoWgsl(plan, 1)}${tiled ? TILE_DIRECTION_WGSL : ''}
@compute @workgroup_size(${BAKE_WORKGROUP})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let index = id.x;
${pointToBakeWgsl(plan)}
  let i = f32(local % HEIGHT_SIDE) - 1.0;
  let j = f32(local / HEIGHT_SIDE) - 1.0;
  heights[${tiled ? 'HEIGHTS_FROM + point' : 'index'}] = surfaceHeight(gridDirection(chunk, i, j) * PLANET_RADIUS);
}
`;
}
