/** @central The pass that scatters and draws the fireflies, on the shared scattered pass. */
import { FIREFLIES, FIREFLY_FLOATS, FIREFLY_LAYER, FIREFLY_VERTICES } from '../world/fireflies.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl } from './shaders/firefly.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const FIREFLY_LAYOUT = layoutOf(FIREFLY_LAYER);

export function createFireflyPass(device: GPUDevice, world: WorldResources, seed: number): GrassPass {
  return createScatteredPass(device, world, {
    layout: FIREFLY_LAYOUT,
    scatterWgsl: fireflyScatterWgsl(seed, FIREFLY_LAYOUT),
    drawWgsl: fireflyDrawWgsl(seed, FIREFLY_LAYOUT),
    instanceFloats: FIREFLY_FLOATS,
    vertices: FIREFLY_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'fireflyVertex',
    fragmentEntry: 'fireflyFragment',
    addsLight: true,
    boundMetres: FIREFLIES.highestMetres + FIREFLIES.wanderMetres * 2,
  });
}
