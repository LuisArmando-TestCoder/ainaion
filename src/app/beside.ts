/** @central Long work done beside the running world: a thread of its own does it and is let go the moment it has answered; where a browser refuses the thread, the page does the work itself in small slices. */
import type { Patient } from '../engine/math/index.ts';

export function workedOutBeside<Result>(source: string, work: () => Patient<Result>, inSlices: (work: Patient<Result>) => Promise<Result>, signal: AbortSignal): Promise<Result> {
  return new Promise((resolve, reject) => {
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const thread = new Worker(address);
    const letGo = (): void => {
      thread.terminate();
      URL.revokeObjectURL(address);
    };
    thread.addEventListener('message', ({ data }: MessageEvent<Result>) => {
      letGo();
      resolve(data);
    }, { signal, once: true });
    thread.addEventListener('error', () => {
      letGo();
      inSlices(work()).then(resolve, reject);
    }, { signal, once: true });
    signal.addEventListener('abort', letGo, { once: true });
  });
}
