import type { PlanetPlan } from '../world/planet-recipe.ts';
import { type GrassLayer, type GrassLayout, layoutOf, type Soil } from '../world/grass-field.ts';
import { templeLayoutOf } from '../world/temple-flowers.ts';
import { createScatteredPass, type GrassPass, type PlantedPlace, type ScatteredShape } from './scattered-pass.ts';
import { BLADE_CAST_VERTICES, BLADE_FLOATS, bladeVertices, grassDrawWgsl, grassScatterWgsl } from './shaders/grass.wgsl.ts';
import { PASSING_SHADE } from './shaders/passing-shade-look.ts';
import type { WorldResources } from './world-resources.ts';

export type { GrassPass } from './scattered-pass.ts';

const { reach, pixels } = PASSING_SHADE.meadow;
const SHADE_TEXEL = (2 * reach) / pixels;
const throwsShade = ({ tufts, width }: GrassLayer): boolean => tufts === 1 && width > SHADE_TEXEL;

export function createGrassPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer): GrassPass {
  return createScatteredPass(device, world, {
    ...standing(plan, layoutOf(layer, plan.recipe.shape.radius), 'open land'),
    ...(throwsShade(layer) && { casts: { vertices: BLADE_CAST_VERTICES } }),
  });
}

export function createTempleGrassPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer, place: PlantedPlace): GrassPass {
  return createScatteredPass(device, world, { ...standing(plan, templeLayoutOf(layer, plan.recipe.shape.radius), 'temple floors'), place });
}

function standing(plan: PlanetPlan, layout: GrassLayout, soil: Soil): ScatteredShape {
  const { layer } = layout;
  return {
    layout,
    scatterWgsl: grassScatterWgsl(plan, layout, soil),
    drawWgsl: grassDrawWgsl(plan, layout, soil),
    instanceFloats: BLADE_FLOATS,
    vertices: bladeVertices(layer),
    topology: 'triangle-strip',
    vertexEntry: 'bladeVertex',
    fragmentEntry: 'bladeFragment',
    boundMetres: 1.5 * layer.tallness,
    goneFrom: layer.cameraFadeEnd,
  };
}
