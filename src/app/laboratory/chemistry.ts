/** @central How the page talks to the chemist. The chemist gets its own thread, one question in flight at a time, so the page never waits. Where a browser refuses the thread, the same chemist works here in small slices. */
import { type Answer, type Ask, createChemist, type Order, type Picture, type Study } from './chemist.ts';
import type { Molecule } from '../../engine/matter/index.ts';

export const CHEMISTRY = { threadMilliseconds: 11, sliceMilliseconds: 4 } as const;

export interface Chemistry {
  readonly start: (order: Order) => void;
  readonly choose: (index: number) => void;
  readonly study: (molecule: Molecule) => Promise<Study>;
  readonly join: (atoms: readonly string[]) => Promise<Study>;
  readonly tick: () => void;
  readonly watch: (seen: (picture: Picture) => void) => void;
}

interface Line {
  readonly say: (ask: Ask) => void;
  readonly milliseconds: number;
}

type OpenLine = (hear: (answer: Answer) => void) => Line;

export const here: OpenLine = (hear) => {
  const chemist = createChemist();
  return {
    milliseconds: CHEMISTRY.sliceMilliseconds,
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
      get milliseconds() {
        return fallback?.milliseconds ?? CHEMISTRY.threadMilliseconds;
      },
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
  let seen = (_: Picture): void => undefined;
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
    tick: () => {
      if (!isAtRest && inFlight === 0) say({ kind: 'tick', milliseconds: line.milliseconds });
    },
    watch: (next) => {
      seen = next;
    },
  };
}
