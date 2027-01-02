/** @central The thread that lays the stones of walls. It is handed a wall once, sorts its faces into cells and tells which there are; from then on it lays any cell it is asked for and hands the stones over without copying. */
import { hurried } from '../../engine/math/index.ts';
import { type IndexedWall, indexedWallPatiently, laidMesh, type StoneLevel, type WallMesh } from '../../engine/mesh/index.ts';

export type WallAsk = { readonly wall: number; readonly meshes: readonly WallMesh[] } | { readonly wall: number; readonly key: string; readonly level: StoneLevel };

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<WallAsk>) => void; postMessage: (answer: unknown, handed: readonly ArrayBufferLike[]) => void };
const walls = new Map<number, IndexedWall>();

thread.onmessage = ({ data: ask }) => {
  if ('meshes' in ask) {
    const indexed = hurried(indexedWallPatiently(ask.meshes));
    walls.set(ask.wall, indexed);
    thread.postMessage([...indexed.cells].map(([key, { kind, place }]) => ({ key, kind, place })), []);
    return;
  }
  const wall = walls.get(ask.wall)!;
  const laid = laidMesh(wall, wall.cells.get(ask.key)!, ask.level);
  thread.postMessage(laid, [laid.words.buffer]);
};
