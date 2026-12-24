/** @central Draws the flocks of night butterflies, each flock from its own stretch of one buffer. They are laid over the finished view, after the midnight inks, so every flock keeps its own colour at any hour; the scene's depth hides what stands behind things. A flock is sent to the graphics card only when it has moved, and a view that sees none opens no pass. */
import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { BUTTERFLIES } from '../world/butterflies.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { BUTTERFLY_LOOK, BUTTERFLY_VERTICES, butterflyWgsl } from './shaders/butterfly.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const BUTTERFLY_FLOATS = 12;
export const MOST_BUTTERFLY_FLOCKS = 4;

export interface ButterfliesShown {
  readonly slot: number;
  readonly count: number;
  readonly middle: Vec3;
  readonly reach: number;
  readonly revision: number;
  readonly poses: Float32Array;
}

type Lens = Pick<FrameView, 'camera' | 'viewProjection'>;

export interface ButterflyPass {
  readonly upload: (flocks: readonly ButterfliesShown[]) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Lens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const GLOWING_COVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function butterfliesInView(flocks: readonly ButterfliesShown[], { camera, viewProjection }: Lens): readonly ButterfliesShown[] {
  const near = flocks.filter(({ middle, reach }) => distanceBetween(middle, camera) - reach < BUTTERFLY_LOOK.fadeEnd);
  if (near.length === 0) return near;
  const sides = sidePlanes(viewProjection);
  return near.filter(({ middle, reach }) => sphereTouches(sides, middle, reach));
}

export function createButterflyPass(device: GPUDevice, world: WorldResources, seed: number): ButterflyPass {
  const label = 'butterflies';
  const flockBytes = BUTTERFLIES.each * BUTTERFLY_FLOATS * 4;
  const buffer = device.createBuffer({ label, size: flockBytes * MOST_BUTTERFLY_FLOCKS, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const module = device.createShaderModule({ label, code: butterflyWgsl(seed) });
  const pipeline = device.createRenderPipeline({
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'butterflyVertex' },
    fragment: { module, entryPoint: 'butterflyFragment', targets: [{ format: SCENE_FORMAT, blend: GLOWING_COVER }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const held = new Map<number, number>();
  let shown: readonly ButterfliesShown[] = [];
  return {
    upload: (flocks) => {
      shown = flocks;
      flocks.forEach(({ slot, count, revision, poses }) => {
        if (held.get(slot) === revision) return;
        held.set(slot, revision);
        device.queue.writeBuffer(buffer, slot * flockBytes, poses as Float32Array<ArrayBuffer>, 0, count * BUTTERFLY_FLOATS);
      });
    },
    draw: (encoder, view, scene, output, region) => {
      const seen = butterfliesInView(shown, view);
      if (seen.length === 0) return;
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      seen.forEach(({ slot, count }) => pass.draw(BUTTERFLY_VERTICES, count, 0, slot * BUTTERFLIES.each));
      pass.end();
    },
  };
}
