/** @central Draws the staff glider in the ground pass: one shape, placed by one row. Its points are sent again only while it opens or shuts; in flight the shader alone moves the cloth. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { farthestFrom } from '../mesh/measured.ts';
import { createGliderShape, GLIDER_VERTEX_FLOATS } from '../mesh/glider-mesh.ts';
import { GLIDER_ROW, GLIDER_ROW_FLOATS } from '../world/glider.ts';
import type { Flyer } from '../world/sun-rays.ts';
import { seenBy } from '../world/in-view.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { gliderWgsl } from './shaders/glider.wgsl.ts';
import { GLIDER_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const GLIDER_SEEN = { billows: 1.1, within: 420, casts: [0.5, 0.95] } as const;

export interface GliderPass {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (row: Float32Array | undefined) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => number;
}

export const isWingOpen = (row: Float32Array | undefined): boolean => row !== undefined && row[GLIDER_ROW.shown]! > 0 && row[GLIDER_ROW.spread]! > 0.5;

export function createGliderPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): GliderPass {
  const shape = createGliderShape();
  const reach = farthestFrom([0, 0, 0], createGliderShape(1).vertices, GLIDER_VERTEX_FLOATS) * GLIDER_SEEN.billows;
  const vertices = device.createBuffer({ label: 'glider', size: shape.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const indices = device.createBuffer({ label: 'glider', size: shape.indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vertices, 0, shape.vertices);
  device.queue.writeBuffer(indices, 0, shape.indices as Uint32Array<ArrayBuffer>);
  const module = shaderOf(device, { label: 'glider', code: gliderWgsl(plan) });
  const rowLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } }] });
  const placed = device.createBuffer({ label: 'placed glider', size: GLIDER_ROW_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const group = device.createBindGroup({ layout: rowLayout, entries: [{ binding: 0, resource: { buffer: placed } }] });
  const points: GPUVertexBufferLayout = { arrayStride: GLIDER_VERTEX_FLOATS * 4, attributes: [0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })) };
  const pipeline = renderPipeline(device, {
    label: 'glider',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, rowLayout] }),
    vertex: { module, entryPoint: 'vertexMain', buffers: [points] },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  let spreadShown = 0;
  let middle: Vec3 | null = null;
  let aloft: readonly Flyer[] = [];

  return {
    silhouettes: {
      part: 'glider',
      code: GLIDER_SILHOUETTE_WGSL,
      layout: rowLayout,
      buffers: [points],
      forms: [{
        group: () => group,
        draw: (pass) => {
          pass.setVertexBuffer(0, vertices);
          pass.setIndexBuffer(indices, 'uint32');
          pass.drawIndexed(shape.indices.length);
        },
      }],
      flyers: () => aloft,
    },
    upload: (row) => {
      middle = row && row[GLIDER_ROW.shown]! > 0 ? [row[GLIDER_ROW.at]!, row[GLIDER_ROW.at + 1]!, row[GLIDER_ROW.at + 2]!] : null;
      aloft = [];
      if (!row || !middle) return;
      const spread = row[GLIDER_ROW.spread]!;
      const turn = [row[GLIDER_ROW.turn]!, row[GLIDER_ROW.turn + 1]!, row[GLIDER_ROW.turn + 2]!, row[GLIDER_ROW.turn + 3]!] as const;
      const share = smoothstep(...GLIDER_SEEN.casts, spread);
      if (share > 0) aloft = [{ at: middle, heading: rotateByQuaternion(turn, [0, 0, 1]), back: rotateByQuaternion(turn, [0, 1, 0]), metres: 2 * reach, grain: 0.83, haze: 1, lands: true, share, which: 0 }];
      if (spread !== spreadShown) {
        shape.reshape(spread);
        device.queue.writeBuffer(vertices, 0, shape.vertices);
        spreadShown = spread;
      }
      device.queue.writeBuffer(placed, 0, row as Float32Array<ArrayBuffer>, 0, GLIDER_ROW_FLOATS);
    },
    draw: (pass, view) => {
      if (!middle || distanceBetween(middle, view.camera) > GLIDER_SEEN.within) return 0;
      if (!seenBy(view)(middle, reach)) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      pass.drawIndexed(shape.indices.length);
      return shape.indices.length / 3;
    },
  };
}
