import type { PlanetPlan } from '../world/planet-recipe.ts';
import { flowerMesh, FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { FLOWERS, FULL_BLOOM, MAX_LAYERS, MAX_PETALS } from '../world/flora.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { FLOWER_FLOATS, flowerDrawWgsl, flowerScatterWgsl, flowersEach } from './shaders/flower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const FLOWER_LAYOUT = layoutOf(FLOWERS);

export const FLOWER_MESHES = [
  flowerMesh({ petals: MAX_PETALS, petalRows: [0, 0.5, 1], petalColumns: [-1, 1], stemRows: [0, 1], heartRows: [], heartSides: 0 }),
  flowerMesh({ petals: MAX_PETALS * MAX_LAYERS, petalRows: [0, 0.25, 0.55, 0.86, 1], petalColumns: [-1, 0, 1], stemRows: [0, 0.35, 0.7, 1], heartRows: [0, 0.55, 1], heartSides: 7 }),
] as const;

export function createFlowerPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): GrassPass {
  return createScatteredPass(device, world, {
    layout: FLOWER_LAYOUT,
    scatterWgsl: flowerScatterWgsl(plan, FLOWER_LAYOUT),
    drawWgsl: flowerDrawWgsl(plan, FLOWER_LAYOUT),
    instanceFloats: FLOWER_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'flowerVertex',
    fragmentEntry: 'flowerFragment',
    casts: {},
    boundMetres: 2,
    goneFrom: FLOWERS.cameraFadeEnd,
    solids: {
      meshes: FLOWER_MESHES,
      farMeshes: FLOWER_MESHES.map(() => FLOWER_MESHES[0]),
      farFrom: FLOWER_MESHES.map(() => FULL_BLOOM.lensGone),
      instancesEach: flowersEach(FLOWER_LAYOUT),
      vertexLayout: { arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    },
  });
}
