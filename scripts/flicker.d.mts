export interface Moment {
  readonly at: number;
  readonly shows: 'nothing' | 'sign' | 'letter';
}
export type Score = readonly Moment[];
export const LAST_LINE_SECONDS: number;
export function writeScores(seed: number, count: number): { readonly passing: readonly Score[]; readonly waiting: readonly Score[] };
export function keyframesOf(name: string, score: Score, seconds: number): readonly [string, string];
