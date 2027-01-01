import type { PlanetPlan } from '../world/planet-recipe.ts';
import { flowerMesh, FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { FLOWERS, FULL_BLOOM, MAX_LAYERS, MAX_PETALS } from '../world/flora.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { FLOWER_FLOATS, flowerDrawWgsl, flowerScatterWgsl, flowersEach } from './shaders/flower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const FLOWER_MESHES = [
  flowerMesh({ petals: MAX_PETALS, petalRows: [0, 0.5, 1], petalColumns: [-1, 1], stemRows: [0, 1], heartRows: [], heartSides: 0, leafRows: [] }),
  flowerMesh({ petals: MAX_PETALS * MAX_LAYERS, isCut: true, petalRows: [0, 0.25, 0.55, 0.86, 1], petalColumns: [-1, 0, 1], stemRows: [0, 0.12, 0.25, 0.37, 0.5, 0.62, 0.75, 0.87, 0.95, 1], heartRows: [0, 0.55, 1], heartSides: 9, leafRows: [0, 0.12, 0.28, 0.45, 0.62, 0.81, 1] }),
] as const;

export function createFlowerPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): GrassPass {
  const layout = layoutOf(FLOWERS, plan.recipe.shape.radius);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: flowerScatterWgsl(plan, layout),
    drawWgsl: flowerDrawWgsl(plan, layout),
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
      instancesEach: flowersEach(layout),
      vertexLayout: { arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    },
  });
}
