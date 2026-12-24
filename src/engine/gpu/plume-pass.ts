/** @central Lays smoke, flames, sparks, dust and engine jets over a composited view in one draw, farthest first. While nothing burns it records no pass at all. */
import { renderPipeline } from './late-pipeline.ts';
import { PLUME, type Puff, PUFF_KINDS } from '../life/plumes.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { PUFF_FLOATS, plumeWgsl } from './shaders/plume.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export interface PlumePass {
  readonly upload: (puffs: Float32Array, count: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
  readonly forget: (scene: SceneTargets) => void;
}

const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const NEAR_METRES = 0.05;

export const plumeFloats = (): Float32Array => new Float32Array(PLUME.most * PUFF_FLOATS);

export function packPuffs(puffs: readonly Puff[], eye: Vec3, out: Float32Array): number {
  const shown = puffs.map((puff) => ({ puff, far: distanceBetween(puff.at, eye) })).sort((one, other) => other.far - one.far).slice(-PLUME.most);
  shown.forEach(({ puff: { kind, at, along = [0, 0, 0], wide, strength, heat, own } }, index) => out.set([...at, wide, ...along, PUFF_KINDS.indexOf(kind), strength, heat, own, 0], index * PUFF_FLOATS));
  return shown.length;
}

export function createPlumePass(device: GPUDevice, world: WorldResources, seed: number): PlumePass {
  const label = 'plumes';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const buffer = device.createBuffer({ label, size: PLUME.most * PUFF_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
    ],
  });
  const module = device.createShaderModule({ label, code: plumeWgsl(seed, NEAR_METRES) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'puffVertex' },
    fragment: { module, entryPoint: 'puffFragment', targets: [{ format: SCENE_FORMAT, blend: OVER }] },
    primitive: { topology: 'triangle-strip', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const groups = new Map<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const made = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: scene.depth.createView() }] });
    groups.set(scene, made);
    return made;
  };
  let shown = 0;
  return {
    upload: (puffs, count) => {
      shown = count;
      if (count > 0) device.queue.writeBuffer(buffer, 0, puffs as Float32Array<ArrayBuffer>, 0, count * PUFF_FLOATS);
    },
    draw: (encoder, scene, output, region) => {
      if (shown === 0) return;
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true } });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      pass.setPipeline(pipeline.now);
      pass.draw(4, shown);
      pass.end();
    },
    forget: (scene) => {
      groups.delete(scene);
    },
  };
}
