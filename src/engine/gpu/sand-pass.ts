import { SAND, SAND_FLOATS } from '../world/sand-params.ts';
import { SAND_BED_FORMAT, SAND_STEP_WGSL } from './shaders/sand.wgsl.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';

export interface SandPass {
  readonly bed: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly step: (encoder: GPUCommandEncoder, sand: Float32Array) => void;
}

const CENTRE = 0;
const PREVIOUS_CENTRE = 2;
const STAMP_COUNT = 5;
const KEEP = 7;
const FACE = 4;
const FACE_BEFORE = 9;
const WEATHER_SPREAD = 14;
const WEATHER_DRIFT = 15;

function settlingOnly(sand: Float32Array): Float32Array<ArrayBuffer> {
  const settling = new Float32Array(SAND_FLOATS);
  settling.set(sand.subarray(0, SAND.headerFloats));
  settling.copyWithin(PREVIOUS_CENTRE, CENTRE, CENTRE + 2);
  settling[STAMP_COUNT] = 0;
  settling[KEEP] = 1;
  settling[WEATHER_SPREAD] = 0;
  settling[WEATHER_DRIFT] = 0;
  settling[FACE_BEFORE] = settling[FACE]!;
  return settling;
}

export function createSandPass(device: GPUDevice): SandPass {
  const texture = (label: string): GPUTexture =>
    device.createTexture({ label, size: [SAND.size, SAND.size], format: SAND_BED_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const shown = texture('sand bed').createView();
  const scratch = texture('sand bed scratch').createView();
  const layout = device.createBindGroupLayout({
    label: 'sand',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
    ],
  });
  const module = shaderOf(device, { label: 'sand', code: SAND_STEP_WGSL });
  const pipeline = renderPipeline(device, {
    label: 'sand',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SAND_BED_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const uniform = (label: string): GPUBuffer => device.createBuffer({ label, size: SAND_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const pressing = uniform('sand pressing');
  const settling = uniform('sand settling');
  const group = (buffer: GPUBuffer, source: GPUTextureView): GPUBindGroup =>
    device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: source }] });
  const passes = [
    { group: group(pressing, shown), target: scratch },
    { group: group(settling, scratch), target: shown },
  ];
  return {
    bed: shown,
    sampler: device.createSampler({ label: 'sand', addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' }),
    step: (encoder, sand) => {
      device.queue.writeBuffer(pressing, 0, sand as Float32Array<ArrayBuffer>);
      device.queue.writeBuffer(settling, 0, settlingOnly(sand));
      passes.forEach(({ group: bound, target }) => {
        const pass = encoder.beginRenderPass({ colorAttachments: [{ view: target, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, bound);
        pass.draw(3);
        pass.end();
      });
    },
  };
}
