/** @central Draws the bridges of stone with their own stone, whose faces are baked once, the first time a bridge comes into view, and lays the stones near the eye as shapes before them (laid-walls.ts). Both are painted by one shader. */
import { createBakedFaces, STONE_FACES } from './baked-faces.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { MasonryShelf } from './bridge-works.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { createLaidWalls, laidVertexBuffer } from './laid-walls.ts';
import type { IndexWall } from '../mesh/laid-cells.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { drawWorks, type MountainWorksPass, shownIn, workVertexBuffer } from './mountain-works-pass.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { masonryWgsl } from './shaders/masonry.wgsl.ts';
import { mirroredBy } from './salt-mirror.ts';
import type { WorldResources } from './world-resources.ts';

const label = 'masonry';

export function createMasonryPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, shelf: MasonryShelf, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>, indexWall?: IndexWall): MountainWorksPass {
  const { view, sampler, bake } = createBakedFaces(device, STONE_FACES);
  const { FRAGMENT, VERTEX } = GPUShaderStage;
  const filtering: GPUSamplerBindingLayout = { type: 'filtering' };
  const block: GPUTextureBindingLayout = { sampleType: 'float', viewDimension: '3d' };
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } },
      { binding: 2, visibility: FRAGMENT, sampler: filtering },
      { binding: 3, visibility: FRAGMENT, texture: block },
      { binding: 4, visibility: FRAGMENT, sampler: filtering },
      { binding: 5, visibility: FRAGMENT, texture: block },
    ],
  });
  const module = shaderOf(device, { label, code: masonryWgsl(plan) });
  const painted = (entryPoint: string, buffer: GPUVertexBufferLayout, cullMode: GPUCullMode) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint, buffers: [buffer] },
    fragment: { module, entryPoint: 'masonryFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const [walls, stones] = [painted('masonryVertex', workVertexBuffer, 'none'), painted('laidVertex', laidVertexBuffer, 'back')];
  const group = device.createBindGroup({ label, layout, entries: [{ buffer: shelf.placed }, view, sampler, grit.createView(), gritSampler(device), lumps.createView()].map((resource, binding) => ({ binding, resource })) });
  const laid = createLaidWalls(device, shelf.walls, indexWall);
  const drawStones: MountainWorksPass['draw'] = (pass, looking) => {
    pass.setPipeline(stones.now);
    return laid.draw(pass, looking);
  };
  return {
    draw: (pass, looking) => {
      bake();
      const isShown = shownIn(looking);
      if (!shelf.works.some(isShown)) return 0;
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      const near = mirroredBy(looking) === undefined ? drawStones(pass, looking) : 0;
      pass.setPipeline(walls.now);
      return near + drawWorks(pass, shelf, isShown);
    },
  };
}
