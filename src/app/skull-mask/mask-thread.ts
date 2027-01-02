/** @central The thread that carves the skull mask. It hears which level is wanted, does the whole of that work, and hands the mesh over without copying. */
import { type MaskLevel, skullMaskMesh } from '../../engine/mesh/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<MaskLevel>) => void; postMessage: (answer: unknown, handed: readonly ArrayBufferLike[]) => void };
thread.onmessage = ({ data: level }) => {
  const mask = skullMaskMesh(level);
  thread.postMessage(mask, [mask.vertices, mask.indices.buffer]);
};
