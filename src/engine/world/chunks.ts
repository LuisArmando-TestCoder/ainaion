import { buildHexGrid, nearestCell, type HexGrid } from './hex-planet.ts';

export interface Chunking {
  readonly chunkCount: number;
  readonly cellsOf: readonly Uint32Array[];
  readonly chunkOf: Uint32Array;
  readonly centers: Float64Array;
}

export function partitionIntoChunks(grid: HexGrid, chunkFrequency: number): Chunking {
  const coarse = buildHexGrid(chunkFrequency);
  const chunkOf = new Uint32Array(grid.cellCount);
  const members: number[][] = Array.from({ length: coarse.cellCount }, () => []);
  let hint = 0;
  for (let cell = 0; cell < grid.cellCount; cell++) {
    hint = nearestCell(coarse, [grid.centers[cell * 3]!, grid.centers[cell * 3 + 1]!, grid.centers[cell * 3 + 2]!], hint);
    chunkOf[cell] = hint;
    members[hint]!.push(cell);
  }
  return { chunkCount: coarse.cellCount, cellsOf: members.map((list) => Uint32Array.from(list)), chunkOf, centers: coarse.centers };
}
