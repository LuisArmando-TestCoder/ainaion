/** @central Holds the mesh of every rock model at every level, for whoever draws rocks: the picture and the shade. The levels for a walker's distance and beyond are laid before the first picture. The close ones have many corners and are needed for few stones, so each is laid when somebody first comes near, `attend` by `attend`, while the next coarser one stands in; then it rises out of it over `ROCK_SHELF.risesOver` pictures. */
import type { LevelSeen } from '../mappings/geometry/index.ts';
import type { Patient } from '../math/patience.ts';
import { ROCK_SURFACE, type RockSurface, rockSurfacePatiently } from '../mesh/rock-surface.ts';
import type { RockSkin } from '../world/rock-skin.ts';
import type { RockLevels, RockRun } from './rock-lists.ts';

export const ROCK_SHELF = { laidAhead: 48, risesOver: 40 } as const;

export const ROCK_VERTEX_BUFFER: GPUVertexBufferLayout = {
  arrayStride: ROCK_SURFACE.bytes,
  attributes: [
    { shaderLocation: 0, offset: ROCK_SURFACE.at, format: 'float32x3' },
    { shaderLocation: 1, offset: ROCK_SURFACE.normal, format: 'snorm8x4' },
    { shaderLocation: 2, offset: ROCK_SURFACE.settled, format: 'float32x3' },
    { shaderLocation: 3, offset: ROCK_SURFACE.settledNormal, format: 'snorm8x4' },
    { shaderLocation: 4, offset: ROCK_SURFACE.course, format: 'float32' },
  ],
};

interface Shelved {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

interface Slot {
  laying: Patient<RockSurface> | undefined;
  mesh: Shelved | undefined;
  rises: number;
}

export interface RockShelf extends RockLevels {
  readonly fill: () => Patient<void>;
  readonly isFull: () => boolean;
  readonly attend: () => void;
  readonly draw: (pass: GPURenderPassEncoder, runs: readonly RockRun[]) => number;
}

export function createRockShelf(device: GPUDevice, skins: readonly RockSkin[]): RockShelf {
  const slots = skins.map(({ levels }) => levels.map((): Slot => ({ laying: undefined, mesh: undefined, rises: 0 })));
  const wanted = new Set<Slot>();
  let isFilled = false;
  const surfaceOf = (model: number, level: number): Patient<RockSurface> => rockSurfacePatiently(skins[model]!.levels[level]!, skins[model]!.levels[level + 1]);
  const shelve = ({ vertices, triangles }: RockSurface): Shelved => {
    const made = (size: number, usage: GPUBufferUsageFlags): GPUBuffer => device.createBuffer({ label: 'rocks', size, usage: usage | GPUBufferUsage.COPY_DST });
    const mesh = { vertices: made(vertices.byteLength, GPUBufferUsage.VERTEX), indices: made(triangles.byteLength, GPUBufferUsage.INDEX), count: triangles.length };
    device.queue.writeBuffer(mesh.vertices, 0, vertices);
    device.queue.writeBuffer(mesh.indices, 0, triangles);
    return mesh;
  };
  const laidOf = (model: number, seen: LevelSeen): LevelSeen => {
    const ofModel = slots[model]!;
    const slot = ofModel[seen.level]!;
    if (slot.mesh) return { level: seen.level, stands: Math.min(seen.stands, slot.rises) };
    slot.laying ??= surfaceOf(model, seen.level);
    wanted.add(slot);
    return { level: ofModel.findIndex(({ mesh, rises }, level) => level > seen.level && mesh !== undefined && rises === 1), stands: 1 };
  };
  return {
    levels: skins.map(({ levels }) => levels),
    laidOf,
    fill: function* () {
      for (const [model, { levels }] of skins.entries()) for (const [level, { around }] of levels.entries()) {
        if (around > ROCK_SHELF.laidAhead && level < levels.length - 1) continue;
        Object.assign(slots[model]![level]!, { mesh: shelve(yield* surfaceOf(model, level)), rises: 1 });
      }
      isFilled = true;
    },
    isFull: () => isFilled,
    attend: () => {
      for (const slot of slots.flat()) if (slot.mesh && slot.rises < 1) slot.rises = Math.min(1, slot.rises + 1 / ROCK_SHELF.risesOver);
      const [slot] = wanted;
      const step = slot?.laying?.next();
      if (!slot || !step?.done) return;
      Object.assign(slot, { mesh: shelve(step.value), laying: undefined });
      wanted.delete(slot);
    },
    draw: (pass, runs) => runs.reduce((triangles, { model, level, first, count }) => {
      const mesh = slots[model]![level]!.mesh!;
      pass.setVertexBuffer(0, mesh.vertices);
      pass.setIndexBuffer(mesh.indices, 'uint32');
      pass.drawIndexed(mesh.count, count, 0, 0, first);
      return triangles + (mesh.count / 3) * count;
    }, 0),
  };
}
