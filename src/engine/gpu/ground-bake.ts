/** @central The ground of a planet as the graphics card keeps it: how high it lies and what covers it. A small planet is baked whole, once. A planet cut into tiles is baked bit by bit, as `attend` learns where the eyes are, and only the tiles that are new. It is laid broadly at birth, as from afar, so nothing can ever be drawn on ground that is not there yet. `pieces` lists what there is to draw. */
import { shaderOf } from './late-pipeline.ts';
import type { Vec3 } from '../math/vec3.ts';
import { cubeSphereOf } from '../world/cube-sphere.ts';
import { createTileBook, GROUND_TILES, isTiled, keyOf, type Tile, tileBounds, TILE_HEADER } from '../world/ground-tiles.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { createGroundSpans, type GroundSpan, readLowest } from './ground-spans.ts';
import { riverRowsIfAny } from './line-rows.ts';
import { BAKE_WORKGROUP, bakeWgsl } from './height-bake.ts';
import { SURFACE_WORDS, surfaceBakeWgsl } from './surface-bake.ts';

const WORD_BYTES = 4;
const SEEN_FROM_AFAR = 100;

export interface GroundPiece {
  readonly index: number;
  readonly center: Vec3;
  readonly angularRadius: number;
  readonly span: GroundSpan;
  readonly lowest: number;
  readonly strays?: readonly number[] | undefined;
}

export interface GroundStore {
  readonly heights: GPUBuffer;
  readonly surface: GPUBuffer;
  readonly attend: (eye: Vec3) => void;
  readonly pieces: () => readonly GroundPiece[];
}

interface Bake {
  readonly label: string;
  readonly code: string;
  readonly buffers: readonly GPUBuffer[];
}

function createBaker(device: GPUDevice, bakes: readonly Bake[], lines: readonly GPUBindGroupEntry[]): (points: number, todo?: GPUBufferBinding) => void {
  const ready = bakes.map(({ label, code, buffers }) => ({ buffers, pipeline: device.createComputePipeline({ label, layout: 'auto', compute: { module: shaderOf(device, { label, code }), entryPoint: 'main' } }) }));
  return (points, todo) => {
    const encoder = device.createCommandEncoder();
    for (const { pipeline, buffers } of ready) {
      const resources: readonly GPUBufferBinding[] = [...buffers.map((buffer) => ({ buffer })), ...(todo ? [todo] : [])];
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [...resources.map((resource, binding) => ({ binding, resource })), ...lines] }));
      pass.dispatchWorkgroups(Math.ceil(points / BAKE_WORKGROUP));
      pass.end();
    }
    device.queue.submit([encoder.finish()]);
  };
}

export function createGroundStore(device: GPUDevice, plan: PlanetPlan): GroundStore {
  const { shape } = plan.recipe;
  const anywhere: GroundSpan = { low: 0, high: shape.terrainCeiling };
  const { chunkCount, heightsPerChunk, chunkCenter, chunkAngularRadius } = cubeSphereOf(shape);
  const tiled = isTiled(shape);
  const points = (tiled ? GROUND_TILES.slots : chunkCount) * heightsPerChunk;
  const heights = device.createBuffer({ label: 'terrain heights', size: ((tiled ? TILE_HEADER.floats : 0) + points) * WORD_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
  const surface = device.createBuffer({ label: 'terrain surface', size: points * SURFACE_WORDS * WORD_BYTES, usage: GPUBufferUsage.STORAGE });
  const bake = createBaker(device, [
    { label: 'height bake', code: bakeWgsl(plan), buffers: [heights] },
    { label: 'surface bake', code: surfaceBakeWgsl(plan), buffers: [heights, surface] },
  ], riverRowsIfAny(device, plan));
  if (!tiled) {
    bake(points);
    const lowestOf = readLowest(device, heights, heightsPerChunk);
    const pieces = Array.from({ length: chunkCount }, (_, index): GroundPiece => ({
      index,
      center: chunkCenter(index),
      angularRadius: chunkAngularRadius(index),
      span: anywhere,
      get lowest() {
        return lowestOf(index) ?? anywhere.low;
      },
    }));
    return { heights, surface, attend: () => undefined, pieces: () => pieces };
  }
  const book = createTileBook(shape);
  const todo = device.createBuffer({ label: 'tiles to bake', size: GROUND_TILES.slots * WORD_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const spans = createGroundSpans(device, heights, { from: TILE_HEADER.floats, each: heightsPerChunk });
  const pieceOf = (index: number, tile: Tile): GroundPiece => {
    const key = keyOf(tile);
    return {
      index,
      ...tileBounds(shape, tile),
      get span() {
        return spans.of(key) ?? anywhere;
      },
      get lowest() {
        return (spans.of(key) ?? anywhere).low;
      },
      get strays() {
        return spans.of(key)?.strays;
      },
    };
  };
  let pieces: readonly GroundPiece[] = [];
  const attend = (eye: Vec3): void => {
    const { changed, fresh } = book.attend(eye);
    if (!changed) return;
    device.queue.writeBuffer(heights, 0, book.header());
    pieces = [...book.shown()].map(([index, tile]) => pieceOf(index, tile));
    if (fresh.length === 0) return;
    device.queue.writeBuffer(todo, 0, new Uint32Array(fresh));
    bake(fresh.length * heightsPerChunk, { buffer: todo, size: fresh.length * WORD_BYTES });
    spans.read(fresh, book.shown());
  };
  attend([0, shape.radius * SEEN_FROM_AFAR, 0]);
  return { heights, surface, attend, pieces: () => pieces };
}
