/** @central Draws one scene of the wood study: the sun's own view for shade, the surfaces, the air, the lens and the finish, in that order. A scene is only leaves, solids and a look, so every biome is drawn by the same five steps. */
import { type Capture, createCaptureTexture, readTexture } from '../../src/engine/gpu/capture.ts';
import { createGpuContext } from '../../src/engine/gpu/context.ts';
import { bakeGrit, gritSampler } from '../../src/engine/gpu/grit-bake.ts';
import { invert, lookAt, type Mat4, multiply, orthographic, perspectiveReversedInfinite } from '../../src/engine/math/mat4.ts';
import { add, scale, type Vec3 } from '../../src/engine/math/vec3.ts';
import type { StateShares } from '../../src/engine/world/day-state.ts';
import { impressionOf } from '../../src/engine/world/impressionism.ts';
import type { Flat, MistBank } from '../../src/engine/world/woodland/index.ts';
import { AIR_WGSL, GATHER_WGSL, GLOW_WGSL, GRADE_WGSL, LAMPS, SUN_VIEW_WGSL, SURFACE_WGSL } from './look.wgsl.ts';
import { type Gathered, gatherLeaves, type Run, runsSeen } from './seen.ts';
import { LEAF_FLOATS, type Paint, type Parts, SOLID_FLOATS } from '../../src/engine/mesh/woodland/parts.ts';

export interface Look {
  readonly sunWay: Vec3;
  readonly sun: Paint;
  readonly sunInAir: number;
  readonly sunShows: number;
  readonly skyHigh: Paint;
  readonly skyLow: Paint;
  readonly skyShows: number;
  readonly clouds?: number;
  readonly hours: StateShares;
  readonly spray?: { readonly at: Vec3; readonly reach: number; readonly thick: number; readonly bow: number; readonly drop: number; readonly landing: readonly [Flat, Flat] };
  readonly mist: { readonly thick: number; readonly tall: number; readonly reach: number; readonly aloft: number; readonly grain: number };
  readonly bank?: MistBank;
  readonly lamp: Paint;
  readonly lampInAir: number;
  readonly tones: { readonly shade: Paint; readonly middle: Paint; readonly light: Paint };
  readonly exposure: number;
  readonly glow: number;
  readonly rich: number;
  readonly vignette: number;
  readonly wind: number;
  readonly shadeHalf: number;
  readonly shadeMiddle: Vec3;
}

export interface Eye {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly up?: Vec3;
  readonly wide: number;
  readonly focus: number;
  readonly blur: number;
  readonly look?: Partial<Look>;
}

export interface Wood {
  readonly parts: Parts;
  readonly look: Look;
  readonly lamps: readonly (readonly [number, number, number, number])[];
}

const SUN_PIXELS = 3072;
const NEAR = 0.05;
const HDR: GPUTextureFormat = 'rgba16float';
const SCENE_FLOATS = 16 * 3 + 4 * 19 + LAMPS * 4;
const GLOWS = 6;

export interface Drawing {
  readonly show: (wood: Wood) => void;
  readonly draw: (eye: Eye, seconds: number, width: number, height: number) => void;
  readonly picture: (eye: Eye, seconds: number, width: number, height: number) => Promise<Capture>;
}

function sunView({ sunWay, shadeHalf, shadeMiddle }: Look): Mat4 {
  return multiply(orthographic(shadeHalf, shadeHalf, 0, shadeHalf * 6), lookAt(add(shadeMiddle, scale(sunWay, shadeHalf * 3)), shadeMiddle, [0, 1, 0.01]));
}

export async function createDrawing(canvas: HTMLCanvasElement): Promise<Drawing> {
  const { device, format, present } = await createGpuContext(canvas);
  const uniform = device.createBuffer({ size: SCENE_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const sunDepth = device.createTexture({ size: [SUN_PIXELS, SUN_PIXELS], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const compare = device.createSampler({ compare: 'less', magFilter: 'linear', minFilter: 'linear' });
  const smoothly = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const module = (code: string): GPUShaderModule => device.createShaderModule({ code });
  const vertexSlots = (floats: number, step: GPUVertexStepMode): GPUVertexBufferLayout => ({ arrayStride: floats * 4, stepMode: step, attributes: Array.from({ length: floats / 4 }, (_, index): GPUVertexAttribute => ({ shaderLocation: index, offset: index * 16, format: 'float32x4' })) });
  const [leafSlots, solidSlots] = [vertexSlots(LEAF_FLOATS, 'instance'), vertexSlots(SOLID_FLOATS, 'vertex')];
  const [sunModule, surface, air, gather, glow, grade] = [SUN_VIEW_WGSL, SURFACE_WGSL, AIR_WGSL, GATHER_WGSL, GLOW_WGSL, GRADE_WGSL].map(module) as [GPUShaderModule, GPUShaderModule, GPUShaderModule, GPUShaderModule, GPUShaderModule, GPUShaderModule];
  const sunPipe = (entryPoint: string, slots: GPUVertexBufferLayout) => device.createRenderPipeline({ layout: 'auto', vertex: { module: sunModule, entryPoint, buffers: [slots] }, primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 1.5 } });
  const seen = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const lit = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: seen, buffer: {} }, { binding: 1, visibility: seen, texture: { sampleType: 'depth' } }, { binding: 2, visibility: seen, sampler: { type: 'comparison' } }, { binding: 3, visibility: seen, texture: { viewDimension: '3d' } }, { binding: 4, visibility: seen, sampler: {} }] });
  const litLayout = device.createPipelineLayout({ bindGroupLayouts: [lit] });
  const surfacePipe = (vertex: string, fragment: string, buffers: GPUVertexBufferLayout[], writes = true, frays = false) => device.createRenderPipeline({ layout: litLayout, vertex: { module: surface, entryPoint: vertex, buffers }, fragment: { module: surface, entryPoint: fragment, targets: [{ format: HDR }] }, multisample: { count: 4, alphaToCoverageEnabled: frays }, depthStencil: { format: 'depth32float', depthWriteEnabled: writes, depthCompare: writes ? 'greater' : 'greater-equal' } });
  const flat = (code: GPUShaderModule, entryPoint: string, target: GPUTextureFormat, adds = false) => device.createRenderPipeline({ layout: 'auto', vertex: { module: code, entryPoint: 'cover' }, fragment: { module: code, entryPoint, targets: [{ format: target, ...(adds ? { blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } } as GPUBlendState } : {}) }] } });
  const pipes = {
    sunLeaf: sunPipe('leaf', leafSlots), sunSolid: sunPipe('solid', solidSlots),
    leaf: surfacePipe('leaf', 'leafLight', [leafSlots]), solid: surfacePipe('solid', 'solidLight', [solidSlots], true, true), sky: surfacePipe('far', 'skyLight', [], false),
    air: flat(air, 'air', HDR), gather: flat(gather, 'gather', HDR), bright: flat(glow, 'bright', HDR), down: flat(glow, 'down', HDR), up: flat(glow, 'up', HDR, true), grade: flat(grade, 'grade', format),
  };
  const bind = (pipe: GPURenderPipeline, group: number, ...resources: GPUBindingResource[]): GPUBindGroup => device.createBindGroup({ layout: pipe.getBindGroupLayout(group), entries: resources.map((resource, binding) => ({ binding, resource })) });
  const frame = { buffer: uniform };
  const [sunLeafBind, sunSolidBind] = [bind(pipes.sunLeaf, 0, frame), bind(pipes.sunSolid, 0, frame)];
  const litBind = device.createBindGroup({ layout: lit, entries: [{ binding: 0, resource: frame }, { binding: 1, resource: sunDepth }, { binding: 2, resource: compare }, { binding: 3, resource: bakeGrit(device).createView() }, { binding: 4, resource: gritSampler(device) }] });
  const upload = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ size: Math.max(16, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const sized = (width: number, height: number) => {
    const target = (w: number, h: number, targetFormat: GPUTextureFormat, sampleCount = 1): GPUTextureView => device.createTexture({ size: [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))], format: targetFormat, sampleCount, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }).createView();
    const [many, depth, picture, airs, focused] = [target(width, height, HDR, 4), target(width, height, 'depth32float', 4), target(width, height, HDR), target(width / 2, height / 2, HDR), target(width, height, HDR)];
    const glows = Array.from({ length: GLOWS }, (_, level) => target(width / 2 ** (level + 1), height / 2 ** (level + 1), HDR));
    return {
      width, height, many, depth, picture, airs, focused, glows,
      air: [bind(pipes.air, 0, frame, sunDepth, compare), bind(pipes.air, 1, depth)],
      gather: [bind(pipes.gather, 0, frame), bind(pipes.gather, 1, depth, picture, airs, smoothly)],
      bright: [bind(pipes.bright, 0, focused, smoothly)],
      downs: glows.slice(1).map((_, level) => [bind(pipes.down, 0, glows[level]!, smoothly)]),
      ups: glows.slice(1).map((below) => [bind(pipes.up, 0, below, smoothly)]),
      grade: [bind(pipes.grade, 0, frame), bind(pipes.grade, 1, focused, glows[0]!, smoothly, airs)],
    };
  };
  let targets: ReturnType<typeof sized> | undefined;
  let shown: { readonly wood: Wood; readonly gathered: Gathered; readonly leaves: GPUBuffer; readonly corners: GPUBuffer; readonly triangles: GPUBuffer; readonly drawn: number } | undefined;
  const drawInto = ({ from, to, up = [0, 1, 0], wide, focus, blur }: Eye, seconds: number, output: GPUTexture): void => {
    const { width, height } = output;
    if (!shown) return;
    const { wood: { look, lamps }, gathered, leaves, corners, triangles, drawn } = shown;
    if (targets?.width !== width || targets.height !== height) targets = sized(width, height);
    const now = targets;
    const toClip = multiply(perspectiveReversedInfinite(wide, width / height, NEAR), lookAt(from, to, up));
    const { mist, tones, spray, bank } = look;
    const { light, shade: shadeTint } = impressionOf(look.hours, 0);
    const tinted = (paint: Paint, tint: Paint): Paint => [paint[0] * tint[0], paint[1] * tint[1], paint[2] * tint[2]];
    const near = [...lamps].sort((a, b) => Math.hypot(a[0] - from[0], a[1] - from[1], a[2] - from[2]) - Math.hypot(b[0] - from[0], b[1] - from[1], b[2] - from[2])).slice(0, LAMPS);
    device.queue.writeBuffer(uniform, 0, new Float32Array([
      ...toClip, ...invert(toClip), ...sunView(look), ...from, seconds, ...look.sunWay, look.sunShows, ...tinted(look.sun, light), look.sunInAir, ...tinted(look.skyHigh, shadeTint), look.clouds ?? 0, ...tinted(look.skyLow, shadeTint), look.skyShows,
      mist.thick, mist.tall, mist.reach, mist.aloft, focus, blur, width / height, mist.grain, ...tones.shade, 0, ...tones.middle, 0, ...tones.light, 0,
      look.exposure, look.glow, look.rich, look.vignette, look.wind, near.length, 0, 0, ...look.lamp, look.lampInAir, ...light, 0, ...shadeTint, 0, ...(spray?.at ?? [0, 0, 0]), spray?.reach ?? 1, spray?.thick ?? 0, spray?.bow ?? 0, spray?.drop ?? 1, bank?.soft ?? 1, bank?.thick ?? 0, bank?.top ?? 0, bank?.rolls ?? 0, bank?.across ?? 1, ...(spray?.landing.flat() ?? [0, 0, 0, 0]), ...near.flat(),
    ]));
    const work = device.createCommandEncoder();
    const bodies = (pass: GPURenderPassEncoder, leaf: GPURenderPipeline, solid: GPURenderPipeline, leafBind: GPUBindGroup, solidBind: GPUBindGroup, runs: readonly Run[]): void => {
      pass.setPipeline(solid);
      pass.setBindGroup(0, solidBind);
      pass.setVertexBuffer(0, corners);
      pass.setIndexBuffer(triangles, 'uint32');
      pass.drawIndexed(drawn);
      pass.setPipeline(leaf);
      pass.setBindGroup(0, leafBind);
      pass.setVertexBuffer(0, leaves);
      runs.forEach(({ first, count }) => pass.draw(12, count, 0, first));
    };
    const shade = work.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: sunDepth, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    bodies(shade, pipes.sunLeaf, pipes.sunSolid, sunLeafBind, sunSolidBind, runsSeen(gathered, sunView(look)));
    shade.end();
    const surfaces = work.beginRenderPass({ colorAttachments: [{ view: now.many, resolveTarget: now.picture, loadOp: 'clear', storeOp: 'discard' }], depthStencilAttachment: { view: now.depth, depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    bodies(surfaces, pipes.leaf, pipes.solid, litBind, litBind, runsSeen(gathered, toClip));
    surfaces.setPipeline(pipes.sky);
    surfaces.setBindGroup(0, litBind);
    surfaces.draw(3);
    surfaces.end();
    const cover = (pipe: GPURenderPipeline, groups: readonly GPUBindGroup[], view: GPUTextureView, loadOp: GPULoadOp = 'clear'): void => {
      const pass = work.beginRenderPass({ colorAttachments: [{ view, loadOp, storeOp: 'store' }] });
      pass.setPipeline(pipe);
      groups.forEach((group, index) => pass.setBindGroup(index, group));
      pass.draw(3);
      pass.end();
    };
    cover(pipes.air, now.air, now.airs);
    cover(pipes.gather, now.gather, now.focused);
    cover(pipes.bright, now.bright, now.glows[0]!);
    now.downs.forEach((groups, level) => cover(pipes.down, groups, now.glows[level + 1]!));
    [...now.ups.entries()].reverse().forEach(([level, groups]) => cover(pipes.up, groups, now.glows[level]!, 'load'));
    cover(pipes.grade, now.grade, output.createView());
    device.queue.submit([work.finish()]);
  };
  return {
    show: (wood) => {
      if (shown?.wood.parts === wood.parts) {
        shown = { ...shown, wood };
        return;
      }
      const [gathered, { corners, triangles }] = [gatherLeaves(wood.parts.leaves()), wood.parts.solids()];
      [shown?.leaves, shown?.corners, shown?.triangles].forEach((buffer) => buffer?.destroy());
      shown = { wood, gathered, leaves: upload(gathered.leaves, GPUBufferUsage.VERTEX), corners: upload(corners, GPUBufferUsage.VERTEX), triangles: upload(triangles, GPUBufferUsage.INDEX), drawn: triangles.length };
    },
    draw: (eye, seconds, width, height) => drawInto(eye, seconds, present(width, height)),
    picture: async (eye, seconds, width, height) => {
      const output = createCaptureTexture(device, format, width, height);
      drawInto(eye, seconds, output);
      const taken = await readTexture(device, output);
      output.destroy();
      return taken;
    },
  };
}
