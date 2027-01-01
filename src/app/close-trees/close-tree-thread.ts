/** @central The thread that lays the closest shape of a tree model. It hears which model is wanted, grows it from its seed, and hands the mesh over without copying. */
import type { TreeModel } from '../../engine/gpu/index.ts';
import { growTree, treeMesh } from '../../engine/mesh/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<TreeModel>) => void; postMessage: (mesh: unknown, handed: readonly ArrayBufferLike[]) => void };
thread.onmessage = ({ data: { kind, variant, seed } }) => {
  const mesh = treeMesh(growTree(kind, variant, seed), 'close');
  thread.postMessage(mesh, [mesh.vertices, mesh.indices.buffer]);
};
