/** @central Lays the closest shapes of trees beside the running world, in the order they are asked for. The thread starts with the first question, so a world without trees near by never pays for it. Where a browser refuses the thread, every question is turned down and trees keep their near shape. */
import type { LayCloser, TreeMesh } from '../../engine/gpu/index.ts';
import closeTreeThread from './close-tree-thread.ts?thread';

interface Awaited {
  readonly resolve: (mesh: TreeMesh) => void;
  readonly reject: (reason: unknown) => void;
}

export function createCloseTrees(signal: AbortSignal): LayCloser {
  const awaited: Awaited[] = [];
  let thread: Worker | undefined;
  const started = (): Worker => {
    const address = URL.createObjectURL(new Blob([closeTreeThread], { type: 'text/javascript' }));
    const fresh = new Worker(address);
    fresh.addEventListener('message', ({ data }: MessageEvent<TreeMesh>) => awaited.shift()?.resolve(data), { signal });
    fresh.addEventListener('error', (reason) => awaited.splice(0).forEach(({ reject }) => reject(reason)), { signal });
    signal.addEventListener('abort', () => {
      fresh.terminate();
      URL.revokeObjectURL(address);
    }, { once: true });
    return fresh;
  };
  return (model) =>
    new Promise((resolve, reject) => {
      thread ??= started();
      awaited.push({ resolve, reject });
      thread.postMessage(model);
    });
}
