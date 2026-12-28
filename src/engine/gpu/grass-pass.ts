import type { PlanetPlan } from '../world/planet-recipe.ts';
import { layoutOf, type GrassLayer } from '../world/grass-field.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { BLADE_CAST_VERTICES, BLADE_FLOATS, bladeVertices, grassDrawWgsl, grassScatterWgsl } from './shaders/grass.wgsl.ts';
import { PASSING_SHADE } from './shaders/passing-shade-look.ts';
import type { WorldResources } from './world-resources.ts';

export type { GrassPass } from './scattered-pass.ts';

const { reach, pixels } = PASSING_SHADE.meadow;
const SHADE_TEXEL = (2 * reach) / pixels;
const throwsShade = ({ tufts, width }: GrassLayer): boolean => tufts === 1 && width > SHADE_TEXEL;

export function createGrassPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer): GrassPass {
  const layout = layoutOf(layer, plan.recipe.shape.radius);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: grassScatterWgsl(plan, layout),
    drawWgsl: grassDrawWgsl(plan, layout),
    instanceFloats: BLADE_FLOATS,
    vertices: bladeVertices(layer),
    topology: 'triangle-strip',
    vertexEntry: 'bladeVertex',
    fragmentEntry: 'bladeFragment',
    boundMetres: 1.5 * layer.tallness,
    goneFrom: layer.cameraFadeEnd,
    ...(throwsShade(layer) && { casts: { vertices: BLADE_CAST_VERTICES } }),
  });
}
