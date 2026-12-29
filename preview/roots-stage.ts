/** @central The small stage on which something of the land of stone roots is judged alone: the light, the uniforms and the bindings of that land under a plain sky, and none of the rest of the planet. A preview says what stands on it by drawing into the pass it is handed. */
import { createCloudNoise } from '../src/engine/gpu/cloud-noise.ts';
import { createCaptureTexture, readTexture } from '../src/engine/gpu/capture.ts';
import { renderPipeline } from '../src/engine/gpu/late-pipeline.ts';
import { createGpuContext } from '../src/engine/gpu/context.ts';
import { createTreeShadeMap } from '../src/engine/gpu/tree-shade.ts';
import { FRAME } from '../src/engine/gpu/frame-layout.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from '../src/engine/gpu/scene-targets.ts';
import { ROOTS_FRAME } from '../src/engine/gpu/shaders/roots.wgsl.ts';
import { aheadPlane, type Plane, sidePlanes } from '../src/engine/math/frustum.ts';
import { invert, lookAt, multiply, perspectiveReversedInfinite } from '../src/engine/math/mat4.ts';
import { add, normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { ROOT_SPACE, rootSpace } from '../src/engine/world/roots/root-space.ts';

export const STAGE = { sun: [0.5, 0.62, -0.6], sunlight: [3.4, 2.9, 2.2], sky: [0.3, 0.36, 0.5], seconds: 12, spread: 0.9, near: 0.05 } as const;

export interface Air {
  readonly low: readonly [number, number, number];
  readonly high: readonly [number, number, number];
  readonly clearTo: number;
  readonly thins: number;
  readonly day: number;
  readonly exposure: number;
}

export const OPEN_AIR: Air = { low: [0.85, 0.82, 0.74], high: [0.3, 0.45, 0.72], clearTo: 14, thins: 260, day: 1, exposure: 1 };

const finishWgsl = ({ low, high, clearTo, thins, exposure }: Air): string => `
@group(0) @binding(0) var color: texture_2d<f32>;
@group(0) @binding(1) var depth: texture_depth_2d;
@vertex fn cover(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  return vec4f(f32(index & 1u) * 4.0 - 1.0, f32(index >> 1u) * 4.0 - 1.0, 0.0, 1.0);
}
@fragment fn finish(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let spot = vec2i(at.xy);
  let deep = textureLoad(depth, spot, 0);
  let sky = mix(vec3f(${low.join()}), vec3f(${high.join()}), clamp(1.0 - at.y / f32(textureDimensions(color).y) * 1.3, 0.0, 1.0));
  let metres = ${STAGE.near} / max(deep, 1e-6);
  let mist = select(1.0 - exp(-max(metres - ${clearTo.toFixed(1)}, 0.0) / ${thins.toFixed(1)}), 1.0, deep == 0.0);
  let seen = mix(textureLoad(color, spot, 0).rgb * ${exposure.toFixed(3)}, sky, mist);
  let toned = (seen * (2.51 * seen + 0.03)) / (seen * (2.43 * seen + 0.59) + 0.14);
  return vec4f(pow(clamp(toned, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}
`;

export interface Seen {
  readonly pass: GPURenderPassEncoder;
  readonly from: Vec3;
  readonly planes: readonly Plane[];
}

export interface Sight {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly being?: Vec3 | undefined;
  readonly width: number;
  readonly height: number;
}

export async function openRootsStage(air: Air) {
  const { device } = await createGpuContext(document.createElement('canvas'));
  device.addEventListener('uncapturederror', ({ error }) => console.log(`Invalid: ${error.message}`));
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: VERTEX | FRAGMENT, buffer: {} },
    { binding: 1, visibility: VERTEX | FRAGMENT, buffer: {} },
    { binding: 2, visibility: VERTEX | FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 3, visibility: VERTEX | FRAGMENT, sampler: {} },
    { binding: 4, visibility: FRAGMENT, texture: {} },
    { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' } },
    { binding: 6, visibility: VERTEX | FRAGMENT, texture: {} },
    { binding: 7, visibility: VERTEX | FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 11, visibility: VERTEX | FRAGMENT, buffer: {} },
    { binding: 12, visibility: VERTEX | FRAGMENT, texture: { sampleType: 'depth', viewDimension: '2d-array' } },
    { binding: 13, visibility: VERTEX | FRAGMENT, sampler: { type: 'comparison' } },
  ] });
  const uniform = (floats: number): GPUBuffer => device.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const [frame, roots] = [uniform(FRAME.floats), uniform(ROOTS_FRAME.floats)];
  const blank = (format: GPUTextureFormat, size: number): GPUTextureView => device.createTexture({ size: [size, size], format, usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
  const repeating = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const noise = createCloudNoise(device, 7);
  const noShade = createTreeShadeMap(device);
  const own = device.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: roots } }, { binding: 2, resource: noise.shape.createView() }, { binding: 3, resource: repeating }, { binding: 4, resource: blank('r8unorm', 1) }, { binding: 5, resource: blank('rg32float', 64) }, { binding: 6, resource: blank('rgba8unorm', 1) }, { binding: 7, resource: noise.grit.createView() }, { binding: 11, resource: { buffer: noShade.lens } }, { binding: 12, resource: noShade.view }, { binding: 13, resource: noShade.sampler }] });
  const depthStencil: GPUDepthStencilState = { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' };
  const drawnBy = (label: string, code: string, [vertexMain, fragmentMain]: readonly [string, string], buffers: GPUVertexBufferLayout[], groups: GPUBindGroupLayout[]) => {
    const module = device.createShaderModule({ label, code });
    return renderPipeline(device, { label, layout: device.createPipelineLayout({ bindGroupLayouts: groups }), vertex: { module, entryPoint: vertexMain, buffers }, fragment: { module, entryPoint: fragmentMain, targets: [{ format: SCENE_FORMAT }] }, primitive: { topology: 'triangle-list' }, depthStencil });
  };
  const finishModule = device.createShaderModule({ code: finishWgsl(air) });
  const finish = renderPipeline(device, { label: 'finish', layout: 'auto', vertex: { module: finishModule, entryPoint: 'cover' }, fragment: { module: finishModule, entryPoint: 'finish', targets: [{ format: 'rgba8unorm' }] } });
  const filled = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: Math.max(32, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const space = rootSpace({ foot: [0, 600, 0], inward: [0, 0, 1] });
  const write = (struct: typeof FRAME, buffer: GPUBuffer, values: Readonly<Record<string, readonly number[]>>): void => {
    const data = new Float32Array(struct.floats);
    Object.entries(values).forEach(([name, value]) => data.set(value, struct.offsets[name]));
    device.queue.writeBuffer(buffer, 0, data);
  };
  const shoot = async ({ from, to, being = [0, -900, 0], width, height }: Sight, drawOn: (seen: Seen) => number) => {
    const world = space.worldOf(from);
    const view = multiply(perspectiveReversedInfinite(STAGE.spread, width / height, STAGE.near), lookAt(world, space.worldOf(to), normalize(world)));
    const sun = normalize(STAGE.sun);
    const turned = normalize(add(add(scale(space.across, sun[0]), scale(space.up, sun[1])), scale(space.inward, sun[2])));
    write(FRAME, frame, { viewProjection: [...view], inverseViewProjection: [...invert(view)], camera: [...world, STAGE.seconds], sun: [...turned, 1], windCentre: [...space.up, 0], windEast: [...space.across, 0], clip: [0, 0, 0, 1], screen: [width, height, 0, 0] });
    write(ROOTS_FRAME, roots, { up: [...space.up, ROOT_SPACE.radius], across: [...space.across, air.day], inward: [...space.inward, 1], eye: [...from, 0], being: [...being, 0], sunWay: [...sun, 0], sunAcross: [...normalize([sun[2], 0, -sun[0]]), 0], sunlight: [...scale(STAGE.sunlight, air.day), 1], skyFill: [...scale(STAGE.sky, air.day), 0] });
    const target2d = (format: GPUTextureFormat): GPUTexture => device.createTexture({ size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const [color, depth, output] = [target2d(SCENE_FORMAT), target2d(DEPTH_FORMAT), createCaptureTexture(device, 'rgba8unorm', width, height)];
    const work = device.createCommandEncoder();
    const pass = work.beginRenderPass({ colorAttachments: [{ view: color.createView(), loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setBindGroup(0, own);
    const drawn = drawOn({ pass, from, planes: [...sidePlanes(view), aheadPlane(view)] });
    pass.end();
    const last = work.beginRenderPass({ colorAttachments: [{ view: output.createView(), loadOp: 'clear', storeOp: 'store' }] });
    last.setPipeline(finish.now);
    last.setBindGroup(0, device.createBindGroup({ layout: finish.now.getBindGroupLayout(0), entries: [{ binding: 0, resource: color.createView() }, { binding: 1, resource: depth.createView() }] }));
    last.draw(3);
    last.end();
    device.queue.submit([work.finish()]);
    const { rgba } = await readTexture(device, output);
    [color, depth].forEach((texture) => texture.destroy());
    const paper = Object.assign(document.createElement('canvas'), { width, height });
    paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
    return { picture: paper.toDataURL('image/png'), drawn };
  };
  return { device, layout, space, drawnBy, filled, shoot };
}

export async function presentStage(name: string, open: () => Promise<object>): Promise<void> {
  try {
    Object.assign(window, { [name]: await open() });
    document.body.dataset.state = 'ready';
  } catch (problem) {
    console.log(problem instanceof Error ? problem.stack : problem);
    document.body.dataset.state = 'failed';
  }
}
