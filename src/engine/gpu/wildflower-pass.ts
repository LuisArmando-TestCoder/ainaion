/** @central The little flowers of a meadow as two scattered passes that share one field of places: the near one carries a flower from its full bloom to a blot, and the far one carries blots on towards the horizon as dots. */
import { FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { WILDFLOWER_MESHES } from '../mesh/wildflower-mesh.ts';
import { type GrassLayer, layoutOf } from '../world/grass-field.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { FLOWER_DOTS, FLOWERS_NEAR, WILDFLOWER_STAGES } from '../world/wildflowers.ts';
import { createScatteredPass, type GrassPass, type ScatteredSolids } from './scattered-pass.ts';
import { roomForFlowers, WILDFLOWER_FLOATS, wildflowerDrawWgsl, wildflowerScatterWgsl } from './shaders/wildflower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

const { bloom, simple, blot } = WILDFLOWER_MESHES;

type Shapes = Pick<ScatteredSolids, 'meshes' | 'farMeshes' | 'farFrom'>;

const NEAR_SHAPES: Shapes = { meshes: [bloom, simple], farMeshes: [simple, blot], farFrom: [WILDFLOWER_STAGES.bloom.within, WILDFLOWER_STAGES.simple.within] };
const DOT_SHAPES: Shapes = { meshes: [blot] };

interface FlowerField {
  readonly layer: GrassLayer;
  readonly shapes: Shapes;
}

export const FLOWER_FIELDS: readonly FlowerField[] = [{ layer: FLOWERS_NEAR, shapes: NEAR_SHAPES }, { layer: FLOWER_DOTS, shapes: DOT_SHAPES }];

export function createWildflowerPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, { layer, shapes }: FlowerField): GrassPass {
  const layout = layoutOf(layer, plan.recipe.shape.radius);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: wildflowerScatterWgsl(plan, layout, shapes.meshes.length),
    drawWgsl: wildflowerDrawWgsl(plan, layout),
    instanceFloats: WILDFLOWER_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'flowerVertex',
    fragmentEntry: 'flowerFragment',
    boundMetres: 1.2,
    goneFrom: layer.cameraFadeEnd,
    solids: {
      ...shapes,
      instancesEach: roomForFlowers(layout),
      vertexLayout: { arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    },
  });
}
