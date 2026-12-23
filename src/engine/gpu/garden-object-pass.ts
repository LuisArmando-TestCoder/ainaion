/** @central The pass that scatters and draws everything that furnishes a garden, one solid mesh for each kind, on the shared scattered pass. */
import { GARDEN_VERTEX_FLOATS, gardenMesh, gardenPaints } from '../mesh/garden-mesh.ts';
import { GARDEN_OBJECT_FLOATS, GARDEN_OBJECT_KINDS, GARDEN_OBJECT_LAYER, GARDEN_OBJECTS_EACH } from '../world/garden-objects.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { gardenObjectDrawWgsl, gardenObjectScatterWgsl } from './shaders/garden-object.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const GARDEN_OBJECT_LAYOUT = layoutOf(GARDEN_OBJECT_LAYER);

const SOLIDS = {
  meshes: GARDEN_OBJECT_KINDS.map(gardenMesh),
  table: gardenPaints(),
  instancesEach: GARDEN_OBJECTS_EACH,
  vertexLayout: {
    arrayStride: GARDEN_VERTEX_FLOATS * 4,
    attributes: [0, 1].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })),
  },
};

export function createGardenObjectPass(device: GPUDevice, world: WorldResources, seed: number): GrassPass {
  return createScatteredPass(device, world, {
    layout: GARDEN_OBJECT_LAYOUT,
    scatterWgsl: gardenObjectScatterWgsl(seed, GARDEN_OBJECT_LAYOUT),
    drawWgsl: gardenObjectDrawWgsl(seed, GARDEN_OBJECT_LAYOUT),
    instanceFloats: GARDEN_OBJECT_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'gardenObjectVertex',
    fragmentEntry: 'gardenObjectFragment',
    solids: SOLIDS,
  });
}
