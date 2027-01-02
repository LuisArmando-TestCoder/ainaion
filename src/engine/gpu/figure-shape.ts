/** @central The being's shape on the GPU: the mesh of every body it can wear and the bones that pose whichever it wears. It is uploaded once and shared by everyone who draws the being, the world and the white room, so `wear` changes the body everywhere at once. Whoever poses other people brings their own bones and draws either body with `drawCopies`. A body that wears a mask is drawn `masked`: the same mesh with its face and hair pressed in behind it, made the first time somebody wears one. */
import { ballOf, type MeshBall } from '../mesh/measured.ts';
import type { BodyName } from '../body/bodies.ts';
import { restNormals, FIGURE_VERTEX_BYTES, type FigureMesh } from '../body/figure-mesh.ts';
import { underMask } from '../mesh/skull-mask-fit.ts';
import { DUAL_QUATERNION_FLOATS } from '../math/dual-quaternion.ts';

export interface FigureShape {
  readonly boneCount: number;
  readonly rest: Readonly<Record<BodyName, MeshBall>>;
  readonly worn: () => BodyName;
  readonly boneLayout: GPUBindGroupLayout;
  readonly boneGroup: GPUBindGroup;
  readonly wear: (body: BodyName) => void;
  readonly pose: (bones: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, isMasked?: boolean) => void;
  readonly drawCopies: (pass: GPURenderPassEncoder, body: BodyName, copies: number, first?: number, isMasked?: boolean) => void;
}

interface Uploaded {
  readonly positions: GPUBuffer;
  readonly masked: () => GPUBuffer;
  readonly skin: readonly GPUBuffer[];
  readonly indices: GPUBuffer;
  readonly format: GPUIndexFormat;
  readonly count: number;
}

export const FIGURE_VERTEX_BUFFERS: readonly GPUVertexBufferLayout[] = [
  { arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
  { arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }] },
  {
    arrayStride: FIGURE_VERTEX_BYTES,
    attributes: [
      { shaderLocation: 2, offset: 0, format: 'unorm8x4' },
      { shaderLocation: 3, offset: 4, format: 'uint8x4' },
      { shaderLocation: 4, offset: 8, format: 'unorm8x4' },
    ],
  },
];

export function createFigureShape(device: GPUDevice, meshes: Readonly<Record<BodyName, FigureMesh>>, first: BodyName, boneCount: number): FigureShape {
  const filled = (label: string, data: ArrayBufferView, usage: GPUBufferUsageFlags): GPUBuffer => {
    const size = Math.ceil(data.byteLength / 4) * 4;
    const buffer = device.createBuffer({ label, size, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data.buffer, data.byteOffset, size);
    return buffer;
  };
  const uploaded = (name: BodyName): Uploaded => {
    const mesh = meshes[name];
    let masked: GPUBuffer | undefined;
    return {
      positions: filled(`${name} positions`, mesh.positions, GPUBufferUsage.VERTEX),
      masked: () => (masked ??= filled(`${name} masked`, underMask(name, mesh.positions), GPUBufferUsage.VERTEX)),
      skin: [filled(`${name} normals`, restNormals(mesh), GPUBufferUsage.VERTEX), filled(`${name} skin`, mesh.attributes, GPUBufferUsage.VERTEX)],
      indices: filled(`${name} indices`, mesh.indices, GPUBufferUsage.INDEX),
      format: mesh.indices instanceof Uint16Array ? 'uint16' : 'uint32',
      count: mesh.indexCount,
    };
  };
  const bodies: Readonly<Record<BodyName, Uploaded>> = { female: uploaded('female'), male: uploaded('male') };
  const drawn = (pass: GPURenderPassEncoder, { positions, masked, skin, indices, format, count }: Uploaded, copies: number, first = 0, isMasked = false): void => {
    [isMasked ? masked() : positions, ...skin].forEach((buffer, slot) => pass.setVertexBuffer(slot, buffer));
    pass.setIndexBuffer(indices, format);
    pass.drawIndexed(count, copies, 0, 0, first);
  };
  const rest = { female: ballOf(meshes.female.positions, 3), male: ballOf(meshes.male.positions, 3) };
  let worn = first;
  const bones = device.createBuffer({ label: 'figure bones', size: boneCount * DUAL_QUATERNION_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const boneLayout = device.createBindGroupLayout({ label: 'figure bones', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  return {
    boneCount,
    rest,
    worn: () => worn,
    boneLayout,
    boneGroup: device.createBindGroup({ layout: boneLayout, entries: [{ binding: 0, resource: { buffer: bones } }] }),
    wear: (body) => {
      worn = body;
    },
    pose: (frames) => device.queue.writeBuffer(bones, 0, frames.buffer, frames.byteOffset, frames.byteLength),
    draw: (pass, isMasked) => drawn(pass, bodies[worn], 1, 0, isMasked),
    drawCopies: (pass, body, copies, first, isMasked) => drawn(pass, bodies[body], copies, first, isMasked),
  };
}
