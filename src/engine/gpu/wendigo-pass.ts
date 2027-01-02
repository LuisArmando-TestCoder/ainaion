/** @central Draws the Wendigo: its mesh once, its bones once per copy, and two textures whose smaller sizes are made while they decode. Until they arrive it is drawn in plain black. */
import { ballOf, type MeshBall } from '../mesh/measured.ts';
import type { Picture } from '../world/in-view.ts';
import { posedBall, seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import { decodedTexture, plainTexture } from './picture-texture.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { WENDIGO_BONES, WENDIGO_COPIES, wendigoWgsl } from './shaders/wendigo.wgsl.ts';
import type { WendigoCopy } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export { WENDIGO_BONES, WENDIGO_COPIES } from './shaders/wendigo.wgsl.ts';

export interface WendigoMesh {
  readonly vertices: Uint8Array;
  readonly indices: Uint16Array;
  readonly colour: Uint8Array;
  readonly relief: Uint8Array;
}

export interface WendigoPass {
  readonly upload: (copies: readonly WendigoCopy[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Picture) => void;
}

const VERTEX_BYTES = 28;
const COPY_FLOATS = 8;
const BONE_BYTES = WENDIGO_BONES * DUAL_QUATERNION_FLOATS * 4;
const FLAT_RELIEF = [128, 128, 255, 255];
const BLACK = [0, 0, 0, 255];

export function createWendigoPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, mesh: WendigoMesh): WendigoPass {
  const label = 'wendigo';
  const filled = (data: Uint8Array | Uint16Array, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.ceil(data.byteLength / 4) * 4, usage, mappedAtCreation: true });
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    buffer.unmap();
    return buffer;
  };
  const vertices = filled(mesh.vertices, GPUBufferUsage.VERTEX);
  const indices = filled(mesh.indices, GPUBufferUsage.INDEX);
  const bones = device.createBuffer({ label, size: BONE_BYTES * WENDIGO_COPIES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const copyData = new Float32Array(COPY_FLOATS * WENDIGO_COPIES);
  const copies = device.createBuffer({ label, size: copyData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', maxAnisotropy: 4 });
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility, buffer: { type: 'uniform' } },
      { binding: 2, visibility, texture: { sampleType: 'float' } },
      { binding: 3, visibility, texture: { sampleType: 'float' } },
      { binding: 4, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const module = shaderOf(device, { label, code: wendigoWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: {
      module,
      entryPoint: 'wendigoVertex',
      buffers: [{
        arrayStride: VERTEX_BYTES,
        attributes: [
          { shaderLocation: 0, offset: 0, format: 'float32x3' },
          { shaderLocation: 1, offset: 12, format: 'snorm8x4' },
          { shaderLocation: 2, offset: 16, format: 'unorm16x2' },
          { shaderLocation: 3, offset: 20, format: 'uint8x4' },
          { shaderLocation: 4, offset: 24, format: 'unorm8x4' },
        ],
      }],
    },
    fragment: { module, entryPoint: 'wendigoFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const groupWith = (colour: GPUTexture, relief: GPUTexture): GPUBindGroup =>
    device.createBindGroup({
      label,
      layout,
      entries: [{ binding: 0, resource: { buffer: bones } }, { binding: 1, resource: { buffer: copies } }, { binding: 2, resource: colour.createView() }, { binding: 3, resource: relief.createView() }, { binding: 4, resource: sampler }],
    });
  let group = groupWith(plainTexture(device, 'rgba8unorm-srgb', BLACK), plainTexture(device, 'rgba8unorm', FLAT_RELIEF));
  void Promise.all([decodedTexture(device, 'rgba8unorm-srgb', mesh.colour), decodedTexture(device, 'rgba8unorm', mesh.relief)]).then(([colour, relief]) => {
    group = groupWith(colour, relief);
  });
  const rest = ballOf(new Float32Array(mesh.vertices.slice().buffer), VERTEX_BYTES / 4);
  let balls: readonly MeshBall[] = [];
  return {
    upload: (shown) => {
      const drawn = shown.slice(0, WENDIGO_COPIES);
      balls = drawn.map(({ bones: turns }) => posedBall(turns, rest));
      if (drawn.length === 0) return;
      drawn.forEach(({ bones: turns, clip, coated }, copy) => {
        device.queue.writeBuffer(bones, copy * BONE_BYTES, turns as Float32Array<ArrayBuffer>);
        copyData.set([...clip, coated, 0, 0, 0], copy * COPY_FLOATS);
      });
      device.queue.writeBuffer(copies, 0, copyData);
    },
    draw: (pass, view) => {
      const runs = seenRuns(view, balls);
      if (runs.length === 0) return;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      runs.forEach(({ first, count }) => pass.drawIndexed(mesh.indices.length, count, 0, 0, first));
    },
  };
}
