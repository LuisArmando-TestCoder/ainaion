/** @central Holds the timber of the world on the GPU: the pieces that never move, the loose boards, and how far each bridge sways. The picture and the shade are both drawn from here, and the baked grit its surfaces read lies beside them. */
import type { Vec3 } from '../math/vec3.ts';
import { gritSampler } from './grit-bake.ts';
import { packPieces, PIECE_FLOATS, type Timberwork } from '../world/timberwork.ts';

export interface TimberShown {
  readonly boards: Float32Array<ArrayBuffer>;
  readonly boardCount: number;
  readonly revision: number;
  readonly sways: Float32Array<ArrayBuffer>;
}

export interface TimberShelf {
  readonly layout: GPUBindGroupLayout;
  readonly pieces: GPUBindGroup;
  readonly boards: GPUBindGroup;
  readonly boardAt: (row: number) => Vec3;
  readonly upload: (shown: TimberShown) => void;
}

const SWAY_BYTES = 32;

export function createTimberShelf(device: GPUDevice, { pieces, loose, swaying }: Pick<Timberwork, 'pieces' | 'loose' | 'swaying'>, grit: GPUTexture): TimberShelf {
  const label = 'timber';
  const layout = device.createBindGroupLayout({ label, entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
  ] });
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const rowBytes = PIECE_FLOATS * 4;
  const still = device.createBuffer({ label, size: Math.max(1, pieces.length) * rowBytes, usage });
  const moving = device.createBuffer({ label: 'loose boards', size: Math.max(1, loose.length) * rowBytes, usage });
  const sways = device.createBuffer({ label: 'bridge sways', size: Math.max(1, swaying) * SWAY_BYTES, usage });
  device.queue.writeBuffer(still, 0, packPieces(pieces));
  const [grain, sampler] = [grit.createView(), gritSampler(device)];
  const groupOf = (rows: GPUBuffer): GPUBindGroup => device.createBindGroup({ label, layout, entries: [{ buffer: rows }, { buffer: sways }, grain, sampler].map((resource, binding) => ({ binding, resource })) });
  let lying = packPieces(loose.map(({ piece }) => piece));
  let shownRevision = 0;
  device.queue.writeBuffer(moving, 0, lying);
  return {
    layout,
    pieces: groupOf(still),
    boards: groupOf(moving),
    boardAt: (row) => [lying[row * PIECE_FLOATS]!, lying[row * PIECE_FLOATS + 1]!, lying[row * PIECE_FLOATS + 2]!],
    upload: (shown) => {
      device.queue.writeBuffer(sways, 0, shown.sways);
      if (shown.revision === shownRevision) return;
      shownRevision = shown.revision;
      lying = shown.boards;
      device.queue.writeBuffer(moving, 0, shown.boards, 0, shown.boardCount * PIECE_FLOATS);
    },
  };
}
