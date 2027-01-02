/** @central What a body has just felt and need not feel again. Whoever stands still asks the same gaps of the same walls at every step, and the answer is the same. `over` lends a ground this memory, and `gapToward` looks there first. An answer is kept for a moment only, each for its own length, so they are never all asked anew in one step. As soon as one answer comes back changed, something round the body has moved and everything else is forgotten too. A ground that is made into another, such as one without its walls, no longer has the memory. */
import type { Restore } from '../math/restore.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { FeltAgain, Ground } from './walker.ts';

export const FELT_AGAIN = { finest: 1e-4, changes: 0.001, lasts: { least: 0.05, step: 0.0166, lengths: 6 } } as const;

export interface FeltMemory {
  readonly pass: (seconds: number) => void;
  readonly over: (ground: Ground) => Ground;
  readonly keep: () => Restore;
}

interface Answer {
  readonly gap: number | null;
  readonly until: number;
}

const keyOf = (from: Vec3, toward: Vec3, reach: number): string => [...from, ...toward, reach].map((value) => Math.round(value / FELT_AGAIN.finest)).join();
const hasChanged = (before: number | null, after: number | null): boolean => (before === null || after === null ? before !== after : Math.abs(before - after) > FELT_AGAIN.changes);

export function createFeltMemory(): FeltMemory {
  const { least, step, lengths } = FELT_AGAIN.lasts;
  let answers = new Map<string, Answer>();
  let of: Ground['under'] | null = null;
  let now = 0;
  let asked = 0;
  const gap: FeltAgain['gap'] = (from, toward, reach, ask) => {
    const key = keyOf(from, toward, reach);
    const known = answers.get(key);
    if (known && now < known.until) return known.gap;
    const answer = ask();
    if (known && hasChanged(known.gap, answer)) answers.clear();
    answers.set(key, { gap: answer, until: now + least + step * (asked++ % lengths) });
    return answer;
  };
  return {
    pass: (seconds) => {
      now += seconds;
      const forgets = now - least;
      answers.forEach(({ until }, key) => {
        if (until < forgets) answers.delete(key);
      });
    },
    over: (ground) => {
      if (ground.under !== of) answers.clear();
      of = ground.under;
      return { ...ground, feltAgain: { of, gap } };
    },
    keep: () => {
      const kept = { answers: new Map(answers), of, now, asked };
      return () => {
        ({ answers, of, now, asked } = kept);
      };
    },
  };
}
