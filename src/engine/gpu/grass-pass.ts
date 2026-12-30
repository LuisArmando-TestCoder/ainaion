import type { PlanetPlan } from '../world/planet-recipe.ts';
import { curvedMost, type GrassLayer, type GrassLayout, inBeds, layoutOf } from '../world/grass-field.ts';
import { templeLayoutOf } from '../world/temple-flowers.ts';
import { createScatteredPass, type GrassPass, type PlantedPlace, type ScatteredShape, type Shown } from './scattered-pass.ts';
import { BLADE_CAST_VERTICES, BLADE_FLOATS, bladeVertices, grassDrawWgsl, grassScatterWgsl } from './shaders/grass.wgsl.ts';
import { OPEN_LAND, sodsIn, type Soil, TEMPLE_FLOORS } from './shaders/grass-soils.wgsl.ts';
import { PASSING_SHADE } from './shaders/passing-shade-look.ts';
import type { SodGround } from './sod-grass.ts';
import { bedSower, sodSower, type SodField } from './sower.ts';
import type { WorldResources } from './world-resources.ts';

export type { GrassPass } from './scattered-pass.ts';

const { reach, pixels } = PASSING_SHADE.meadow;
const STOREYS_HELD = 2;
const SHADE_TEXEL = (2 * reach) / pixels;
const throwsShade = ({ tufts, width }: GrassLayer): boolean => tufts === 1 && width > SHADE_TEXEL;

export function createGrassPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer): GrassPass {
  return createScatteredPass(device, world, {
    ...standing(plan, inBeds(layoutOf(layer, plan.recipe.shape.radius)), OPEN_LAND),
    ...(throwsShade(layer) && { casts: { vertices: BLADE_CAST_VERTICES } }),
  });
}

export function createTempleGrassPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer, place: PlantedPlace): GrassPass {
  return createScatteredPass(device, world, { ...standing(plan, templeLayoutOf(layer, plan.recipe.shape.radius), TEMPLE_FLOORS), place });
}

export function createSodGrassPass(device: GPUDevice, world: WorldResources, { plan, weather, air }: SodGround, layer: GrassLayer, beds: Shown, field: () => SodField): GrassPass {
  const { maxBlades, ...layout } = layoutOf(layer, plan.recipe.shape.radius);
  const heldOnSlopes = { ...layout, maxBlades: maxBlades * STOREYS_HELD };
  return createScatteredPass(device, world, { ...standing(plan, heldOnSlopes, sodsIn(weather)), place: { beds, ...(air && { air }) }, sower: sodSower(heldOnSlopes, field) });
}

function standing(plan: PlanetPlan, layout: GrassLayout, soil: Soil): ScatteredShape {
  const { layer } = layout;
  return {
    layout,
    sower: bedSower(layout),
    followsLens: true,
    ...(layer.curves && { curved: { within: layer.curves.to, splits: layer.curves.splits, vertices: bladeVertices(layer, layer.curves.splits), most: curvedMost(layout) } }),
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
