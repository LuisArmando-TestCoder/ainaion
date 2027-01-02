/** @central Draws every fire of a view in one draw, sparks in a second, and lays the light of what burns and moves over the finished air, so the ink of midnight cannot take its warmth. Rows come from the app, nearest first. While nothing burns in the picture it records no pass at all. */
import { type Flame, FLAME_FLOATS, type FireLight, packFlame, SPARKS } from '../mappings/fire/index.ts';
import { distanceBetween } from '../math/vec3.ts';
import { inPicture } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { ScreenRegion } from '../world/portal.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { BOX_CORNERS, FIRE_LIGHT_FLOATS, FIRE_LOOK, fireWgsl } from './shaders/fire.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const FIRES_DRAWN = { flames: 160, lights: 8 } as const;

export interface ShownLight extends FireLight {
  readonly around: number;
  readonly isLampLit: boolean;
}

export interface FiresShown {
  readonly flames: readonly Flame[];
  readonly lights: readonly ShownLight[];
}

type Lens = Pick<FrameView, 'viewProjection'>;

export interface FirePass {
  readonly upload: (fires: FiresShown) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Lens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
  readonly forget: (scene: SceneTargets) => void;
}

const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const BRIGHTENS: GPUBlendState = { color: { srcFactor: 'dst', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const SQUARE = 4;

export function createFirePass(device: GPUDevice, world: WorldResources, noise: Pick<CloudNoise, 'grit'>, plan: PlanetPlan): FirePass {
  const label = 'fires';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const [flameRows, lightRows] = [new Float32Array(FIRES_DRAWN.flames * FLAME_FLOATS), new Float32Array(FIRES_DRAWN.lights * FIRE_LIGHT_FLOATS)];
  const bufferFor = ({ byteLength }: Float32Array): GPUBuffer => device.createBuffer({ label, size: byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const [flames, lights] = [bufferFor(flameRows), bufferFor(lightRows)];
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const module = shaderOf(device, { label, code: fireWgsl(plan) });
  const pipelineOf = (vertex: string, fragment: string, blend: GPUBlendState, cullMode: GPUCullMode) =>
    renderPipeline(device, {
      label: `fires ${fragment}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
      vertex: { module, entryPoint: vertex },
      fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, blend }] },
      primitive: { topology: 'triangle-strip', cullMode },
    });
  const burning = pipelineOf('flameVertex', 'flameFragment', OVER, 'front');
  const sparking = pipelineOf('sparkVertex', 'sparkFragment', OVER, 'none');
  const lighting = pipelineOf('burnLightVertex', 'burnLightFragment', BRIGHTENS, 'none');
  const sampler = gritSampler(device);
  const groups = new Map<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const made = device.createBindGroup({ label, layout, entries: [{ buffer: flames }, { buffer: lights }, scene.depth.createView(), noise.grit.createView(), sampler].map((resource, binding) => ({ binding, resource })) });
    groups.set(scene, made);
    return made;
  };
  let shown: FiresShown = { flames: [], lights: [] };
  return {
    upload: (fires) => {
      shown = { flames: fires.flames.slice(0, FIRES_DRAWN.flames).reverse(), lights: fires.lights.slice(0, FIRES_DRAWN.lights) };
      shown.flames.forEach((flame, row) => packFlame(flame, flameRows, row));
      shown.lights.forEach(({ at, strength, within, around, isLampLit }, row) => lightRows.set([...at, strength, FIRE_LOOK.light.reach, within, around, isLampLit ? 1 : 0], row * FIRE_LIGHT_FLOATS));
      if (shown.flames.length > 0) device.queue.writeBuffer(flames, 0, flameRows, 0, shown.flames.length * FLAME_FLOATS);
      if (shown.lights.length > 0) device.queue.writeBuffer(lights, 0, lightRows, 0, shown.lights.length * FIRE_LIGHT_FLOATS);
    },
    draw: (encoder, view, scene, output, region) => {
      const sees = inPicture(view);
      const isLit = shown.lights.some(({ at }) => sees(at, FIRE_LOOK.light.reach));
      const isBurning = shown.flames.some(({ from, to, tall, wide }) => sees(from, distanceBetween(from, to) + 2 * tall + 2 * wide));
      if (!isLit && !isBurning) return;
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      if (isLit) {
        pass.setPipeline(lighting.now);
        pass.draw(SQUARE, shown.lights.length);
      }
      if (isBurning) {
        pass.setPipeline(burning.now);
        pass.draw(BOX_CORNERS, shown.flames.length);
        pass.setPipeline(sparking.now);
        pass.draw(SQUARE, shown.flames.length * SPARKS.each);
      }
      pass.end();
    },
    forget: (scene) => {
      groups.delete(scene);
    },
  };
}
