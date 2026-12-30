/** @central Draws the flocks of night butterflies, each flock from its own stretch of one buffer. They are laid over the finished view, after the midnight inks, so every flock keeps its own colour at any hour. What a wing covers is marked with an alpha above one, which tells the finish to trust this frame there and not the last ones, so a beating wing stays sharp; the scene's depth hides what stands behind things. A flock is sent to the graphics card only when it has moved, and a view that sees none opens no pass. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { inPicture } from '../world/in-view.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { NIGHTWINGS } from '../world/nightwings.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { animalMotions } from './motions.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { NIGHTWING_LOOK, NIGHTWING_VERTICES, nightwingWgsl } from './shaders/nightwing.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const NIGHTWING_FLOATS = 8;
export const MOST_NIGHTWING_FLOCKS = 8;

export interface NightwingsShown {
  readonly slot: number;
  readonly count: number;
  readonly middle: Vec3;
  readonly reach: number;
  readonly revision: number;
  readonly poses: Float32Array;
}

type Lens = Pick<FrameView, 'camera' | 'viewProjection'>;

export interface NightwingPass {
  readonly upload: (flocks: readonly NightwingsShown[]) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Lens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const GLOWING_COVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'dst-alpha', dstFactor: 'one' } };

export function nightwingsInView(flocks: readonly NightwingsShown[], { camera, viewProjection }: Lens): readonly NightwingsShown[] {
  const near = flocks.filter(({ middle, reach }) => distanceBetween(middle, camera) - reach < NIGHTWING_LOOK.fadeEnd);
  if (near.length === 0) return near;
  const sees = inPicture(viewProjection);
  return near.filter(({ middle, reach }) => sees(middle, reach));
}

export function createNightwingPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): NightwingPass {
  const label = 'nightwings';
  const flockBytes = NIGHTWINGS.each * NIGHTWING_FLOATS * 4;
  const buffer = device.createBuffer({ label, size: flockBytes * MOST_NIGHTWING_FLOCKS, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
  const motions = animalMotions(device, 'tracked');
  const module = shaderOf(device, { label, code: nightwingWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, motions.layout] }),
    vertex: { module, entryPoint: 'nightwingVertex' },
    fragment: { module, entryPoint: 'nightwingFragment', targets: [{ format: SCENE_FORMAT, blend: GLOWING_COVER }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  const held = new Map<number, number>();
  let shown: readonly NightwingsShown[] = [];
  return {
    upload: (flocks) => {
      shown = flocks;
      flocks.forEach(({ slot, count, revision, poses }) => {
        if (held.get(slot) === revision) return;
        held.set(slot, revision);
        device.queue.writeBuffer(buffer, slot * flockBytes, poses as Float32Array<ArrayBuffer>, 0, count * NIGHTWING_FLOATS);
      });
    },
    draw: (encoder, view, scene, output, region) => {
      const seen = nightwingsInView(shown, view);
      if (seen.length === 0) return;
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, motions.group);
      seen.forEach(({ slot, count }) => pass.draw(NIGHTWING_VERTICES, count, 0, slot * NIGHTWINGS.each));
      pass.end();
    },
  };
}
