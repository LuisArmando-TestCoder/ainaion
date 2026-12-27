/** @central The pass that scatters and draws the stone pillars of the sand, on the shared scattered pass. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { layoutOf } from '../world/grass-field.ts';
import { LANDMARK_FLOATS, LANDMARK_VERTICES, LANDMARKS, PILLARS } from '../world/sand-landmarks.ts';
import { createScatteredPass, type GrassPass } from './scattered-pass.ts';
import { landmarkDrawWgsl, landmarkScatterWgsl } from './shaders/landmark.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export function createLandmarkPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): GrassPass {
  const layout = layoutOf(LANDMARKS, plan.recipe.shape.radius);
  return createScatteredPass(device, world, {
    layout,
    scatterWgsl: landmarkScatterWgsl(plan, layout),
    drawWgsl: landmarkDrawWgsl(plan, layout),
    instanceFloats: LANDMARK_FLOATS,
    vertices: LANDMARK_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'landmarkVertex',
    fragmentEntry: 'landmarkFragment',
    casts: {},
    boundMetres: PILLARS.heightMax + 1,
  });
}
