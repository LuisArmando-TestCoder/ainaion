/** @central Draws the bridges of stone with their own stone, whose faces are baked once, the first time a bridge comes into view. */
import { createBakedFaces, STONE_FACES } from './baked-faces.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { createWorksPass, type MountainWorksPass, type WorksShelf } from './mountain-works-pass.ts';
import { masonryWgsl } from './shaders/masonry.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export function createMasonryPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: WorksShelf): MountainWorksPass {
  const { view, sampler, bake } = createBakedFaces(device, STONE_FACES);
  const works = createWorksPass(device, world, shelf, {
    label: 'masonry',
    code: masonryWgsl(plan),
    vertex: 'masonryVertex',
    fragment: 'masonryFragment',
    layout: [{ binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } }, { binding: 2, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } }],
    entries: [{ binding: 1, resource: view }, { binding: 2, resource: sampler }],
  });
  return {
    draw: (pass, looking) => {
      bake();
      return works.draw(pass, looking);
    },
  };
}
