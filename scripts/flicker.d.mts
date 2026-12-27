export interface Moment {
  readonly at: number;
  readonly shows: 'nothing' | 'sign' | 'letter';
}
export type Score = readonly Moment[];
export function writeScores(seed: number, count: number): readonly Score[];
export function keyframesOf(name: string, score: Score): readonly [string, string];
