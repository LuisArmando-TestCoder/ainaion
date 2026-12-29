/** @central Draws the white flowers that lead through the rift (world/roots/light-flowers.ts) with the drawer of the little flowers, a plot at a time and only those near and in sight. Each has a soft light round its head. The lights over them that are seen from afar are sparks, and far-garden-drawer.ts draws those. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { ROOT_FLOWERS } from '../world/root-flowers.ts';
import type { LightFlowers } from '../mesh/roots/light-trails.ts';
import { LIGHT_FLOWERS } from '../world/roots/light-flowers.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { createRootFlowers } from './root-flowers.ts';
import { lightFlowersWgsl } from './shaders/root-flower.wgsl.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { layOnCard } from './sod-grass.ts';

export interface LightFlowerDrawer {
  readonly fill: (flowers: LightFlowers) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
}

const HALO_CORNERS = 6;
const [, GONE] = ROOT_FLOWERS.fades;

export function createLightFlowerDrawer(device: GPUDevice, seed: number, own: GPUBindGroupLayout, sods: GPUBindGroupLayout, space: RootSpace): LightFlowerDrawer {
  const label = 'light flowers';
  const code = lightFlowersWgsl(seed);
  const flowers = createRootFlowers(device, code, [own, sods], LIGHT_FLOWERS.seen);
  const module = shaderOf(device, { label, code });
  const halos = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own, sods] }),
    vertex: { module, entryPoint: 'haloVertex' },
    fragment: { module, entryPoint: 'haloFragment', targets: [{ format: SCENE_FORMAT, blend: { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });
  let shown: { readonly group: GPUBindGroup; readonly plots: LightFlowers['plots'] } | undefined;
  return {
    fill: ({ rows, plots }) => {
      shown = { group: layOnCard(device, label, sods, rows), plots };
    },
    draw: (pass, eye, planes) => {
      if (!shown) return 0;
      const near = shown.plots.map((plot) => ({ ...plot, metres: distanceBetween(plot.centre, eye) - plot.radius })).filter(({ centre, radius, metres }) => metres < GONE && sphereTouches(planes, space.worldOf(centre), radius + ROOT_FLOWERS.standsUnder));
      pass.setBindGroup(1, shown.group);
      const triangles = flowers.draw(pass, near);
      pass.setPipeline(halos.now);
      for (const { first, flowers: count } of near) pass.draw(HALO_CORNERS, count, 0, first);
      return triangles;
    },
  };
}
