/** @central One's own body moves at once and the relay judges it later. By the time a judgement comes back the body has moved on, and may already have given way by itself. So each word that was sent keeps how far the body had been pushed until then, and only what is still missing of the judgement is asked for. A judgement that has been followed asks for nothing more. */
import { dot, sub, type Vec3 } from '../math/vec3.ts';
import { NO_PUSH } from './standing-apart.ts';

export const RECONCILING = { remembers: 64 } as const;

export interface Reconciling {
  readonly said: (word: number, pushed: Vec3) => void;
  readonly judged: (word: number, shift: Vec3) => void;
  readonly missing: (pushed: Vec3) => Vec3;
}

interface Judgement {
  readonly shift: Vec3;
  readonly pushedThen: Vec3;
}

export function createReconciling(): Reconciling {
  const pushedAt = new Map<number, Vec3>();
  let judgement: Judgement | undefined;
  return {
    said: (word, pushed) => {
      pushedAt.set(word, pushed);
      pushedAt.delete(word - RECONCILING.remembers);
    },
    judged: (word, shift) => {
      const pushedThen = pushedAt.get(word);
      judgement = pushedThen && { shift, pushedThen };
    },
    missing: (pushed) => {
      if (!judgement) return NO_PUSH;
      const { shift, pushedThen } = judgement;
      const left = sub(shift, sub(pushed, pushedThen));
      return dot(left, shift) > 0 ? left : NO_PUSH;
    },
  };
}
