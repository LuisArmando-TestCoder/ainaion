/** @central Grows the grass of the land of roots on into the first cave: the meadow's own grass on the sods of the cave floor, lit by what daylight comes in at the mouth and by the glowing moss, with the little flowers of the rift among it. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { LaidSods, SodPlot } from '../mesh/strewn/sods.ts';
import type { CaveSpace } from '../world/cave/cave-space.ts';
import { CAVE_SPACE } from '../world/cave/cave-space.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { ROOT_FLOWERS } from '../world/root-flowers.ts';
import { turfUnderground } from '../world/turf-plan.ts';
import { createRootFlowers } from './root-flowers.ts';
import { caveFlowersWgsl } from './shaders/root-flower.wgsl.ts';
import { CAVE_WEATHER } from './shaders/lawn-light.wgsl.ts';
import { ROOTS_FRAME } from './shaders/roots.wgsl.ts';
import { growAhead } from './scattered-pass.ts';
import { createSodGrass, createSodLayout, layOnCard, type SodLawn } from './sod-grass.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface CaveMeadowPass {
  readonly fill: (meadow: LaidSods) => void;
  readonly look: (eye: Vec3, being: Vec3, day: number) => void;
  readonly grow: (pass: GPUComputePassEncoder, view: FrameView) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView, eye: Vec3, isShown: (centre: Vec3, radius: number, within: number) => boolean) => number;
}

const OPEN_TO_THE_SKY = 0;
const [, FLOWERS_GONE] = ROOT_FLOWERS.fades;

export const meadowFrame = ({ up, inward }: Pick<CaveSpace, 'up' | 'inward'>): Readonly<Record<'up' | 'inward', readonly number[]>> => ({ up: [...up, CAVE_SPACE.radius], inward: [...inward, OPEN_TO_THE_SKY] });

export function createCaveMeadowPass(device: GPUDevice, world: WorldResources, land: PlanetPlan, space: Pick<CaveSpace, 'up' | 'across' | 'inward'>): CaveMeadowPass {
  const label = 'cave meadow';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const plan = turfUnderground(land, CAVE_SPACE.radius);
  const frame = device.createBuffer({ label, size: ROOTS_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(ROOTS_FRAME.floats);
  const put = (name: string, values: readonly number[]): void => data.set(values, ROOTS_FRAME.offsets[name]);
  Object.entries(meadowFrame(space)).forEach(([name, words]) => put(name, words));
  const ownLayout = device.createBindGroupLayout({ label, entries: [...[0, 1].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' as const } })), { binding: 5, visibility: VERTEX, texture: { sampleType: 'unfilterable-float' as const } }] });
  const own = { layout: ownLayout, group: device.createBindGroup({ label, layout: ownLayout, entries: [{ binding: 0, resource: { buffer: world.frame } }, { binding: 1, resource: { buffer: frame } }, { binding: 5, resource: world.wind }] }) };
  const sodLayout = createSodLayout(device);
  const flowers = createRootFlowers(device, caveFlowersWgsl(plan.seed), [ownLayout, sodLayout]);
  const ball = { ...space, radius: CAVE_SPACE.radius };
  let grown: { readonly lawn: SodLawn; readonly plots: readonly SodPlot[] } | undefined;
  const lawnNow = (): SodLawn => {
    if (!grown) throw new Error('The cave has no ground to grow grass on yet');
    return grown.lawn;
  };
  const { layers } = createSodGrass(device, world, { plan, weather: CAVE_WEATHER, air: own }, sodLayout, lawnNow);
  return {
    fill: ({ rows, runs, plots }) => {
      if (runs.length > 0) grown = { plots, lawn: { group: layOnCard(device, label, sodLayout, rows), ball, revision: 0, runs: [runs] } };
    },
    look: (eye, being, day) => {
      put('across', [...space.across, day]);
      put('eye', [...eye, 0]);
      put('being', [...being, 0]);
      device.queue.writeBuffer(frame, 0, data);
    },
    grow: (pass, view) => {
      if (grown) growAhead(pass, layers, view);
    },
    draw: (pass, { camera, centre }, eye, isShown) => {
      if (!grown) return 0;
      layers.forEach((layer) => layer.draw(pass, camera, centre));
      pass.setBindGroup(0, own.group);
      pass.setBindGroup(1, grown.lawn.group);
      const plots = grown.plots.filter((plot) => isShown(plot.centre, plot.radius, FLOWERS_GONE));
      return flowers.draw(pass, plots.map((plot) => ({ ...plot, metres: distanceBetween(plot.centre, eye) - plot.radius })));
    },
  };
}
