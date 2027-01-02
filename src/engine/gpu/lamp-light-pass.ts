/** @central Lights the scene with one set's lamps and fires, then adds the glow of the air around them to the composited view, one instanced draw for each kind that burns. All sets share one pass, and none is opened while the sun outshines every lamp. It reads the solids where the scatter shader left them, so a lamp and its light can never part; lamps that hang on a house or a ship come as StandingLights. */
import type { Picture } from '../world/in-view.ts';
import { seenRuns } from './seen-runs.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { SOLID_FLOATS, SOLIDS, SOLIDS_EACH, type SolidSet } from '../world/solid-set.ts';
import { type StandingLight, standingLightRows } from '../world/standing-lights.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { ADDED_LIGHT, INSTANCE_COUNT_AT, SOLID_ARGS, type ScatteredPass } from './scattered-pass.ts';
import { LAMP_LIGHT_VERTICES, lampLightWgsl, standingLightWgsl } from './shaders/lamp-light.wgsl.ts';
import type { WorldResources } from './world-resources.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';

export interface LampLightPass {
  readonly burnsUnder: (sunHeight: number) => boolean;
  readonly count: (encoder: GPUCommandEncoder) => void;
  readonly lightSurfaces: (pass: GPURenderPassEncoder, view: Picture, scene: SceneTargets) => void;
  readonly lightAir: (pass: GPURenderPassEncoder, view: Picture, scene: SceneTargets) => void;
}

interface SeenGroups {
  readonly surfaces: GPUBindGroup;
  readonly air: GPUBindGroup;
}

const BARE_ARGS = 4;
const LAMPS_ARE_OUT_ABOVE = SOLIDS.glowsBelowSun + 0.12;
const BRIGHTENS: GPUBlendState = { color: { srcFactor: 'dst', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

interface LightDraws {
  readonly code: string;
  readonly draw: (pass: GPURenderPassEncoder, view: Picture) => void;
  readonly count: LampLightPass['count'];
  readonly burnsByDay: boolean;
}

const layoutOf = (device: GPUDevice): GPUBindGroupLayout => device.createBindGroupLayout({ label: 'lamps', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });

function ofSolids(device: GPUDevice, lampLayout: GPUBindGroupLayout, plan: PlanetPlan, set: SolidSet, scattered: ScatteredPass): LightDraws {
  const burning = Object.values(set).flatMap(({ light }, index) => (light ? [index] : []));
  const stretch = SOLIDS_EACH * SOLID_FLOATS * 4;
  const args = device.createBuffer({ label: 'lamp light args', size: burning.length * BARE_ARGS * 4, usage: GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(args, 0, new Uint32Array(burning.flatMap(() => [LAMP_LIGHT_VERTICES, 0, 0, 0])));
  const groups = burning.map((index) => device.createBindGroup({ layout: lampLayout, entries: [{ binding: 0, resource: { buffer: scattered.instances, offset: index * stretch, size: stretch } }] }));
  return {
    code: lampLightWgsl(plan, set),
    burnsByDay: Object.values(set).some(({ light }) => light !== undefined && light.wavers > 0),
    count: (encoder) => burning.forEach((index, slot) => encoder.copyBufferToBuffer(scattered.drawArgs, index * SOLID_ARGS * 4 + INSTANCE_COUNT_AT, args, slot * BARE_ARGS * 4 + INSTANCE_COUNT_AT, 4)),
    draw: (pass) =>
      groups.forEach((group, slot) => {
        pass.setBindGroup(1, group);
        pass.drawIndirect(args, slot * BARE_ARGS * 4);
      }),
  };
}

function ofStanding(device: GPUDevice, lampLayout: GPUBindGroupLayout, plan: PlanetPlan, lights: readonly StandingLight[]): LightDraws {
  const rows = standingLightRows(lights);
  const buffer = device.createBuffer({ label: 'standing lights', size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, rows);
  const group = device.createBindGroup({ layout: lampLayout, entries: [{ binding: 0, resource: { buffer } }] });
  const balls = lights.map(({ at, reach }) => ({ middle: at, reach }));
  return {
    code: standingLightWgsl(plan),
    burnsByDay: false,
    count: () => undefined,
    draw: (pass, view) => {
      pass.setBindGroup(1, group);
      seenRuns(view, balls).forEach(({ first, count }) => pass.draw(LAMP_LIGHT_VERTICES, count, 0, first));
    },
  };
}

function litBy(device: GPUDevice, world: WorldResources, lampLayout: GPUBindGroupLayout, { code, draw, count, burnsByDay }: LightDraws): LampLightPass {
  const depthLayout = device.createBindGroupLayout({ label: 'lit surfaces', entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });
  const sceneLayout = device.createBindGroupLayout({
    label: 'lit air',
    entries: [
      { binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float' } },
    ],
  });
  const module = shaderOf(device, { label: 'lamp light', code });
  const pipelineOf = (entryPoint: string, seen: GPUBindGroupLayout, blend: GPUBlendState): Late<GPURenderPipeline> =>
    renderPipeline(device, {
      label: `lamp light ${entryPoint}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, lampLayout, seen] }),
      vertex: { module, entryPoint: 'lampLightVertex' },
      fragment: { module, entryPoint, targets: [{ format: SCENE_FORMAT, blend }] },
      primitive: { topology: 'triangle-strip', cullMode: 'none' },
    });
  const surfaces = pipelineOf('surfaceFragment', depthLayout, BRIGHTENS);
  const air = pipelineOf('airFragment', sceneLayout, ADDED_LIGHT);
  const scenes = new WeakMap<SceneTargets, SeenGroups>();
  const groupsFor = (scene: SceneTargets): SeenGroups => {
    const depth = { binding: 0, resource: scene.depth.createView() };
    const kept = scenes.get(scene) ?? {
      surfaces: device.createBindGroup({ layout: depthLayout, entries: [depth] }),
      air: device.createBindGroup({ layout: sceneLayout, entries: [depth, { binding: 1, resource: scene.color.createView() }] }),
    };
    scenes.set(scene, kept);
    return kept;
  };
  const drawLights = (pass: GPURenderPassEncoder, view: Picture, pipeline: Late<GPURenderPipeline>, seen: GPUBindGroup): void => {
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(2, seen);
    draw(pass, view);
  };
  return {
    burnsUnder: (sunHeight) => burnsByDay || sunHeight < LAMPS_ARE_OUT_ABOVE,
    count,
    lightSurfaces: (pass, view, scene) => drawLights(pass, view, surfaces, groupsFor(scene).surfaces),
    lightAir: (pass, view, scene) => drawLights(pass, view, air, groupsFor(scene).air),
  };
}

export function createLampLightPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, set: SolidSet, scattered: ScatteredPass): LampLightPass {
  const lamps = layoutOf(device);
  return litBy(device, world, lamps, ofSolids(device, lamps, plan, set, scattered));
}

export function createStandingLightPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, lights: readonly StandingLight[]): LampLightPass {
  const lamps = layoutOf(device);
  return litBy(device, world, lamps, ofStanding(device, lamps, plan, lights));
}
