/** @central Draws the flying lens where it hangs or flies, as one square before the eye in which its shape is traced; nothing is drawn while it lies in its telescope, while somebody looks out of it, or where it is too small to be seen. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { FLYING_LENS_BODY, FLYING_LENS_ROW_FLOATS } from '../world/flying-lens-row.ts';
import { inPicture } from '../world/in-view.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { flyingLensWgsl } from './shaders/flying-lens.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const FLYING_LENS_SEEN = { within: 260 } as const;

export interface FlyingLensPass {
  readonly upload: (row: Float32Array | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

const CORNERS = 6;

export function createFlyingLensPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): FlyingLensPass {
  const module = shaderOf(device, { label: 'flying lens', code: flyingLensWgsl(plan) });
  const rowLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
  const placed = device.createBuffer({ label: 'placed flying lens', size: FLYING_LENS_ROW_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const group = device.createBindGroup({ layout: rowLayout, entries: [{ binding: 0, resource: { buffer: placed } }] });
  const pipeline = renderPipeline(device, {
    label: 'flying lens',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, rowLayout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let middle: Vec3 | null = null;

  return {
    upload: (row) => {
      middle = row ? [row[0]!, row[1]!, row[2]!] : null;
      if (row) device.queue.writeBuffer(placed, 0, row as Float32Array<ArrayBuffer>, 0, FLYING_LENS_ROW_FLOATS);
    },
    draw: (pass, view) => {
      if (!middle || distanceBetween(middle, view.camera) > FLYING_LENS_SEEN.within) return 0;
      if (!inPicture(view.viewProjection)(middle, FLYING_LENS_BODY.reach)) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.draw(CORNERS);
      return CORNERS / 3;
    },
  };
}
