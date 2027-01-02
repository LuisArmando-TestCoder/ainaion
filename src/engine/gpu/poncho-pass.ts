/** @central Draws the ponchos of everybody who wears one. The cloth engine gives each of them a net of points and the limbs under it, in the frame of its wearer; both go to the card as they are, and shaders/poncho.wgsl.ts makes the cloth from them. How much of it is made depends on how wide a pixel is at the wearer: the sheet has fewer corners from afar (`hemmedSheet`), the nap sinks into the cloth and is no longer drawn, and the fringe halves its tassels while each grows wider. If more people wear one than there are places, the nearest get them. */
import { FRINGE, pixelFrom, spacingAt, stillStands, tasselsLeft, thinnedFringe } from '../mappings/geometry/index.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { undone } from '../math/quaternion.ts';
import { distanceBetween, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { PONCHO } from '../world/garments/poncho.ts';
import { PONCHO_TASSELS, ponchoSheet } from '../world/garments/poncho-sheet.ts';
import { type HungPoncho, PONCHO_NET_FLOATS, PONCHO_LIMBS } from '../world/garments/poncho-net.ts';
import type { GarmentDrawer } from './garments-pass.ts';
import { gritSampler } from './grit-bake.ts';
import type { HallAir } from './hall-air.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { PONCHO_BINDINGS, PONCHO_COPIES, PONCHO_LAYERS, WORN_FLOATS } from './shaders/poncho.wgsl.ts';
import type { DressedCopy } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const PONCHO_DRAWN = {
  spacings: [0.02, 0.045, 0.09],
  nearest: 0.3,
  clears: 0.003,
  limb: 0.06,
  tassel: [{ until: 0.0018, sides: 5, rings: 7 }, { until: 0.005, sides: 4, rings: 4 }, { until: Infinity, sides: 3, rings: 2 }],
} as const;

interface Level {
  readonly corners: GPUBuffer;
  readonly triangles: GPUBuffer;
  readonly count: number;
  readonly clears: number;
}

interface Shown {
  readonly slot: number;
  readonly level: Level;
  readonly isNapped: boolean;
  readonly tasselCorners: number;
  readonly tassels: number;
}

const CORNER_FLOATS = 4;
const LIMB_FLOATS = 8 * PONCHO_LIMBS;
const LAYERS = PONCHO_LAYERS.faces + PONCHO_LAYERS.shells;
const HALVINGS = Array.from({ length: FRINGE.mostHalved + 1 }, (_, halvings) => tasselsLeft(PONCHO_TASSELS, halvings));

const tasselRows = (): Float32Array => Float32Array.from(PONCHO_TASSELS.flatMap(({ at, out, panel, chance, outlasts }) => [...at, ...out, panel, chance, outlasts, 0]));

const levelFor = (pixel: number): number => Math.max(0, PONCHO_DRAWN.spacings.findLastIndex((spacing) => spacing <= spacingAt(pixel, PONCHO.tightest)));

const fallsIn = ({ at, turn }: HungPoncho['frame']): Vec3 => rotateByQuaternion(undone(turn), scale(normalize(at), -1));

export function createPonchoPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, air: HallAir, grit: GPUTexture, code: string): GarmentDrawer {
  const label = 'poncho';
  const filled = (data: Float32Array | Uint32Array, usage: GPUBufferUsageFlags): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, data.byteLength);
    return buffer;
  };
  const levels = PONCHO_DRAWN.spacings.map((spacing): Level => {
    const { corners, triangles } = ponchoSheet(spacing);
    return { corners: filled(corners, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length, clears: PONCHO_DRAWN.clears + Math.min(spacing ** 2 / (8 * PONCHO_DRAWN.limb), PONCHO.thick) };
  });
  const wornData = new Float32Array(WORN_FLOATS * PONCHO_COPIES);
  const nets = filled(new Float32Array(PONCHO_NET_FLOATS * PONCHO_COPIES), GPUBufferUsage.STORAGE);
  const limbs = filled(new Float32Array(LIMB_FLOATS * PONCHO_COPIES), GPUBufferUsage.STORAGE);
  const worn = filled(wornData, GPUBufferUsage.UNIFORM);
  const tassels = filled(tasselRows(), GPUBufferUsage.STORAGE);
  const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: PONCHO_BINDINGS.net, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: PONCHO_BINDINGS.worn, visibility: both, buffer: { type: 'uniform' } },
      { binding: PONCHO_BINDINGS.grit, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: PONCHO_BINDINGS.gritSampler, visibility: GPUShaderStage.FRAGMENT, sampler: { type: 'filtering' } },
      { binding: PONCHO_BINDINGS.tassels, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
      { binding: PONCHO_BINDINGS.limbs, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    ],
  });
  const group = device.createBindGroup({
    label,
    layout,
    entries: [
      { binding: PONCHO_BINDINGS.net, resource: { buffer: nets } },
      { binding: PONCHO_BINDINGS.worn, resource: { buffer: worn } },
      { binding: PONCHO_BINDINGS.grit, resource: grit.createView() },
      { binding: PONCHO_BINDINGS.gritSampler, resource: gritSampler(device) },
      { binding: PONCHO_BINDINGS.tassels, resource: { buffer: tassels } },
      { binding: PONCHO_BINDINGS.limbs, resource: { buffer: limbs } },
    ],
  });
  const module = shaderOf(device, { label, code });
  const shared = {
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout, air.layout] }),
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  } satisfies Partial<GPURenderPipelineDescriptor>;
  const sheet: GPUVertexBufferLayout = { arrayStride: CORNER_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] };
  const painted = (vertex: string, fragment: string, buffers: GPUVertexBufferLayout[]) =>
    renderPipeline(device, { label: fragment, ...shared, vertex: { module, entryPoint: vertex, buffers }, fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT }] } });
  const cloth = painted('clothVertex', 'clothFragment', [sheet]);
  const nap = painted('clothVertex', 'napFragment', [sheet]);
  const fringe = painted('tasselVertex', 'tasselFragment', []);
  let shown: ReadonlyMap<number, Shown> = new Map();
  const place = ({ clip, isOwn }: DressedCopy, { net, limbs: under, frame }: HungPoncho, away: number, slot: number): Shown => {
    const pixel = pixelFrom(Math.max(away, PONCHO_DRAWN.nearest));
    const level = levels[levelFor(pixel)]!;
    const standing = stillStands(PONCHO.nap * frame.size, pixel);
    const halvings = thinnedFringe(PONCHO.tassels.wide * frame.size, pixel);
    const { sides, rings } = PONCHO_DRAWN.tassel.find(({ until }) => pixel <= until)!;
    device.queue.writeBuffer(nets, slot * PONCHO_NET_FLOATS * 4, net.buffer, net.byteOffset, PONCHO_NET_FLOATS * 4);
    device.queue.writeBuffer(limbs, slot * LIMB_FLOATS * 4, under.buffer, under.byteOffset, under.byteLength);
    wornData.set([...frame.at, frame.size, ...frame.turn, ...clip, ...fallsIn(frame), 0, pixel, standing, halvings, isOwn ? 1 : 0, sides, rings, level.clears, under.length / 8], slot * WORN_FLOATS);
    return { slot, level, isNapped: standing > 0, tasselCorners: sides * rings * 6, tassels: HALVINGS[Math.floor(halvings)]! };
  };
  return {
    upload: (wornBy, { camera }) => {
      const hung = wornBy.flatMap((copy, which) => (copy.hangs?.poncho ? [{ which, copy, cloth: copy.hangs.poncho, away: distanceBetween(copy.hangs.poncho.frame.at, camera) }] : []));
      const nearest = hung.toSorted((a, b) => a.away - b.away).slice(0, PONCHO_COPIES);
      shown = new Map(nearest.map(({ which, copy, cloth: hangs, away }, slot) => [which, place(copy, hangs, away, slot)]));
      if (nearest.length > 0) device.queue.writeBuffer(worn, 0, wornData, 0, nearest.length * WORN_FLOATS);
    },
    draw: (pass, seenInPicture) => {
      const drawn = seenInPicture.flatMap((which) => shown.get(which) ?? []);
      if (drawn.length === 0) return;
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, group);
      pass.setBindGroup(2, air.group);
      const sheets = (copies: readonly Shown[], from: number, many: number): void => copies.forEach(({ slot, level }) => {
        pass.setVertexBuffer(0, level.corners);
        pass.setIndexBuffer(level.triangles, 'uint32');
        pass.drawIndexed(level.count, many, 0, 0, slot * LAYERS + from);
      });
      pass.setPipeline(cloth.now);
      sheets(drawn, 0, PONCHO_LAYERS.faces);
      pass.setPipeline(nap.now);
      sheets(drawn.filter(({ isNapped }) => isNapped), PONCHO_LAYERS.faces, PONCHO_LAYERS.shells);
      pass.setPipeline(fringe.now);
      drawn.forEach(({ slot, tasselCorners, tassels: many }) => pass.draw(tasselCorners, many, 0, slot * PONCHO_TASSELS.length));
    },
  };
}
