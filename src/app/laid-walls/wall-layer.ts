/** @central Lays the stones of walls beside the running world, to be seen and to be felt, so no picture and no step ever waits for a mason. One thread does it, started with the first wall that comes in sight, and answers in the order it is asked. Where a browser refuses the thread, every question is turned down and the plain walls stay. */
import type { IndexWall, LaidCell } from '../../engine/gpu/index.ts';
import type { FeltMesh, LaidMesh } from '../../engine/mesh/index.ts';
import { createAskedThread } from '../asked-thread.ts';
import wallThread from './wall-thread.ts?thread';
import type { WallAsk } from './wall-thread.ts';

export function createWallLayer(signal: AbortSignal): IndexWall {
  const ask = createAskedThread<WallAsk>(wallThread, signal);
  let walls = 0;
  return async (faces) => {
    const wall = walls++;
    const cells = await ask<readonly LaidCell[]>({ wall, faces });
    return { cells, lay: (key, level) => ask<LaidMesh>({ wall, key, level }), feel: (key) => ask<FeltMesh>({ wall, key }) };
  };
}
