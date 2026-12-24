/** @central How the page talks to the chemist. The chemist gets its own thread, always with one more slice waiting so it never idles, and the page never waits. Where a browser refuses the thread, the same chemist works here in small slices. */
import { type Answer, type Ask, createChemist, type Order, type Picture, type Study } from './chemist.ts';
import type { Molecule } from '../../engine/matter/index.ts';

export const CHEMISTRY = { inFlight: 2, frameShare: 0.8, longestTick: 100, sliceMilliseconds: 4 } as const;

export interface Chemistry {
  readonly start: (order: Order) => void;
  readonly choose: (index: number) => void;
  readonly study: (molecule: Molecule) => Promise<Study>;
  readonly join: (atoms: readonly string[]) => Promise<Study>;
  readonly tick: (frameSeconds: number) => void;
  readonly watch: (seen: (picture: Picture) => void) => void;
}

interface Line {
  readonly say: (ask: Ask) => void;
  readonly longestTick: () => number;
}

type OpenLine = (hear: (answer: Answer) => void) => Line;

export const here: OpenLine = (hear) => {
  const chemist = createChemist();
  return {
    longestTick: () => CHEMISTRY.sliceMilliseconds,
    say: (ask) => {
      const answer = chemist.hear(ask);
      if (answer) hear(answer);
    },
  };
};

export function inThread(source: string, signal: AbortSignal): OpenLine {
  return (hear) => {
    const address = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    const thread = new Worker(address);
    let fallback: Line | undefined;
    const unanswered: Ask[] = [];
    const answered = ({ data }: MessageEvent<Answer>): void => {
      unanswered.shift();
      hear(data);
    };
    const refused = (): void => {
      thread.terminate();
      fallback = here(hear);
      unanswered.splice(0).forEach(fallback.say);
    };
    thread.addEventListener('message', answered, { signal });
    thread.addEventListener('error', refused, { signal, once: true });
    signal.addEventListener('abort', () => {
      thread.terminate();
      URL.revokeObjectURL(address);
    }, { once: true });
    return {
      longestTick: () => fallback?.longestTick() ?? CHEMISTRY.longestTick,
      say: (ask) => {
        if (fallback) return fallback.say(ask);
        unanswered.push(ask);
        thread.postMessage(ask);
      },
    };
  };
}

export function createChemistry(openLine: OpenLine): Chemistry {
  const waiting = new Map<number, (study: Study) => void>();
  let asked = 0;
  let inFlight = 0;
  let isAtRest = true;
  let seen: (picture: Picture) => void = () => undefined;
  const line = openLine((answer) => {
    inFlight--;
    if (answer.kind === 'picture') {
      isAtRest = answer.picture.reading?.isComplete === true || !answer.picture.molecule.atoms.length;
      return seen(answer.picture);
    }
    waiting.get(answer.number)?.(answer.study);
    waiting.delete(answer.number);
  });
  const say = (ask: Ask): void => {
    inFlight++;
    line.say(ask);
  };
  const answerTo = (make: (number: number) => Ask): Promise<Study> =>
    new Promise((resolve) => {
      const number = ++asked;
      waiting.set(number, resolve);
      say(make(number));
    });
  return {
    start: (order) => {
      isAtRest = false;
      say({ kind: 'start', order });
    },
    choose: (index) => {
      isAtRest = false;
      say({ kind: 'choose', index });
    },
    study: (molecule) => answerTo((number) => ({ kind: 'study', number, molecule })),
    join: (atoms) => answerTo((number) => ({ kind: 'join', number, atoms })),
    tick: (frameSeconds) => {
      if (isAtRest || inFlight >= CHEMISTRY.inFlight) return;
      say({ kind: 'tick', milliseconds: Math.min(line.longestTick(), Math.max(CHEMISTRY.sliceMilliseconds, frameSeconds * 1000 * CHEMISTRY.frameShare)) });
    },
    watch: (next) => {
      seen = next;
    },
  };
}
