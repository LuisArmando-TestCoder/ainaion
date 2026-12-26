import { sidePlanes, sphereTouches } from '../math/frustum.ts';
import { add, scale } from '../math/vec3.ts';
import { isOverHorizon } from '../world/over-horizon.ts';
import type { FrameView } from './view.ts';
import { filamentsShown, GLOW_TREE, glowGain, treeLines, type TreeSite } from '../world/glow-tree.ts';
import { confine, type SceneTargets } from './scene-targets.ts';
import { renderPipeline } from './late-pipeline.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { glowTreeDrawWgsl, POINTS_PER_FILAMENT } from './shaders/glow-tree.wgsl.ts';

export const GLOW_FORMAT: GPUTextureFormat = 'rgba16float';

export interface GlowTreePass {
  readonly shine: (seconds: number, detail: number, rage: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Pick<FrameView, 'camera' | 'viewProjection'>, scene: SceneTargets, glow: GPUTexture, region?: ScreenRegion) => void;
}

const TREE_FLOATS = 16;

export function treeUniform(site: TreeSite, seconds: number, detail: number, rage: number): Float32Array<ArrayBuffer> {
  const beat = ((seconds * GLOW_TREE.riseSpeed) / GLOW_TREE.beatMetres) % 1;
  return new Float32Array([...site.base, seconds, ...site.east, beat, ...site.up, glowGain(detail), ...site.north, rage]);
}

export function createGlowTreePass(device: GPUDevice, frame: GPUBuffer, site: TreeSite): GlowTreePass {
  const { lines, filaments, reach } = treeLines();
  const stored = (label: string, numbers: readonly number[]): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: numbers.length * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, new Float32Array(numbers));
    return buffer;
  };
  const lineBuffer = stored('tree lines', lines.flatMap((line) => line.flatMap(({ out, up, beats, light }) => [out, up, beats, light])));
  const filamentBuffer = stored('tree filaments', filaments.flatMap(({ line, angle, own, channel }) => [line, angle, own, channel]));
  const tree = device.createBuffer({ label: 'tree', size: TREE_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const drawVisibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const drawLayout = device.createBindGroupLayout({
    label: 'tree draw',
    entries: [
      { binding: 0, visibility: drawVisibility, buffer: { type: 'uniform' } },
      { binding: 1, visibility: drawVisibility, buffer: { type: 'uniform' } },
      { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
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
    const entries = [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: tree } }, { binding: 2, resource: { buffer: lineBuffer } }, { binding: 3, resource: { buffer: filamentBuffer } }, { binding: 4, resource: scene.depth.createView() }];
    const group = device.createBindGroup({ layout: drawLayout, entries });
    groups.set(scene, group);
    return group;
  };
  let shown = filamentsShown(1);
  const middle = add(site.base, scale(site.up, reach.middle));
  const showsIn = ({ camera, viewProjection }: Pick<FrameView, 'camera' | 'viewProjection'>): boolean => isOverHorizon(camera, middle, reach.radius) && sphereTouches(sidePlanes(viewProjection), middle, reach.radius);
  return {
    shine: (seconds, detail, rage) => {
      shown = filamentsShown(detail);
      device.queue.writeBuffer(tree, 0, treeUniform(site, seconds, detail, rage));
    },
    draw: (encoder, view, scene, glow, region) => {
      const pass = encoder.beginRenderPass({ colorAttachments: [{ view: glow.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      confine(pass, region, glow);
      if (showsIn(view)) {
        pass.setPipeline(drawPipeline.now);
        pass.setBindGroup(0, groupFor(scene));
        pass.draw(POINTS_PER_FILAMENT * shown);
      }
      pass.end();
    },
  };
}
