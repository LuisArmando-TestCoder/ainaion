/** @central Chooses how finely each run of the skin of the roots is drawn and draws it. A run within reach of a level of FINE_SKIN is laid out in patches, one for every kept triangle, and all others are drawn plain, runs that follow each other in one go. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { HidesBall } from '../world/roots/out-of-sight.ts';
import type { StoneRun } from '../mesh/roots/root-load.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { FINE_SKIN, SKIN_GIVES } from './shaders/fine-skin.wgsl.ts';

export interface PatchLevel {
  readonly pieces: number;
  readonly within: number;
  readonly first: number;
  readonly count: number;
}

export interface Patches {
  readonly steps: Uint8Array<ArrayBuffer>;
  readonly triangles: Uint16Array<ArrayBuffer>;
  readonly levels: readonly PatchLevel[];
}

export const PATCH_STEPS: GPUVertexBufferLayout = { arrayStride: 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'uint8x4' }] };

const LEVELS = FINE_SKIN.levels.map(({ pieces, settles }) => ({ pieces, within: settles[1] }));

export function skinPatches(): Patches {
  const steps: number[] = [];
  const triangles: number[] = [];
  const levels = LEVELS.map(({ pieces, within }): PatchLevel => {
    const [first, base] = [triangles.length, steps.length / 4];
    const placeOf = (row: number, column: number): number => base + (row * (row + 1)) / 2 + column;
    for (let row = 0; row <= pieces; row++) for (let column = 0; column <= row; column++) steps.push(pieces - row, row - column, column, pieces);
    for (let row = 0; row < pieces; row++) for (let column = 0; column <= row; column++) {
      triangles.push(placeOf(row, column), placeOf(row + 1, column), placeOf(row + 1, column + 1));
      if (column < row) triangles.push(placeOf(row, column), placeOf(row + 1, column + 1), placeOf(row, column + 1));
    }
    return { pieces, within, first, count: triangles.length - first };
  });
  return { steps: Uint8Array.from(steps), triangles: Uint16Array.from(triangles), levels };
}

export interface FineRun {
  readonly level: PatchLevel;
  readonly run: StoneRun;
}

export interface RunsDrawn {
  readonly fine: readonly FineRun[];
  readonly plain: readonly { readonly first: number; readonly count: number }[];
}

export type RunSight = (centre: Spot, radius: number) => boolean;

export const runSight = (planes: readonly Plane[], worldOf: (spot: Spot) => Vec3, hides: HidesBall): RunSight =>
  (centre, radius) => sphereTouches(planes, worldOf(centre), radius + SKIN_GIVES) && !hides(centre, radius + SKIN_GIVES);

export function runsDrawn(levels: readonly PatchLevel[], runs: readonly StoneRun[], eye: Spot, isInSight: RunSight): RunsDrawn {
  const fine: FineRun[] = [];
  const plain: { first: number; count: number }[] = [];
  for (const run of runs) {
    const metres = distanceBetween(run.centre, eye) - run.radius;
    const level = run.isLevel ? undefined : levels.find(({ within }) => metres < within);
    if (level) {
      if (isInSight(run.centre as Spot, run.radius)) fine.push({ level, run });
      continue;
    }
    const before = plain.at(-1);
    if (before && before.first + before.count === run.first) before.count += run.count;
    else plain.push({ first: run.first, count: run.count });
  }
  return { fine, plain };
}

export interface FineSkin {
  readonly layout: GPUBindGroupLayout;
  readonly levels: readonly PatchLevel[];
  readonly groupOf: (vertices: GPUBuffer, triangles: GPUBuffer) => GPUBindGroup;
  readonly draw: (pass: GPURenderPassEncoder, fine: readonly FineRun[]) => number;
}

export function createFineSkin(device: GPUDevice): FineSkin {
  const label = 'fine skin';
  const layout = device.createBindGroupLayout({ label, entries: [0, 1].map((binding) => ({ binding, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' as const } })) });
  const { steps, triangles, levels } = skinPatches();
  const filled = (bytes: ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.ceil(bytes.byteLength / 4) * 4, usage, mappedAtCreation: true });
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(bytes.buffer));
    buffer.unmap();
    return buffer;
  };
  const [corners, order] = [filled(steps, GPUBufferUsage.VERTEX), filled(triangles, GPUBufferUsage.INDEX)];
  return {
    layout,
    levels,
    groupOf: (vertices, kept) => device.createBindGroup({ label, layout, entries: [vertices, kept].map((buffer, binding) => ({ binding, resource: { buffer } })) }),
    draw: (pass, fine) => {
      pass.setVertexBuffer(0, corners);
      pass.setIndexBuffer(order, 'uint16');
      return fine.reduce((drawn, { level, run }) => {
        pass.drawIndexed(level.count, run.count / 3, level.first, 0, run.first / 3);
        return drawn + (level.count / 3) * (run.count / 3);
      }, 0);
    },
  };
}
