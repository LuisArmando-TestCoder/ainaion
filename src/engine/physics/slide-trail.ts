import type { Side } from '../body/anatomy.ts';
import { sliding, type WalkerState } from './walker.ts';

export const SLIDE_TRAIL = { metresBetweenMarks: 0.3 } as const;

export interface SlideTrail {
  readonly step: (walker: WalkerState, seconds: number) => readonly Side[];
}

export function createSlideTrail(): SlideTrail {
  let sinceMark = 0;
  let next: Side = 'L';
  return {
    step: (walker, seconds) => {
      if (!sliding(walker)) {
        sinceMark = 0;
        return [];
      }
      sinceMark += Math.abs(walker.speed) * seconds;
      if (sinceMark < SLIDE_TRAIL.metresBetweenMarks) return [];
      sinceMark = 0;
      const marked = next;
      next = marked === 'L' ? 'R' : 'L';
      return [marked];
    },
  };
}
