/** @central The pass that scatters and draws the white butterflies of the sun's rays, on the shared scattered pass. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { layoutOf } from '../world/grass-field.ts';
import { SUNWING_FLOATS, SUNWING_LAYER, SUNWING_VERTICES, SUNWINGS } from '../world/sunwings.ts';
import { animalMotions } from './motions.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { sunwingDrawWgsl, sunwingScatterWgsl } from './shaders/sunwing.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export function createSunwingPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, fog?: GPUTextureView): GrassPass {
  const layout = layoutOf(SUNWING_LAYER, plan.recipe.shape.radius);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: sunwingScatterWgsl(plan, layout),
    drawWgsl: sunwingDrawWgsl(plan, layout),
    instanceFloats: SUNWING_FLOATS,
    vertices: SUNWING_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'sunwingVertex',
    fragmentEntry: 'sunwingFragment',
    ...(fog && { fog }),
    motions: animalMotions(device, 'shown'),
    boundMetres: SUNWINGS.drifts.along + SUNWINGS.drifts.aside * 2 + SUNWINGS.wingSpan * 4,
  });
}
