/** @central Moves and draws the medusas. Only a medusa that some view can see, the player's own or one through a portal, has its strands moved, once per frame on the graphics card, and for a little while after it was last seen; one that comes back into view is settled first. The drawing adds see-through layers onto a composited view, farthest medusa first, and each from its far side to its near one: glow, the inside of the bell, arms, threads, motes, the outside of the bell. The smaller one looks, the more corners are skipped and the fewer threads and motes it has, where small means few points of the picture, so a coarser picture thins them only as much as it shows less. The one medusa that is near and looked at has the finest body of all, however slow the frames are, and what shows through it takes the colour of its jelly. */
import { computePipeline, type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { stridedGridIndices } from '../mesh/strided-grid.ts';
import { MEDUSA, MEDUSA_KINDS, type Medusa, type MedusaPose } from '../world/medusa.ts';
import { seenBy } from '../world/in-view.ts';
import { projected, type ScreenRegion } from '../world/portal.ts';
import type { HallAir } from './hall-air.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { MEDUSA_BODY } from './medusa-layout.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { STRANDS } from './shaders/medusa-body.wgsl.ts';
import { MEDUSA_WATER, medusaStepWgsl } from './shaders/medusa-step.wgsl.ts';
import { BELL_GRID, BELL_LAYERS, medusaWgsl, QUAD_VERTICES, THREAD_GRID, WING_GRID } from './shaders/medusa.wgsl.ts';
import type { ActiveView } from './active-views.ts';
import type { FrameView } from './view.ts';

export const MEDUSA_DETAIL = {
  closeFrom: 0.055,
  asideCounts: 1.5,
  fullFromLines: 900,
  nearFrom: 0.14,
  middleFrom: 0.06,
  farFrom: 0.02,
  tinyFrom: 0.011,
  staysAwake: 4,
  darkFrom: 0.05,
  darkFull: -0.15,
  settleSeconds: 6,
} as const;

export interface MedusaLevel {
  readonly bell: readonly [strideAlong: number, strideAround: number];
  readonly wing: readonly [strideAlong: number, strideAcross: number];
  readonly threads: number;
  readonly motes: number;
}

export const MEDUSA_LEVELS = {
  close: { bell: [1, 1], wing: [1, 1], threads: MEDUSA.threads, motes: MEDUSA.motes },
  near: { bell: [1, 2], wing: [1, 1], threads: MEDUSA.threads, motes: MEDUSA.motes },
  middle: { bell: [2, 6], wing: [2, 2], threads: 30, motes: 160 },
  far: { bell: [4, 12], wing: [4, 4], threads: 20, motes: 90 },
  tiny: { bell: [6, 24], wing: [8, 8], threads: 9, motes: 24 },
  speck: { bell: [12, 48], wing: [32, 8], threads: 3, motes: 8 },
} as const satisfies Readonly<Record<string, MedusaLevel>>;

type Watching = Pick<FrameView, 'camera' | 'viewProjection' | 'medusas' | 'sun'>;
type Watched = Watching & Pick<FrameView, 'seconds'>;

export type Here = (medusa: Medusa) => boolean;
export const EVERYWHERE: Here = () => true;
export const IN_THE_HOTELS: Here = ({ lives }) => lives === 'hotel';
export const UNDER_THE_SKY: Here = (medusa) => !IN_THE_HOTELS(medusa);

export interface MedusaPass {
  readonly step: (encoder: GPUCommandEncoder, view: Watched, views: readonly ActiveView<Watching>[], isHere: Here) => number;
  readonly draw: (encoder: GPUCommandEncoder, view: Watching, scene: SceneTargets, output: GPUTexture, region: ScreenRegion | undefined, isHere: Here) => void;
}

interface Painting {
  readonly cullMode?: GPUCullMode;
  readonly finish?: string;
  readonly blend?: GPUBlendState;
}

const KNOT_BYTES = 48;
const LONGEST_PASS = MEDUSA_WATER.mostSteps * MEDUSA_WATER.longestStep;
const WINGS = MEDUSA.arms * MEDUSA.wings;
const NOWHERE: Vec3 = [0, 0, 0];
const OVER: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const TINTS: GPUBlendState = { color: { srcFactor: 'zero', dstFactor: 'src' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const COLOURS = ['crown', 'veil', 'rim', 'heart', 'armRoot', 'armMiddle', 'armTip', 'thread'] as const;

export type MedusaLevelName = keyof typeof MEDUSA_LEVELS;

export function levelFor(size: number): MedusaLevelName {
  if (size > MEDUSA_DETAIL.nearFrom) return 'near';
  if (size > MEDUSA_DETAIL.middleFrom) return 'middle';
  if (size > MEDUSA_DETAIL.farFrom) return 'far';
  return size > MEDUSA_DETAIL.tinyFrom ? 'tiny' : 'speck';
}

export const sharpnessOf = (lines: number): number => Math.min(1, lines / MEDUSA_DETAIL.fullFromLines);

export function closestOf(shoal: readonly Medusa[], seen: readonly MedusaInView[], { viewProjection, medusas }: Watching): number | undefined {
  const looked = seen
    .map(({ slot, away }) => {
      const [x, y, ahead] = projected(viewProjection, medusas[slot]!.at);
      const size = shoal[slot]!.radius / away;
      return { slot, size, share: ahead > 0 ? size / (1 + (MEDUSA_DETAIL.asideCounts * (x * x + y * y)) / (ahead * ahead)) : 0 };
    })
    .filter(({ size, share }) => size > MEDUSA_DETAIL.closeFrom && share > 0);
  return looked.reduce<(typeof looked)[number] | undefined>((best, one) => (best && best.share >= one.share ? best : one), undefined)?.slot;
}

export function stepsFor(passed: number): number {
  return Math.min(MEDUSA_WATER.mostSteps, Math.max(0, Math.ceil(passed / MEDUSA_WATER.longestStep - 1e-6)));
}

export function shownUnder(at: Vec3, sun: Vec3): number {
  const { darkFrom, darkFull } = MEDUSA_DETAIL;
  const share = Math.min(1, Math.max(0, (dot(normalize(at), sun) - darkFrom) / (darkFull - darkFrom)));
  return share * share * (3 - 2 * share);
}

export const shownOf = ({ at, presence }: Pick<MedusaPose, 'at' | 'presence'>, sun: Vec3): number => presence ?? shownUnder(at, sun);

export interface MedusaInView {
  readonly slot: number;
  readonly away: number;
}

export function medusasInView(shoal: readonly Medusa[], { camera, viewProjection, medusas, sun }: Watching, region?: ScreenRegion, isHere: Here = EVERYWHERE): readonly MedusaInView[] {
  const sees = seenBy({ viewProjection, camera }, region);
  return medusas
    .map((pose, slot) => {
      const { at, axis } = pose;
      const { radius } = shoal[slot]!;
      return { slot, shown: shownOf(pose, sun), away: distanceBetween(at, camera), middle: sub(at, scale(axis, radius * MEDUSA.hangs)), reach: radius * MEDUSA.farthestReach };
    })
    .filter(({ slot, shown, middle, reach }) => shown > 0 && isHere(shoal[slot]!) && sees(middle, reach))
    .sort((one, other) => other.away - one.away);
}

export const medusasWatched = (shoal: readonly Medusa[], views: readonly ActiveView<Watching>[], isHere: Here = EVERYWHERE): ReadonlySet<number> =>
  new Set(views.flatMap(({ view, region }) => medusasInView(shoal, view, region, isHere).map(({ slot }) => slot)));

export interface Moment {
  readonly seconds: number;
  readonly passed: number;
  readonly sun: Vec3;
}

export function packMedusa(medusa: Medusa, now: MedusaPose, was: MedusaPose, { seconds, passed, sun }: Moment, target: Float32Array, slot: number): void {
  const kind = MEDUSA_KINDS[medusa.kind];
  const whole = Math.floor(now.beat) - 1;
  const steps = stepsFor(passed);
  const put = (name: string, values: readonly number[]): void => target.set(values, slot * MEDUSA_BODY.floats + MEDUSA_BODY.offsets[name]!);
  put('place', [...now.at, medusa.radius]);
  put('axis', [...now.axis, now.beat - whole]);
  put('side', [...now.side, medusa.startsAt]);
  put('wasPlace', [...was.at, was.beat - whole]);
  put('wasAxis', [...was.axis, steps]);
  put('wasSide', [...was.side, 0]);
  put('bend', [dot(now.bend, now.side), dot(now.bend, cross(now.side, now.axis)), 0]);
  put('shape', [kind.tall, kind.lobes, kind.armsLong, kind.armsWide]);
  put('limbs', [kind.frill, kind.threadsLong, kind.streaks, kind.spots]);
  put('look', [kind.clear, shownOf(now, sun), seconds, passed / Math.max(1, steps)]);
  COLOURS.forEach((name) => put(name, [...kind[name], 0]));
}

function earlier(pose: MedusaPose, perSecond: Vec3, seconds: number): MedusaPose {
  return { ...pose, at: sub(pose.at, scale(perSecond, seconds)) };
}

export function createMedusaPass(device: GPUDevice, frame: GPUBuffer, noise: CloudNoise, shoal: readonly Medusa[], air: HallAir): MedusaPass {
  if (shoal.length > MEDUSA.mostShown) throw new Error(`Only ${MEDUSA.mostShown} medusas can be shown, not ${shoal.length}.`);
  const data = new Float32Array(MEDUSA.mostShown * MEDUSA_BODY.floats);
  const bodies = device.createBuffer({ label: 'medusas', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const knots = device.createBuffer({ label: 'medusa strands', size: MEDUSA.mostShown * STRANDS * MEDUSA.knots * KNOT_BYTES, usage: GPUBufferUsage.STORAGE });
  const buffers = [{ binding: 1, resource: { buffer: bodies } }, { binding: 2, resource: { buffer: knots } }];

  const stepLayout = device.createBindGroupLayout({
    label: 'medusa sway',
    entries: [
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const stepPipeline = computePipeline(device, {
    label: 'medusa sway',
    layout: device.createPipelineLayout({ bindGroupLayouts: [stepLayout] }),
    compute: { module: shaderOf(device, { label: 'medusa sway', code: medusaStepWgsl() }), entryPoint: 'sway' },
  });
  const stepGroup = device.createBindGroup({ label: 'medusa sway', layout: stepLayout, entries: buffers });

  const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label: 'medusas',
    entries: [
      { binding: 0, visibility: both, buffer: { type: 'uniform' } },
      { binding: 1, visibility: both, buffer: { type: 'uniform' } },
      { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const cells = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const group = device.createBindGroup({ label: 'medusas', layout, entries: [{ binding: 0, resource: { buffer: frame } }, ...buffers, { binding: 3, resource: noise.shape.createView() }, { binding: 4, resource: cells }] });
  const module = shaderOf(device, { label: 'medusas', code: medusaWgsl() });
  const pipelineOf = (label: string, part: string, topology: GPUPrimitiveTopology, { cullMode = 'none', finish = part, blend = OVER }: Painting = {}): Late<GPURenderPipeline> =>
    renderPipeline(device, {
      label,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, air.layout] }),
      vertex: { module, entryPoint: `${part}Vertex` },
      fragment: { module, entryPoint: `${finish}Fragment`, targets: [{ format: SCENE_FORMAT, blend }] },
      primitive: { topology, cullMode },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
    });
  const bellInside = pipelineOf('medusa bell inside', 'bell', 'triangle-list', { cullMode: 'back' });
  const bellOutside = pipelineOf('medusa bell outside', 'bell', 'triangle-list', { cullMode: 'front' });
  const bellTint = pipelineOf('medusa bell tint', 'bell', 'triangle-list', { cullMode: 'front', finish: 'tint', blend: TINTS });
  const wings = pipelineOf('medusa arms', 'wing', 'triangle-list');
  const threads = pipelineOf('medusa threads', 'thread', 'triangle-strip');
  const motes = pipelineOf('medusa motes', 'mote', 'triangle-strip');
  const halo = pipelineOf('medusa halo', 'halo', 'triangle-strip');
  const cornersOf = (indices: Uint32Array<ArrayBuffer>): { readonly buffer: GPUBuffer; readonly count: number } => {
    const buffer = device.createBuffer({ label: 'medusa corners', size: indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, indices);
    return { buffer, count: indices.length };
  };
  const drawnAs = ({ bell, wing, threads: threadCount, motes: moteCount }: MedusaLevel) => ({ bell: cornersOf(stridedGridIndices(BELL_GRID, ...bell)), wing: cornersOf(stridedGridIndices(WING_GRID, ...wing)), threads: threadCount, motes: moteCount });
  const levels = { close: drawnAs(MEDUSA_LEVELS.close), near: drawnAs(MEDUSA_LEVELS.near), middle: drawnAs(MEDUSA_LEVELS.middle), far: drawnAs(MEDUSA_LEVELS.far), tiny: drawnAs(MEDUSA_LEVELS.tiny), speck: drawnAs(MEDUSA_LEVELS.speck) };

  let shown: readonly MedusaPose[] = [];
  let steppedTo = -Infinity;
  const lastSeen = shoal.map(() => -Infinity);
  const move = (encoder: GPUCommandEncoder, slots: readonly number[], posesAt: (slot: number) => { readonly now: MedusaPose; readonly was: MedusaPose }, moment: Moment): void => {
    slots.forEach((slot, place) => {
      const { now, was } = posesAt(slot);
      packMedusa(shoal[slot]!, now, was, moment, data, slot);
      data[place * MEDUSA_BODY.floats + MEDUSA_BODY.offsets['bend']! + 3] = slot;
    });
    device.queue.writeBuffer(bodies, 0, data);
    if (moment.passed <= 0) return;
    const pass = encoder.beginComputePass({ label: 'medusa sway' });
    pass.setPipeline(stepPipeline.now);
    pass.setBindGroup(0, stepGroup);
    pass.dispatchWorkgroups(STRANDS, slots.length);
    pass.end();
  };
  const settle = (slots: readonly number[], medusas: readonly MedusaPose[], speeds: readonly Vec3[], { seconds, sun }: Moment): void => {
    for (let before = MEDUSA_DETAIL.settleSeconds; before > 0; before -= LONGEST_PASS) {
      const encoder = device.createCommandEncoder();
      const posesAt = (slot: number) => ({ now: earlier(medusas[slot]!, speeds[slot]!, before - LONGEST_PASS), was: earlier(medusas[slot]!, speeds[slot]!, before) });
      move(encoder, slots, posesAt, { seconds: seconds - before + LONGEST_PASS, passed: LONGEST_PASS, sun });
      device.queue.submit([encoder.finish()]);
    }
  };

  return {
    step: (encoder, view, views, isHere) => {
      const { medusas, seconds, sun } = view;
      const passed = Math.abs(seconds - steppedTo);
      const isLeap = passed > LONGEST_PASS;
      const before = isLeap || shown.length === 0 ? medusas : shown;
      const speeds = medusas.map(({ at }, slot) => (passed > 0 && !isLeap ? scale(sub(at, before[slot]!.at), 1 / passed) : NOWHERE));
      const isAwake = (slot: number): boolean => !isLeap && steppedTo - lastSeen[slot]! <= MEDUSA_DETAIL.staysAwake;
      const watched = medusasWatched(shoal, views, isHere);
      const moving = medusas.map((_, slot) => slot).filter((slot) => watched.has(slot) || (!isLeap && seconds - lastSeen[slot]! <= MEDUSA_DETAIL.staysAwake));
      const waking = moving.filter((slot) => !isAwake(slot));
      const moment = { seconds, passed: isLeap ? 0 : passed, sun };
      if (waking.length > 0) settle(waking, medusas, speeds, moment);
      if (moving.length > 0) move(encoder, moving, (slot) => ({ now: medusas[slot]!, was: before[slot]! }), moment);
      if (isLeap) lastSeen.fill(-Infinity);
      watched.forEach((slot) => (lastSeen[slot] = seconds));
      [shown, steppedTo] = [medusas, seconds];
      return moving.length;
    },
    draw: (encoder, view, scene, output, region, isHere) => {
      const seen = medusasInView(shoal, view, region, isHere);
      if (seen.length === 0) return;
      const pass = encoder.beginRenderPass({
        label: 'medusas',
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, air.group);
      const closest = closestOf(shoal, seen, view);
      seen.forEach(({ slot, away }) => {
        const isClosest = slot === closest;
        const detail = levels[isClosest ? 'close' : levelFor((shoal[slot]!.radius / away) * sharpnessOf(output.height))];
        const spun = (pipeline: Late<GPURenderPipeline>, first: number, layers: number): void => {
          pass.setPipeline(pipeline.now);
          pass.setIndexBuffer(detail.bell.buffer, 'uint32');
          pass.drawIndexed(detail.bell.count, layers, 0, 0, slot * BELL_LAYERS + first);
        };
        if (isClosest) spun(bellTint, 0, 1);
        pass.setPipeline(halo.now);
        pass.draw(QUAD_VERTICES, 1, 0, slot);
        spun(bellInside, 0, BELL_LAYERS);
        pass.setPipeline(wings.now);
        pass.setIndexBuffer(detail.wing.buffer, 'uint32');
        pass.drawIndexed(detail.wing.count, WINGS, 0, 0, slot * WINGS);
        pass.setPipeline(threads.now);
        pass.draw((THREAD_GRID.along + 1) * 2, detail.threads, 0, slot * MEDUSA.threads);
        pass.setPipeline(motes.now);
        pass.draw(QUAD_VERTICES, detail.motes, 0, slot * MEDUSA.motes);
        spun(bellOutside, 1, 1);
        spun(bellOutside, 0, 1);
      });
      pass.end();
    },
  };
}
