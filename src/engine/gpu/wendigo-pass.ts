/** @central Draws the Wendigo: its mesh once, its bones once per copy, and two textures whose smaller sizes are made while they decode. Until they arrive it is drawn in plain black. */
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { WENDIGO_BONES, WENDIGO_COPIES, wendigoWgsl } from './shaders/wendigo.wgsl.ts';
import type { WendigoCopy } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export { WENDIGO_BONES, WENDIGO_COPIES } from './shaders/wendigo.wgsl.ts';

export interface WendigoMesh {
  readonly vertices: Uint8Array;
  readonly indices: Uint16Array;
  readonly colour: Uint8Array;
  readonly relief: Uint8Array;
}

export interface WendigoPass {
  readonly upload: (copies: readonly WendigoCopy[]) => void;
  readonly draw: (pass: GPURenderPassEncoder) => void;
}

const VERTEX_BYTES = 28;
const COPY_FLOATS = 8;
const BONE_BYTES = WENDIGO_BONES * DUAL_QUATERNION_FLOATS * 4;
const FLAT_RELIEF = [128, 128, 255, 255];
const BLACK = [0, 0, 0, 255];

function plainTexture(device: GPUDevice, format: GPUTextureFormat, colour: readonly number[]): GPUTexture {
  const texture = device.createTexture({ label: 'wendigo plain', size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, new Uint8Array(colour), { bytesPerRow: 4 }, [1, 1]);
  return texture;
}

async function decodedTexture(device: GPUDevice, format: GPUTextureFormat, image: Uint8Array): Promise<GPUTexture> {
  const blob = new Blob([image as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' });
  const whole = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
  const side = whole.width;
  const levels = Math.log2(side) + 1;
  const texture = device.createTexture({ label: 'wendigo skin', size: [side, side], format, mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  for (let mipLevel = 0; mipLevel < levels; mipLevel++) {
    const size = side >> mipLevel;
    const source = mipLevel === 0 ? whole : await createImageBitmap(whole, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' });
    device.queue.copyExternalImageToTexture({ source }, { texture, mipLevel }, [size, size]);
  }
  return texture;
}

export function createWendigoPass(device: GPUDevice, world: WorldResources, seed: number, mesh: WendigoMesh): WendigoPass {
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
  const module = device.createShaderModule({ label, code: wendigoWgsl(seed) });
  const pipeline = device.createRenderPipeline({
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
  let count = 0;
  return {
    upload: (shown) => {
      count = Math.min(shown.length, WENDIGO_COPIES);
      if (count === 0) return;
      shown.slice(0, count).forEach(({ bones: turns, clip, coated }, copy) => {
        device.queue.writeBuffer(bones, copy * BONE_BYTES, turns as Float32Array<ArrayBuffer>);
        copyData.set([...clip, coated, 0, 0, 0], copy * COPY_FLOATS);
      });
      device.queue.writeBuffer(copies, 0, copyData);
    },
    draw: (pass) => {
      if (count === 0) return;
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint16');
      pass.drawIndexed(mesh.indices.length, count);
    },
  };
}
