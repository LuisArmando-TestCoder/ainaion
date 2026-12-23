/** @central The pass that scatters and draws garden lamp posts and pond lanterns, on the shared scattered pass. */
import { GARDEN_OBJECT_FLOATS, GARDEN_OBJECT_LAYER, GARDEN_OBJECT_VERTICES } from '../world/garden-objects.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { gardenObjectDrawWgsl, gardenObjectScatterWgsl } from './shaders/garden-object.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const GARDEN_OBJECT_LAYOUT = layoutOf(GARDEN_OBJECT_LAYER);

export function createGardenObjectPass(device: GPUDevice, world: WorldResources, seed: number): GrassPass {
  return createScatteredPass(device, world, {
    layout: GARDEN_OBJECT_LAYOUT,
    scatterWgsl: gardenObjectScatterWgsl(seed, GARDEN_OBJECT_LAYOUT),
    drawWgsl: gardenObjectDrawWgsl(seed, GARDEN_OBJECT_LAYOUT),
    instanceFloats: GARDEN_OBJECT_FLOATS,
    vertices: GARDEN_OBJECT_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'gardenObjectVertex',
    fragmentEntry: 'gardenObjectFragment',
  });
}
