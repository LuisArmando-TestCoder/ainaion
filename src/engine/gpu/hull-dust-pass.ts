/** @central Runs and draws the light dust of the hull that lifts the most, by hull-dust.wgsl.ts. How the hull and its oars move is read from the very rows the boats are drawn from, so whatever carries the boat, the dust follows. The fluid steps at its own fixed pace, the specks with every picture, and one shelf serves every world. While no hull flies and the last speck has gone out, it records nothing. */
import { rotateByQuaternion, type Quaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { joined, undone } from '../math/quaternion.ts';
import { add, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { HULL_DUST, hullField, hullShell, type HullThrust } from '../world/hull-thrust.ts';
import { seenBy } from '../world/in-view.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { OAR } from '../world/rowboat.ts';
import { createBoxFluid, FLUID_BINDINGS } from './box-fluid.ts';
import { computePipeline, renderPipeline, shaderOf } from './late-pipeline.ts';
import { ROWBOATS_SEEN } from './rowboat-pass.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { HULL_AIR, hullAirWgsl, hullDustLookWgsl, hullDustWgsl, PICKED_COLOURS, pickedColoursWgsl, SPECK_FLOATS, SPECKS_PER_GROUP } from './shaders/hull-dust.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

type Lens = Pick<FrameView, 'camera' | 'viewProjection' | 'mirror'>;
type Flown = Pick<FrameView, 'boats' | 'thrusts' | 'seconds'>;

export interface HullDust {
  readonly step: (encoder: GPUCommandEncoder, flown: Flown) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Lens, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

interface Stood {
  readonly turn: Quaternion;
  readonly at: Vec3;
  readonly blades: readonly [Vec3, Vec3];
}

interface Moving {
  readonly velocity: Vec3;
  readonly turning: Vec3;
  readonly strokes: readonly [Vec3, Vec3];
}

const ADDS: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
const CORNERS = 6;
const LONGEST_FRAME = 0.05;
const MOST_FLUID_STEPS = 2;
const FASTEST_HULL = 25;
const LONGEST_LIFE = HULL_DUST.lives[1];
const REACH = 14;
const lightFrom = ({ lift, sheds }: HullThrust): number => Math.max(lift, sheds);
const STANDING: Moving = { velocity: [0, 0, 0], turning: [0, 0, 0], strokes: [[0, 0, 0], [0, 0, 0]] };

function stoodIn(rows: Float32Array, boat: number): Stood {
  const { rowsEach, rowFloats } = ROWBOATS_SEEN;
  const placed = (row: number): { readonly turn: Quaternion; readonly at: Vec3 } => {
    const [x, y, z, w, ...rest] = rows.subarray((boat * rowsEach + row) * rowFloats, (boat * rowsEach + row + 1) * rowFloats) as unknown as readonly number[];
    return { turn: [x!, y!, z!, w!], at: [rest[0]!, rest[1]!, rest[2]!] };
  };
  const bladeOf = (row: number): Vec3 => {
    const { turn, at } = placed(row);
    return add(at, rotateByQuaternion(turn, [0, 0, OAR.bladeCentre]));
  };
  return { ...placed(0), blades: [bladeOf(1), bladeOf(2)] };
}

export function movedBetween(before: Stood, now: Stood, seconds: number): Moving {
  const paceOf = (from: Vec3, to: Vec3): Vec3 => scale(sub(to, from), 1 / seconds);
  const velocity = paceOf(before.at, now.at);
  if (length(velocity) > FASTEST_HULL) return STANDING;
  const [x, y, z, w] = joined(now.turn, undone(before.turn));
  const turning = scale([x, y, z], (2 * Math.sign(w || 1)) / seconds);
  return { velocity, turning, strokes: [paceOf(before.blades[0], now.blades[0]), paceOf(before.blades[1], now.blades[1])] };
}

function packedField(): Int8Array<ArrayBuffer> {
  const { grid, least, most, reach } = HULL_DUST.field;
  const field = hullField();
  const strides = [1, grid[0], grid[0] * grid[1]] as const;
  const cellOf = (index: number, axis: 0 | 1 | 2): number => Math.floor(index / strides[axis]) % grid[axis];
  const slope = (index: number, axis: 0 | 1 | 2): number => {
    const cell = cellOf(index, axis);
    const [back, ahead] = [cell > 0 ? 1 : 0, cell < grid[axis] - 1 ? 1 : 0];
    return ((field[index + ahead * strides[axis]]! - field[index - back * strides[axis]]!) * grid[axis]) / ((back + ahead) * (most[axis] - least[axis]));
  };
  const packed = new Int8Array(field.length * 4);
  field.forEach((away, index) => {
    const out = normalize([slope(index, 0), slope(index, 1), slope(index, 2) + 1e-6]);
    packed.set([...out, Math.max(-1, Math.min(1, away / reach))].map((share) => Math.round(share * 127)), index * 4);
  });
  return packed;
}

export function createHullDust(device: GPUDevice, world: WorldResources): HullDust {
  const label = 'hull dust';
  const { COMPUTE, VERTEX } = GPUShaderStage;
  const { fluid: shape, field, most, perSecond, stroke, picks } = HULL_DUST;
  const stored = (name: string, bytes: number, usage = 0): GPUBuffer => device.createBuffer({ label: `${label} ${name}`, size: bytes, usage: GPUBufferUsage.STORAGE | usage });
  const air = stored('air', HULL_AIR.floats * 4, GPUBufferUsage.COPY_DST);
  const specks = stored('specks', most * SPECK_FLOATS * 4);
  const picked = stored('colours', PICKED_COLOURS * 16);
  const points = Float32Array.from(hullShell().flatMap((point) => [...point, 0]));
  const shell = stored('shell', points.byteLength, GPUBufferUsage.COPY_DST);
  device.queue.writeBuffer(shell, 0, points);
  const [width, height, depthOrArrayLayers] = field.grid;
  const hull = device.createTexture({ label, size: [width, height, depthOrArrayLayers], dimension: '3d', format: 'rgba8snorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: hull }, packedField(), { bytesPerRow: width * 4, rowsPerImage: height }, [width, height, depthOrArrayLayers]);

  const volume: GPUTextureBindingLayout = { sampleType: 'float', viewDimension: '3d' };
  const fluid = createBoxFluid(device, { label: 'hull air', code: hullAirWgsl(), grid: shape.grid, pressurePasses: shape.pressurePasses, beside: [{ binding: FLUID_BINDINGS.beside, visibility: COMPUTE, texture: volume }] });
  const tank = fluid.tank(air, [{ binding: FLUID_BINDINGS.beside, resource: hull.createView() }]);

  const reads: GPUBufferBindingLayout = { type: 'read-only-storage' };
  const writes: GPUBufferBindingLayout = { type: 'storage' };
  const driftLayout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: COMPUTE, buffer: reads },
      { binding: 1, visibility: COMPUTE, buffer: writes },
      { binding: 2, visibility: COMPUTE, texture: volume },
      { binding: 3, visibility: COMPUTE, texture: volume },
      { binding: 4, visibility: COMPUTE, sampler: { type: 'filtering' } },
      { binding: 5, visibility: COMPUTE, buffer: reads },
    ],
  });
  const driftGroup = device.createBindGroup({ label, layout: driftLayout, entries: [{ binding: 0, resource: { buffer: air } }, { binding: 1, resource: { buffer: specks } }, { binding: 2, resource: tank.flow }, { binding: 3, resource: hull.createView() }, { binding: 4, resource: fluid.sampler }, { binding: 5, resource: { buffer: shell } }] });
  const pickLayout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: COMPUTE, buffer: reads }, { binding: 1, visibility: COMPUTE, texture: { sampleType: 'unfilterable-float' } }, { binding: 2, visibility: COMPUTE, buffer: writes }] });
  const lookLayout = device.createBindGroupLayout({ label, entries: [0, 1, 2].map((binding) => ({ binding, visibility: VERTEX, buffer: reads })) });
  const lookGroup = device.createBindGroup({ label, layout: lookLayout, entries: [air, specks, picked].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const computes = (entryPoint: string, code: string, layout: GPUBindGroupLayout) =>
    computePipeline(device, { label: `${label} ${entryPoint}`, layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }), compute: { module: shaderOf(device, { label: `${label} ${entryPoint}`, code }), entryPoint } });
  const drift = computes('drift', hullDustWgsl(points.length / 4), driftLayout);
  const pick = computes('pickColours', pickedColoursWgsl(), pickLayout);
  const lookModule = shaderOf(device, { label: `${label} look`, code: hullDustLookWgsl() });
  const look = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, lookLayout] }),
    vertex: { module: lookModule, entryPoint: 'speckVertex' },
    fragment: { module: lookModule, entryPoint: 'speckFragment', targets: [{ format: SCENE_FORMAT, blend: ADDS }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: false, depthCompare: 'greater' },
  });

  const data = new Float32Array(HULL_AIR.floats);
  const put = (name: string, values: readonly number[]): void => data.set(values, HULL_AIR.offsets[name]);
  let flying: HullThrust | undefined;
  let before: Stood | undefined;
  let clock = -Infinity;
  let glowsUntil = -Infinity;
  let first = 0;
  let owed = 0;
  let beats = 0;
  let frames = 0;
  let isFirstPick = true;
  let trails = 0;

  const isGlowing = (): boolean => clock < glowsUntil;
  const compute = (encoder: GPUCommandEncoder, pipeline: ReturnType<typeof computes>, group: GPUBindGroup, groups: number): void => {
    const pass = encoder.beginComputePass({ label });
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(groups);
    pass.end();
  };
  const strongest = (thrusts: readonly HullThrust[]): HullThrust | undefined => thrusts.reduce<HullThrust | undefined>((best, each) => (lightFrom(each) > (best ? lightFrom(best) : 0) ? each : best), undefined);

  const describe = (now: Stood, moving: Moving, seconds: number): void => {
    const into = (way: Vec3): Vec3 => rotateByQuaternion(undone(now.turn), way);
    const lift = flying?.lift ?? 0;
    const surface = flying?.surface ?? 0;
    const works = moving.strokes.map((pace) => (lift > 0 ? smoothstep(stroke.from, stroke.full, length(sub(pace, moving.velocity))) : 0));
    const rates = [perSecond.lift * (flying ? lightFrom(flying) : 0), (perSecond.stroke * (works[0]! + works[1]!)) / 2] as const;
    owed += (rates[0] + rates[1]) * seconds;
    const count = Math.floor(owed);
    owed -= count;
    trails = Math.max(trails - FASTEST_HULL * seconds, length(moving.velocity) * LONGEST_LIFE);
    if (count > 0) glowsUntil = clock + LONGEST_LIFE;
    put('turn', now.turn);
    put('at', [...now.at, lift]);
    put('velocity', [...moving.velocity, surface]);
    put('slipstream', scale(into(moving.velocity), -1));
    put('turning', [...into(moving.turning), seconds]);
    put('down', [...into(scale(normalize(now.at), -1)), surface > 0 ? length(now.at) - surface : -shape.least[1]]);
    put('born', [first, count, frames, rates[1] / Math.max(rates[0] + rates[1], 1e-6)]);
    put('pace', [1 - Math.exp(-HULL_DUST.follows * seconds), isFirstPick ? 1 : 1 - Math.exp(-picks.follows * seconds), clock, 0]);
    put('blades', now.blades.flatMap((blade, side) => [...into(sub(blade, now.at)), works[side]!]));
    put('strokes', moving.strokes.flatMap((pace) => [...into(pace), 0]));
    device.queue.writeBuffer(air, 0, data);
    first = (first + count) % most;
  };

  return {
    step: (encoder, { boats, thrusts, seconds: clocked }) => {
      const elapsed = clocked - clock;
      const seconds = Math.min(LONGEST_FRAME, elapsed);
      const strong = strongest(thrusts);
      if (strong && strong.boat !== flying?.boat) before = undefined;
      const boat = strong?.boat ?? flying?.boat;
      flying = strong ?? (flying && { ...flying, lift: 0, sheds: 0 });
      clock = clocked;
      if (boat === undefined || !flying || !(seconds > 0) || (!strong && !isGlowing())) {
        before = undefined;
        return;
      }
      const now = stoodIn(boats, boat);
      describe(now, before ? movedBetween(before, now, elapsed) : STANDING, seconds);
      before = now;
      frames = (frames + 1) % 65536;
      beats += seconds * shape.stepsPerSecond;
      for (let step = 0; step < Math.min(MOST_FLUID_STEPS, Math.floor(beats)); step++) fluid.run(encoder, tank.flowing);
      beats %= 1;
      compute(encoder, drift, driftGroup, Math.ceil(most / SPECKS_PER_GROUP));
    },
    draw: (encoder, view, scene, output, region) => {
      if (!before || !isGlowing()) return;
      const sees = seenBy(view);
      if (length(sub(before.at, view.camera)) > HULL_DUST.seenWithin + trails || !sees(before.at, REACH + trails)) return;
      if (!region && !view.mirror?.isMirrored) {
        compute(encoder, pick, device.createBindGroup({ label, layout: pickLayout, entries: [{ binding: 0, resource: { buffer: air } }, { binding: 1, resource: output.createView() }, { binding: 2, resource: { buffer: picked } }] }), 1);
        isFirstPick = false;
      }
      const pass = encoder.beginRenderPass({ label, colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }], depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true } });
      confine(pass, region, output);
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, lookGroup);
      pass.setPipeline(look.now);
      pass.draw(CORNERS, most);
      pass.end();
    },
  };
}
