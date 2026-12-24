/** @central Holds the timber of the world on the GPU: the pieces that never move, the loose boards, and how far each bridge sways. The picture and the shade are both drawn from here. */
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
  readonly boardCount: number;
  readonly upload: (shown: TimberShown) => void;
}

const SWAY_BYTES = 32;

export function createTimberShelf(device: GPUDevice, { pieces, loose, swaying }: Pick<Timberwork, 'pieces' | 'loose' | 'swaying'>): TimberShelf {
  const label = 'timber';
  const layout = device.createBindGroupLayout({ label, entries: [0, 1].map((binding) => ({ binding, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } })) });
  const usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
  const rowBytes = PIECE_FLOATS * 4;
  const still = device.createBuffer({ label, size: Math.max(1, pieces.length) * rowBytes, usage });
  const moving = device.createBuffer({ label: 'loose boards', size: Math.max(1, loose.length) * rowBytes, usage });
  const sways = device.createBuffer({ label: 'bridge sways', size: Math.max(1, swaying) * SWAY_BYTES, usage });
  device.queue.writeBuffer(still, 0, packPieces(pieces));
  device.queue.writeBuffer(moving, 0, packPieces(loose.map(({ piece }) => piece)));
  const groupOf = (rows: GPUBuffer): GPUBindGroup => device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: rows } }, { binding: 1, resource: { buffer: sways } }] });
  let shownRevision = 0;
  return {
    layout,
    pieces: groupOf(still),
    boards: groupOf(moving),
    boardCount: loose.length,
    upload: (shown) => {
      device.queue.writeBuffer(sways, 0, shown.sways);
      if (shown.revision === shownRevision) return;
      shownRevision = shown.revision;
      device.queue.writeBuffer(moving, 0, shown.boards, 0, shown.boardCount * PIECE_FLOATS);
    },
  };
}
