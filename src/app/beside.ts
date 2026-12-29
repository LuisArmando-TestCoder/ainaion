/** @central Long work done beside the running world: a thread of its own does it and is let go the moment it has answered; where a browser refuses the thread, the page does the work itself in small slices. A thread that can already show some of its work sends it on the way as a `PartDone`, and one that needs to know how things stand is told so through a `Talk`. */
import type { Patient } from '../engine/math/index.ts';

export interface PartDone<Part> {
  readonly part: Part;
}

export interface Talk<Part, Word> {
  readonly begin: (say: (word: Word) => void) => void;
  readonly take: (part: Part) => void;
}

const isPartDone = <Part>(answer: unknown): answer is PartDone<Part> => typeof answer === 'object' && answer !== null && 'part' in answer;

export function workedOutBeside<Result, Part = never, Word = never>(source: string, work: () => Patient<Result>, inSlices: (work: Patient<Result>) => Promise<Result>, signal: AbortSignal, talk?: Talk<Part, Word>): Promise<Result> {
  return new Promise((resolve, reject) => {
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const thread = new Worker(address);
    const settled = new AbortController();
    const within = AbortSignal.any([signal, settled.signal]);
    within.addEventListener('abort', () => {
      thread.terminate();
      URL.revokeObjectURL(address);
    }, { once: true });
    thread.addEventListener('message', ({ data }: MessageEvent<Result | PartDone<Part>>) => {
      if (isPartDone<Part>(data)) {
        talk?.take(data.part);
        return;
      }
      settled.abort();
      resolve(data);
    }, { signal: within });
    thread.addEventListener('error', () => {
      settled.abort();
      inSlices(work()).then(resolve, reject);
    }, { signal: within });
    talk?.begin((word) => thread.postMessage(word));
  });
}
