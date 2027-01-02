/** @central The thread that raises buildings. It hears which one is wanted, does the whole of that work, and hands the mesh over without copying. */
import { hurried } from '../../engine/math/index.ts';
import { type RaiseAsk, raisedBuffersOf, raisedPatiently } from '../../engine/mesh/index.ts';

const thread = globalThis as unknown as { onmessage: (event: MessageEvent<RaiseAsk>) => void; postMessage: (raised: unknown, handed: readonly ArrayBufferLike[]) => void };
thread.onmessage = ({ data }) => {
  const raised = hurried(raisedPatiently(data));
  thread.postMessage(raised, raisedBuffersOf(raised));
};
