/** @central A thread that answers questions one after another, in the order they are asked. It starts with the first question, so who never asks never pays for it, and ends with the signal. Where a browser refuses the thread, every question is turned down. */
interface Awaited {
  readonly resolve: (answer: unknown) => void;
  readonly reject: (reason: unknown) => void;
}

export type Asking<Question> = <Answer>(question: Question) => Promise<Answer>;

export function createAskedThread<Question>(source: string, signal: AbortSignal): Asking<Question> {
  const awaited: Awaited[] = [];
  let thread: Worker | undefined;
  const started = (): Worker => {
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const fresh = new Worker(address);
    fresh.addEventListener('message', ({ data }: MessageEvent<unknown>) => awaited.shift()?.resolve(data), { signal });
    fresh.addEventListener('error', (reason) => awaited.splice(0).forEach(({ reject }) => reject(reason)), { signal });
    signal.addEventListener('abort', () => {
      fresh.terminate();
      URL.revokeObjectURL(address);
    }, { once: true });
    return fresh;
  };
  return <Answer>(question: Question) =>
    new Promise<Answer>((resolve, reject) => {
      thread ??= started();
      awaited.push({ resolve: resolve as Awaited['resolve'], reject });
      thread.postMessage(question);
    });
}
