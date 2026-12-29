/** @central Draws the tree of light among the solids of the caves: with everything that lives on it for eyes under its crown, and on sparer wood for eyes farther off. Eyes that the rock parts from the halls cost nothing. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import type { LightTreeBody } from '../mesh/roots/light-tree-body.ts';
import { JUNGLE_VERTEX_FLOATS, type PlantBody } from '../mesh/roots/plant-body.ts';
import { seesFarHalls } from '../world/roots/far-sight.ts';
import { LIGHT_TREE } from '../world/roots/light-tree.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { LIGHT_TREE_WGSL } from './shaders/light-tree.wgsl.ts';

export const LIGHT_TREE_SEEN = { within: 250, nearWithin: 34 } as const;

export interface LightTreeDrawer {
  readonly fill: (tree: LightTreeBody) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
}

interface Laid {
  readonly vertices: GPUBuffer;
  readonly triangles: GPUBuffer;
  readonly count: number;
}

export function createLightTreeDrawer(device: GPUDevice, own: GPUBindGroupLayout, space: RootSpace): LightTreeDrawer {
  const label = 'tree of light';
  const module = shaderOf(device, { label, code: LIGHT_TREE_WGSL });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own] }),
    vertex: { module, entryPoint: 'treeVertex', buffers: [{ arrayStride: JUNGLE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'snorm8x4' }, { shaderLocation: 3, offset: 28, format: 'unorm8x4' }] }] },
    fragment: { module, entryPoint: 'treeFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const laid = ({ vertices, triangles }: PlantBody): Laid => ({ vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length });
  let shown: { readonly middle: Spot; readonly reach: number; readonly near: Laid; readonly afar: Laid } | undefined;
  return {
    fill: ({ near, afar, ball: { height, reach } }) => {
      shown = { middle: [LIGHT_TREE.at[0], LIGHT_TREE.foot + height, LIGHT_TREE.at[1]], reach, near: laid(near), afar: laid(afar) };
    },
    draw: (pass, eye, planes) => {
      if (!shown || !seesFarHalls(eye) || distanceBetween(shown.middle, eye) > LIGHT_TREE_SEEN.within + shown.reach || !sphereTouches(planes, space.worldOf(shown.middle), shown.reach)) return 0;
      const isUnderCrown = Math.hypot(eye[0] - LIGHT_TREE.at[0], eye[2] - LIGHT_TREE.at[1]) < LIGHT_TREE_SEEN.nearWithin;
      const { vertices, triangles, count } = isUnderCrown ? shown.near : shown.afar;
      pass.setPipeline(pipeline.now);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(triangles, 'uint32');
      pass.drawIndexed(count);
      return count / 3;
    },
  };
}
