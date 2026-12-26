import { layoutOf, type GrassLayer } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { BLADE_CAST_VERTICES, BLADE_FLOATS, BLADE_VERTICES, grassDrawWgsl, grassScatterWgsl } from './shaders/grass.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export type { GrassPass } from './scattered-pass.ts';

export function createGrassPass(device: GPUDevice, world: WorldResources, seed: number, layer: GrassLayer): GrassPass {
  const layout = layoutOf(layer);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: grassScatterWgsl(seed, layout),
    drawWgsl: grassDrawWgsl(seed, layout),
    instanceFloats: BLADE_FLOATS,
    vertices: BLADE_VERTICES,
    topology: 'triangle-strip',
    vertexEntry: 'bladeVertex',
    fragmentEntry: 'bladeFragment',
    boundMetres: 1.5 * layer.tallness,
    goneFrom: layer.cameraFadeEnd,
    ...(layer.tufts === 1 && { casts: { vertices: BLADE_CAST_VERTICES } }),
  });
}
