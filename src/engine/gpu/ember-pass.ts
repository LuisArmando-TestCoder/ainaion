/** @central Adds the ember clouds of the ember dusk, and the fog they light, to a composited view. The scene's depth hides what stands behind things. */
import type { MeshBall } from '../mesh/measured.ts';
import type { Picture } from '../world/in-view.ts';
import { seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { EMBER_DUSK, type EmberCloud, type EmberDusk } from '../world/ember-dusk.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { EMBER_CLOUD_FLOATS, EMBER_VERTICES, emberReach, emberWgsl } from './shaders/ember.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';

export interface EmberPass {
  readonly upload: (dusk: EmberDusk) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Picture, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const ADDS: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function packEmberClouds(clouds: readonly EmberCloud[], strength: number, out: Float32Array): number {
  const shown = clouds.slice(0, EMBER_DUSK.shownSites);
  shown.forEach(({ centre, along, halfLength, light, seed }, index) => out.set([...centre, light * strength, ...along, halfLength, seed, 0, 0, 0], index * EMBER_CLOUD_FLOATS));
  return shown.length;
}

export function createEmberPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): EmberPass {
  const data = new Float32Array(EMBER_DUSK.shownSites * EMBER_CLOUD_FLOATS);
  const buffer = device.createBuffer({ label: 'ember clouds', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label: 'embers', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const group = device.createBindGroup({ label: 'embers', layout, entries: [{ binding: 0, resource: { buffer } }] });
  const module = shaderOf(device, { label: 'embers', code: emberWgsl(plan, EMBER_DUSK.shownSites, EMBER_DUSK.embersEach) });
  const pipelineOf = (label: string, vertex: string, fragment: string): Late<GPURenderPipeline> =>
    renderPipeline(device, {
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
      vertex: { module, entryPoint: vertex },
      fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, blend: ADDS }] },
      primitive: { topology: 'triangle-strip', cullMode: 'none' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
    });
  const haze = pipelineOf('ember haze', 'hazeVertex', 'hazeFragment');
  const embers = pipelineOf('embers', 'emberVertex', 'emberFragment');
  let balls: readonly MeshBall[] = [];
  return {
    upload: ({ strength, clouds }) => {
      const count = packEmberClouds(clouds, strength, data);
      balls = clouds.slice(0, count).map(({ centre, halfLength }) => ({ middle: centre, reach: emberReach(halfLength) }));
      if (count > 0) device.queue.writeBuffer(buffer, 0, data, 0, count * EMBER_CLOUD_FLOATS);
    },
    draw: (encoder, view, scene, output, region) => {
      const runs = seenRuns(view, balls);
      if (runs.length === 0) return;
      const pass = encoder.beginRenderPass({
        label: 'embers',
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setPipeline(haze.now);
      runs.forEach(({ first, count }) => pass.draw(EMBER_VERTICES, count, 0, first));
      pass.setPipeline(embers.now);
      runs.forEach(({ first, count }) => pass.draw(EMBER_VERTICES, count * EMBER_DUSK.embersEach, 0, first * EMBER_DUSK.embersEach));
      pass.end();
    },
  };
}
