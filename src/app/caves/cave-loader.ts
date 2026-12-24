/** @central Fetches the worked-out caves. A thread of their own does it beside the running world and is let go the moment it has answered; where a browser refuses the thread, the page works them out itself in small slices. */
import type { Patient } from '../../engine/math/index.ts';
import { type CaveLoad, loadCavePatiently } from '../../engine/mesh/index.ts';

export function loadCaves(source: string, inSlices: (work: Patient<CaveLoad>) => Promise<CaveLoad>, signal: AbortSignal): Promise<CaveLoad> {
  return new Promise((resolve, reject) => {
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const thread = new Worker(address);
    const letGo = (): void => {
      thread.terminate();
      URL.revokeObjectURL(address);
    };
    thread.addEventListener('message', ({ data }: MessageEvent<CaveLoad>) => {
      letGo();
      resolve(data);
    }, { signal, once: true });
    thread.addEventListener('error', () => {
      letGo();
      inSlices(loadCavePatiently()).then(resolve, reject);
    }, { signal, once: true });
    signal.addEventListener('abort', letGo, { once: true });
  });
}
