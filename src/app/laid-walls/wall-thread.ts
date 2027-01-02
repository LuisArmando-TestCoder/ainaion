/** @central The thread that lays the stones of walls. It is handed a wall once, sorts its faces into cells and tells which there are; from then on it lays any cell it is asked for, as a picture of some `level` or, without one, as a mesh to be touched, and hands the stones over without copying. */
import { hurried } from '../../engine/math/index.ts';
import { feltMeshBuffersOf, type IndexedWall, indexedWallPatiently, laidFelt, laidMesh, type LaidLevel, type WallFaces } from '../../engine/mesh/index.ts';

export type WallAsk = { readonly wall: number; readonly faces: readonly WallFaces[] } | { readonly wall: number; readonly key: string; readonly level?: LaidLevel };

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<WallAsk>) => void; postMessage: (answer: unknown, handed: readonly ArrayBufferLike[]) => void };
const walls = new Map<number, IndexedWall>();

thread.onmessage = ({ data: ask }) => {
  if ('faces' in ask) {
    const indexed = hurried(indexedWallPatiently(ask.faces));
    walls.set(ask.wall, indexed);
    thread.postMessage([...indexed.cells].map(([key, { kind, place }]) => ({ key, kind, place })), []);
    return;
  }
  const wall = walls.get(ask.wall)!;
  const cell = wall.cells.get(ask.key)!;
  if (!ask.level) {
    const felt = laidFelt(wall, cell);
    thread.postMessage(felt, feltMeshBuffersOf(felt));
    return;
  }
  const laid = laidMesh(wall, cell, ask.level);
  thread.postMessage(laid, [laid.words.buffer]);
};
