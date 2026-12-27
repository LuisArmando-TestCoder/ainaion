/** @central Keeps the weather of a giant planet running beside the picture: it is stirred up over the first frames, a few steps in each, and from then on takes one step every few seconds while a sky slides its colours along the wind in between. */
import type { PlanetSky } from '../world/planet-sky.ts';
import { computePipeline } from './late-pipeline.ts';
import { carryWgsl, GIANT_WEATHER, settleWgsl, spinWgsl } from './shaders/giant-weather.wgsl.ts';

export interface GiantWeather {
  readonly view: GPUTextureView;
  readonly sampler: GPUSampler;
  readonly blow: (seconds: number) => void;
  readonly settleDown: () => void;
}

const W = GIANT_WEATHER;

export function createGiantWeather(device: GPUDevice, sky: PlanetSky): GiantWeather {
  const label = 'giant weather';
  const visibility = GPUShaderStage.COMPUTE;
  const usage = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST;
  const pictureOf = (size: readonly [number, number], format: GPUTextureFormat): GPUTexture => device.createTexture({ label, size: [...size], format, usage });
  const flows = [pictureOf(W.flow, 'rg32float'), pictureOf(W.flow, 'rg32float')].map((picture) => picture.createView());
  const [shown, carried] = [pictureOf(W.colours, 'rgba16float'), pictureOf(W.colours, 'rgba16float')];
  const sampler = device.createSampler({ label, addressModeU: 'repeat', addressModeV: 'clamp-to-edge', magFilter: 'linear', minFilter: 'linear' });
  const stepped = device.createBuffer({ label, size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const writes = (format: GPUTextureFormat): GPUBindGroupLayoutEntry => ({ binding: 1, visibility, storageTexture: { access: 'write-only', format } });
  const readsFlow: GPUBindGroupLayoutEntry = { binding: 0, visibility, texture: { sampleType: 'unfilterable-float' } };
  const readsStep: GPUBindGroupLayoutEntry = { binding: 2, visibility, buffer: { type: 'uniform' } };
  const flowLayout = device.createBindGroupLayout({ label, entries: [readsFlow, writes('rg32float'), readsStep] });
  const carryLayout = device.createBindGroupLayout({ label, entries: [readsFlow, writes('rgba16float'), readsStep, { binding: 3, visibility, texture: { sampleType: 'float' } }, { binding: 4, visibility, sampler: { type: 'filtering' } }] });
  const flowGroups = [0, 1].map((from) => device.createBindGroup({ label, layout: flowLayout, entries: [{ binding: 0, resource: flows[from]! }, { binding: 1, resource: flows[1 - from]! }, { binding: 2, resource: { buffer: stepped } }] }));
  const carryGroups = flows.map((flow) => device.createBindGroup({ label, layout: carryLayout, entries: [{ binding: 0, resource: flow }, { binding: 1, resource: carried!.createView() }, { binding: 2, resource: { buffer: stepped } }, { binding: 3, resource: shown!.createView() }, { binding: 4, resource: sampler }] }));
  const compiled = (code: string, layout: GPUBindGroupLayout, ...entries: readonly string[]) => {
    const module = device.createShaderModule({ label, code });
    return entries.map((entryPoint) => computePipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module, entryPoint } }));
  };
  const [begin, spin] = compiled(spinWgsl(sky), flowLayout, 'begin', 'spin');
  const [settle] = compiled(settleWgsl(sky), flowLayout, 'settle');
  const [carry] = compiled(carryWgsl(sky), carryLayout, 'carry');
  let current = 0;
  let steps = 0;
  let blownAt = 0;
  const take = (): void => {
    device.queue.writeBuffer(stepped, 0, new Uint32Array([steps, 0, 0, 0]));
    const encoder = device.createCommandEncoder({ label });
    const pass = encoder.beginComputePass({ label });
    const run = (pipeline: GPUComputePipeline, group: GPUBindGroup, [wide, tall]: readonly [number, number]): void => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(wide / W.group, tall / W.group);
    };
    const flowOn = (pipeline: GPUComputePipeline): void => {
      run(pipeline, flowGroups[current]!, W.flow);
      current = 1 - current;
    };
    if (steps > 0) run(carry!.now, carryGroups[current]!, W.colours);
    flowOn((steps > 0 ? spin! : begin!).now);
    for (let round = 0; round < W.settles; round++) flowOn(settle!.now);
    if (steps === 0) run(carry!.now, carryGroups[current]!, W.colours);
    pass.end();
    encoder.copyTextureToTexture({ texture: carried! }, { texture: shown! }, [...W.colours]);
    device.queue.submit([encoder.finish()]);
    steps += 1;
  };
  const stir = (most: number): void => {
    for (let left = Math.min(most, W.stepsBefore - steps); left > 0; left--) take();
  };
  return {
    view: shown!.createView(),
    sampler,
    settleDown: () => stir(W.stepsBefore),
    blow: (seconds) => {
      if (steps < W.stepsBefore) return stir(W.stepsAtOnce);
      const due = Math.floor(seconds / W.secondsApart);
      if (due === blownAt) return;
      blownAt = due;
      take();
    },
  };
}
