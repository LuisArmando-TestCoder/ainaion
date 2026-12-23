import { FLOWERS } from '../world/flora.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { FLOWER_FLOATS, FLOWER_VERTICES, flowerDrawWgsl, flowerScatterWgsl } from './shaders/flower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const FLOWER_LAYOUT = layoutOf(FLOWERS);

export function createFlowerPass(device: GPUDevice, world: WorldResources, seed: number): GrassPass {
  return createScatteredPass(device, world, {
    layout: FLOWER_LAYOUT,
    scatterWgsl: flowerScatterWgsl(seed, FLOWER_LAYOUT),
    drawWgsl: flowerDrawWgsl(seed, FLOWER_LAYOUT),
    instanceFloats: FLOWER_FLOATS,
    vertices: FLOWER_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'flowerVertex',
    fragmentEntry: 'flowerFragment',
  });
}
