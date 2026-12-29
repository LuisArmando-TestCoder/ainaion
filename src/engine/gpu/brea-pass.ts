/** @central Draws brea and its smoke in black over a composited view, reading the scene's depth to lie on the ground and to pass behind things. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { add, distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { type SeesBall, seenBy, type ViewingLens } from '../world/in-view.ts';
import { confine, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { BREA_LOOK, breaWgsl, RIBBON_VERTICES } from './shaders/brea.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import type { ScreenRegion } from '../world/portal.ts';

type Point = readonly [number, number, number];

export interface BlotInstance {
  readonly from: Point;
  readonly to: Point;
  readonly fromRadius: number;
  readonly toRadius: number;
  readonly wet: number;
  readonly smoke: number;
  readonly smokeMetres: number;
  readonly seed: number;
}

export const BLOT_FLOATS = 12;
export const MOST_BLOTS = 96;

export function packBlots(blots: readonly BlotInstance[], out: Float32Array): number {
  const count = Math.min(blots.length, MOST_BLOTS);
  blots.slice(0, count).forEach(({ from, to, fromRadius, toRadius, wet, smoke, smokeMetres, seed }, index) => out.set([...from, fromRadius, ...to, toRadius, wet, smoke, smokeMetres, seed], index * BLOT_FLOATS));
  return count;
}

const SMOKE_LEANS = 1.1;
const SPREADS = 3;

export function blotsShow(packed: Float32Array, count: number, sees: SeesBall): boolean {
  return Array.from({ length: count }, (_, index) => packed.subarray(index * BLOT_FLOATS, (index + 1) * BLOT_FLOATS)).some((blot) => {
    const [x, y, z, radius, tipX, tipY, tipZ, tipRadius, , , smokeMetres] = blot;
    const [from, to]: readonly [Vec3, Vec3] = [[x!, y!, z!], [tipX!, tipY!, tipZ!]];
    const middle = scale(add(from, to), 0.5);
    return sees(middle, 1 + distanceBetween(from, to) + SPREADS * Math.max(radius!, tipRadius!) + SMOKE_LEANS * smokeMetres!);
  });
}

export interface BreaPass {
  readonly upload: (blots: Float32Array, count: number) => void;
  readonly draw: (encoder: GPUCommandEncoder, lens: ViewingLens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

const CUBE_VERTICES = 36;
const DARKENS: GPUBlendState = { color: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function createBreaPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): BreaPass {
  const module = shaderOf(device, { label: 'brea', code: breaWgsl(plan, MOST_BLOTS) });
  const buffer = device.createBuffer({ label: 'brea blots', size: MOST_BLOTS * BLOT_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const visibility = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'brea',
    entries: [
      { binding: 0, visibility, buffer: { type: 'read-only-storage' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
    ],
  });
  const pipelineOf = (label: string, vertex: string, fragment: string, primitive: GPUPrimitiveState): Late<GPURenderPipeline> =>
    renderPipeline(device, {
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
      vertex: { module, entryPoint: vertex },
      fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, blend: DARKENS }] },
      primitive,
    });
  const liquid = pipelineOf('brea liquid', 'liquidVertex', 'liquidFragment', { topology: 'triangle-list', cullMode: 'front' });
  const smoke = pipelineOf('brea smoke', 'smokeVertex', 'smokeFragment', { topology: 'triangle-strip', cullMode: 'none' });
  const groups = new WeakMap<SceneTargets, GPUBindGroup>();
  const groupFor = (scene: SceneTargets): GPUBindGroup => {
    const kept = groups.get(scene) ?? device.createBindGroup({ label: 'brea', layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: scene.depth.createView() }] });
    groups.set(scene, kept);
    return kept;
  };
  let count = 0;
  let laid: Float32Array = new Float32Array(0);
  return {
    upload: (blots, blotCount) => {
      count = Math.min(blotCount, MOST_BLOTS);
      laid = blots;
      if (count > 0) device.queue.writeBuffer(buffer, 0, blots as Float32Array<ArrayBuffer>, 0, count * BLOT_FLOATS);
    },
    draw: (encoder, lens, scene, output, region) => {
      if (!blotsShow(laid, count, seenBy(lens))) return;
      const pass = encoder.beginRenderPass({ label: 'brea', colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }] });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, groupFor(scene));
      pass.setPipeline(liquid.now);
      pass.draw(CUBE_VERTICES, count);
      pass.setPipeline(smoke.now);
      pass.draw(RIBBON_VERTICES, count * BREA_LOOK.ribbons);
      pass.end();
    },
  };
}
