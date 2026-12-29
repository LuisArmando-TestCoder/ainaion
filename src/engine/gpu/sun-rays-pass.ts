/** @central Keeps one small picture of each whale as the sun sees it, and the beams they stand in, ready for the sky to read. A whale whose beam no viewer could see is not drawn. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { Vec3 } from '../math/vec3.ts';
import { BEAM_FLOATS, packBeam, SUN_RAYS } from '../world/sun-rays.ts';
import { type Whale, WHALES } from '../world/space-whale.ts';
import { whaleShadeWgsl } from './shaders/sun-rays.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface WhaleGeometry {
  readonly layout: GPUBindGroupLayout;
  readonly group: () => GPUBindGroup;
  readonly vertexLayout: GPUVertexBufferLayout;
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly indexCount: number;
}

export interface SunRays {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export interface SunRaysPass extends SunRays {
  readonly upload: (order: readonly number[], seconds: number, sun: Vec3, eye: Vec3) => void;
  readonly shade: (encoder: GPUCommandEncoder) => void;
  readonly show: (isShown: boolean) => void;
}

const SHADE_FORMAT: GPUTextureFormat = 'r8unorm';
const NOTHING = { r: 0, g: 0, b: 0, a: 0 };

export function createSunRaysPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, herd: readonly Whale[], whales: WhaleGeometry): SunRaysPass {
  const label = 'sun rays';
  const beams = new Float32Array(WHALES.length * BEAM_FLOATS);
  const uniform = device.createBuffer({ label, size: beams.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shades = device.createTexture({ label, size: [SUN_RAYS.shadeCells, SUN_RAYS.shadeCells, WHALES.length], format: SHADE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const layers = WHALES.map((_, layer) => shades.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1 }));
  const beamLayout = device.createBindGroupLayout({ label: 'whale shade', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'uniform' } }] });
  const beamGroup = device.createBindGroup({ label: 'whale shade', layout: beamLayout, entries: [{ binding: 0, resource: { buffer: uniform } }] });
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility, texture: { sampleType: 'float', viewDimension: '2d-array' } },
      { binding: 2, visibility, sampler: { type: 'filtering' } },
    ],
  });
  const sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: uniform } }, { binding: 1, resource: shades.createView({ dimension: '2d-array' }) }, { binding: 2, resource: sampler }] });
  const module = shaderOf(device, { label: 'whale shade', code: whaleShadeWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label: 'whale shade',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, whales.layout, beamLayout] }),
    vertex: { module, entryPoint: 'shadeVertex', buffers: [whales.vertexLayout] },
    fragment: { module, entryPoint: 'shadeFragment', targets: [{ format: SHADE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
  });
  let isOn = true;
  let shown: readonly number[] = [];
  return {
    layout,
    group,
    show: (isShown) => {
      isOn = isShown;
    },
    upload: (order, seconds, sun, eye) => {
      beams.fill(0);
      shown = isOn ? order.map((index, slot) => (packBeam(herd[index]!, seconds, sun, eye, beams, slot) > 0 ? slot : -1)).filter((slot) => slot >= 0) : [];
      device.queue.writeBuffer(uniform, 0, beams);
    },
    shade: (encoder) => {
      shown.forEach((slot) => {
        const pass = encoder.beginRenderPass({ label: 'whale shade', colorAttachments: [{ view: layers[slot]!, loadOp: 'clear', storeOp: 'store', clearValue: NOTHING }] });
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, world.group);
        pass.setBindGroup(1, whales.group());
        pass.setBindGroup(2, beamGroup);
        pass.setVertexBuffer(0, whales.vertices);
        pass.setIndexBuffer(whales.indices, 'uint16');
        pass.drawIndexed(whales.indexCount, 1, 0, 0, slot);
        pass.end();
      });
    },
  };
}
