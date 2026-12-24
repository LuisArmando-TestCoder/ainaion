import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, scale } from '../math/vec3.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { FrameView } from './view.ts';
import { GLOW_TREE, glowGain, strandsShown, type TreeSite } from '../world/glow-tree.ts';
import { confine, type SceneTargets } from './scene-targets.ts';
import { computePipeline, renderPipeline } from './late-pipeline.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { glowTreeDrawWgsl, glowTreeStepWgsl } from './shaders/glow-tree.wgsl.ts';

export const GLOW_FORMAT: GPUTextureFormat = 'rgba16float';

export interface GlowTreePass {
  readonly grow: (encoder: GPUCommandEncoder, seconds: number, detail: number, rage: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Pick<FrameView, 'camera' | 'viewProjection'>, scene: SceneTargets, glow: GPUTexture, region?: ScreenRegion) => void;
  readonly settle: (seconds: number) => void;
}

const TREE_FLOATS = 16;
const WORKGROUP = 64;
const VERTICES_PER_STRAND = 2;

export function treeUniform(site: TreeSite, seconds: number, step: number, detail: number, rage: number): Float32Array<ArrayBuffer> {
  return new Float32Array([...site.base, seconds, ...site.east, step, ...site.up, glowGain(detail), ...site.north, rage]);
}

export function createGlowTreePass(device: GPUDevice, frame: GPUBuffer, site: TreeSite): GlowTreePass {
  const strands = device.createBuffer({ label: 'tree strands', size: GLOW_TREE.strands * GLOW_TREE.strandFloats * 4, usage: GPUBufferUsage.STORAGE });
  const tree = device.createBuffer({ label: 'tree', size: TREE_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const stepLayout = device.createBindGroupLayout({
    label: 'tree step',
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const stepPipeline = computePipeline(device, {
    label: 'tree step',
    layout: device.createPipelineLayout({ bindGroupLayouts: [stepLayout] }),
    compute: { module: device.createShaderModule({ label: 'tree step', code: glowTreeStepWgsl() }), entryPoint: 'grow' },
  });
  const stepGroup = device.createBindGroup({ layout: stepLayout, entries: [{ binding: 0, resource: { buffer: tree } }, { binding: 1, resource: { buffer: strands } }] });
  const drawVisibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const drawLayout = device.createBindGroupLayout({
    label: 'tree draw',
    entries: [
      { binding: 0, visibility: drawVisibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility: drawVisibility, buffer: { type: 'uniform' } },
      { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
    ],
  });
  const drawModule = device.createShaderModule({ label: 'tree draw', code: glowTreeDrawWgsl() });
  const additive: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
  const drawPipeline = renderPipeline(device, {
    label: 'tree draw',
    layout: device.createPipelineLayout({ bindGroupLayouts: [drawLayout] }),
    vertex: { module: drawModule, entryPoint: 'vertexMain' },
    fragment: { module: drawModule, entryPoint: 'fragmentMain', targets: [{ format: GLOW_FORMAT, blend: { color: additive, alpha: additive } }] },
    primitive: { topology: 'line-list' },
  });
  const groups = new WeakMap<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene);
    if (kept) return kept;
    const entries = [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: tree } }, { binding: 2, resource: { buffer: strands } }, { binding: 3, resource: scene.depth.createView() }];
    const group = device.createBindGroup({ layout: drawLayout, entries });
    groups.set(scene, group);
    return group;
  };
  let grownTo: number | undefined;
  let shown: number = GLOW_TREE.strands;
  const advance = (encoder: GPUCommandEncoder): void => {
    const pass = encoder.beginComputePass();
    pass.setPipeline(stepPipeline.now);
    pass.setBindGroup(0, stepGroup);
    pass.dispatchWorkgroups(Math.ceil(shown / WORKGROUP));
    pass.end();
  };
  const middle = add(site.base, scale(site.up, GLOW_TREE.spaceHeight / 2));
  const showsIn = ({ camera, viewProjection }: Pick<FrameView, 'camera' | 'viewProjection'>): boolean => isOverHorizon(camera, middle, GLOW_TREE.spaceHeight / 2) && sphereTouches(sidePlanes(viewProjection), middle, GLOW_TREE.spaceHeight / 2 + GLOW_TREE.canopyRadius);
  return {
    grow: (encoder, seconds, detail, rage) => {
      shown = strandsShown(detail);
      const step = Math.max(0, Math.min(GLOW_TREE.longestStep, seconds - (grownTo ?? seconds - GLOW_TREE.longestStep)));
      grownTo = seconds;
      device.queue.writeBuffer(tree, 0, treeUniform(site, seconds, step, detail, rage));
      if (step > 0) advance(encoder);
    },
    settle: (seconds) => {
      for (let settled = 0; settled < seconds; settled += GLOW_TREE.longestStep) {
        const encoder = device.createCommandEncoder();
        device.queue.writeBuffer(tree, 0, treeUniform(site, (grownTo ?? 0) + settled, GLOW_TREE.longestStep, 1, 0));
        advance(encoder);
        device.queue.submit([encoder.finish()]);
      }
    },
    draw: (encoder, view, scene, glow, region) => {
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: glow.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      confine(pass, region, glow);
      if (showsIn(view)) {
        pass.setPipeline(drawPipeline.now);
        pass.setBindGroup(0, groupFor(scene));
        pass.draw(VERTICES_PER_STRAND * shown);
      }
      pass.end();
    },
  };
}
