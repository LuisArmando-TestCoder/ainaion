/** @central What a body has just felt and need not feel again. Whoever stands still asks the same gaps of the same walls at every step, and the answer is the same. `over` lends a ground this memory, and `gapToward` looks there first. An answer is kept for a moment only, each for its own length, so they are never all asked anew in one step. Then it is only looked at whether the surface is still there, which takes two questions, and so it is for a line that moved by less than a few millimetres, as the fingers of a breathing body do. Every line is known by where it starts from the body, so whoever walks asks along the same lines at each step, and one that met nothing is taken to meet nothing for two steps more, if neither its ends nor its middle are in anything. And every half second the whole line is asked again. As soon as one answer comes back changed, something round the body has moved and everything else is forgotten too. A ground that is made into another, such as one without its walls, no longer has the memory. */
import type { Restore } from '../math/restore.ts';
import { distanceBetween, sub, type Vec3 } from '../math/vec3.ts';
import type { FeltAgain, Ground } from './walker.ts';

export const FELT_AGAIN = { finest: 1e-4, changes: 0.001, beside: { metres: 0.004, cell: 0.02, turns: 0.05 }, open: { metres: 0.08, wholeAgainAfter: 0.045 }, lasts: { least: 0.05, step: 0.0166, lengths: 6 }, wholeAgainAfter: 0.5 } as const;

export interface FeltMemory {
  readonly pass: (seconds: number, standing?: Vec3) => void;
  readonly over: (ground: Ground) => Ground;
  readonly keep: () => Restore;
}

interface Answer {
  readonly from: Vec3;
  readonly toward: Vec3;
  readonly gap: number | null;
  readonly until: number;
  readonly askedAt: number;
}

const cellOf = (part: number, size: number): number => Math.round(part / size);
const keyOf = (from: Vec3, toward: Vec3, reach: number): string => {
  const { cell, turns } = FELT_AGAIN.beside;
  return `${from.map((part) => cellOf(part, cell)).join()} ${toward.map((part) => cellOf(part, turns)).join()} ${cellOf(reach, cell)}`;
};
const movedFrom = (known: Answer, from: Vec3, toward: Vec3, reach: number): number => distanceBetween(known.from, from) + reach * distanceBetween(known.toward, toward);
const mayStill = ({ gap, askedAt }: Answer, moved: number, now: number): boolean => {
  const { beside, open, wholeAgainAfter } = FELT_AGAIN;
  if (moved < beside.metres) return now - askedAt < wholeAgainAfter;
  return gap === null && moved < open.metres && now - askedAt < open.wholeAgainAfter;
};
const hasChanged = (before: number | null, after: number | null): boolean => (before === null || after === null ? before !== after : Math.abs(before - after) > FELT_AGAIN.changes);

export function createFeltMemory(): FeltMemory {
  const { least, step, lengths } = FELT_AGAIN.lasts;
  let answers = new Map<string, Answer>();
  let of: Ground['under'] | null = null;
  let body: Vec3 = [0, 0, 0];
  let now = 0;
  let asked = 0;
  const gap: FeltAgain['gap'] = (from, toward, reach, ask) => {
    const key = keyOf(sub(from, body), toward, reach);
    const known = answers.get(key);
    const moved = known ? movedFrom(known, from, toward, reach) : Infinity;
    const isSameLine = moved < FELT_AGAIN.finest;
    if (known && isSameLine && now < known.until) return known.gap;
    const until = now + least + step * (asked++ % lengths);
    if (known && mayStill(known, moved, now) && ask.isStill(known.gap)) {
      answers.set(key, { ...known, from, toward, until });
      return known.gap;
    }
    const answer = ask.afresh();
    if (known && isSameLine && hasChanged(known.gap, answer)) answers.clear();
    answers.set(key, { from, toward, gap: answer, until, askedAt: now });
    return answer;
  };
  return {
    pass: (seconds, standing = body) => {
      now += seconds;
      body = standing;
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
      const kept = { answers: new Map(answers), of, body, now, asked };
      return () => {
        ({ answers, of, body, now, asked } = kept);
      };
    },
  };
}
