/** @central The little flowers of a meadow as two scattered passes that share one field of places: the near one carries a flower from its full bloom to a blot, and the far one carries blots on towards the horizon as dots. */
import { FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { WILDFLOWER_MESHES } from '../mesh/wildflower-mesh.ts';
import { type GrassLayer, type GrassLayout, layoutOf } from '../world/grass-field.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { TEMPLE_FIELD, TEMPLE_FLOWER_STAGES, TEMPLE_FLOWERS_NEAR, templeLayoutOf } from '../world/temple-flowers.ts';
import { MEADOW_FIELD } from '../world/bouquets.ts';
import { FLOWER_DOTS, type FlowerField, FLOWERS_NEAR, type FlowerStage, WILDFLOWER_STAGES } from '../world/wildflowers.ts';
import { createScatteredPass, type GrassPass, type PlantedPlace, type ScatteredShape, type ScatteredSolids } from './scattered-pass.ts';
import { roomForFlowers, WILDFLOWER_FLOATS, wildflowerDrawWgsl, wildflowerScatterWgsl } from './shaders/wildflower.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

const { bloom, simple, blot } = WILDFLOWER_MESHES;

type Shapes = Pick<ScatteredSolids, 'meshes' | 'farMeshes' | 'farFrom'>;

const simplerFrom = (stages: Readonly<Record<'bloom' | 'simple', FlowerStage>>): Shapes => ({ meshes: [bloom, simple], farMeshes: [simple, blot], farFrom: [stages.bloom.within, stages.simple.within] });
const DOT_SHAPES: Shapes = { meshes: [blot] };

interface FlowerPlants {
  readonly layer: GrassLayer;
  readonly shapes: Shapes;
}

export const FLOWER_FIELDS: readonly FlowerPlants[] = [{ layer: FLOWERS_NEAR, shapes: simplerFrom(WILDFLOWER_STAGES) }, { layer: FLOWER_DOTS, shapes: DOT_SHAPES }];
export const TEMPLE_FLOWER_PLANTS: FlowerPlants = { layer: TEMPLE_FLOWERS_NEAR, shapes: simplerFrom(TEMPLE_FLOWER_STAGES) };

export function createWildflowerPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, { layer, shapes }: FlowerPlants): GrassPass {
  return createScatteredPass(device, world, blooming(plan, layoutOf(layer, plan.recipe.shape.radius), shapes, MEADOW_FIELD));
}

export function createTempleFlowerPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, place: PlantedPlace): GrassPass {
  const { layer, shapes } = TEMPLE_FLOWER_PLANTS;
  return createScatteredPass(device, world, { ...blooming(plan, templeLayoutOf(layer, plan.recipe.shape.radius), shapes, TEMPLE_FIELD), place });
}

function blooming(plan: PlanetPlan, layout: GrassLayout, shapes: Shapes, field: FlowerField): ScatteredShape {
  return {
    layout,
    scatterWgsl: wildflowerScatterWgsl(plan, layout, shapes.meshes.length, field),
    drawWgsl: wildflowerDrawWgsl(plan, layout, field),
    instanceFloats: WILDFLOWER_FLOATS,
    vertices: 0,
    topology: 'triangle-list',
    vertexEntry: 'flowerVertex',
    fragmentEntry: 'flowerFragment',
    boundMetres: 1.2,
    goneFrom: layout.layer.cameraFadeEnd,
    solids: {
      ...shapes,
      instancesEach: roomForFlowers(layout, field),
      vertexLayout: { arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] },
    },
  };
}
