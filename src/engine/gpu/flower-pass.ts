import { flowerMesh, FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { FLOWERS, MAX_LAYERS, MAX_PETALS } from '../world/flora.ts';
import { layoutOf } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { FLOWER_FLOATS, flowerDrawWgsl, flowerScatterWgsl, flowersEach } from './shaders/flower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const FLOWER_LAYOUT = layoutOf(FLOWERS);

export const FLOWER_MESHES = [
  flowerMesh({ petals: MAX_PETALS, petalRows: [0, 0.5, 1], petalColumns: [-1, 1], stemRows: [0, 1], heartRows: [], heartSides: 0 }),
  flowerMesh({ petals: MAX_PETALS * MAX_LAYERS, petalRows: [0, 0.22, 0.5, 0.76, 0.93, 1], petalColumns: [-1, 0, 1], stemRows: [0, 0.35, 0.7, 1], heartRows: [0, 0.55, 1], heartSides: 7 }),
] as const;

export function createFlowerPass(device: GPUDevice, world: WorldResources, seed: number): GrassPass {
  return createScatteredPass(device, world, {
    layout: FLOWER_LAYOUT,
    scatterWgsl: flowerScatterWgsl(seed, FLOWER_LAYOUT),
    drawWgsl: flowerDrawWgsl(seed, FLOWER_LAYOUT),
    instanceFloats: FLOWER_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'flowerVertex',
    fragmentEntry: 'flowerFragment',
    casts: {},
    boundMetres: 2,
    solids: {
      meshes: FLOWER_MESHES,
      castMeshes: FLOWER_MESHES.map(() => FLOWER_MESHES[0]),
      instancesEach: flowersEach(FLOWER_LAYOUT),
      vertexLayout: { arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    },
  });
}
