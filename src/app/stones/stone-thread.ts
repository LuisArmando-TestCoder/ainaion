/** @central The thread that works out the fine stone of a rock. It hears which model is wanted, lays every column of its finest level, and hands them over without copying. */
import { hurried } from '../../engine/math/index.ts';
import { finestColumnsPatiently, type SkinAsk } from '../../engine/world/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<SkinAsk>) => void; postMessage: (columns: Float32Array, handed: readonly ArrayBufferLike[]) => void };
thread.onmessage = ({ data }) => {
  const columns = hurried(finestColumnsPatiently(data));
  thread.postMessage(columns, [columns.buffer]);
};
