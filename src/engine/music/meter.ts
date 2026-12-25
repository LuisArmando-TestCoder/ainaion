/** @central How music counts here: always in four. A bar has four beats and 64 ticks, the finest step anything may start on. A phrase fills one bar and sounds four times, which makes a group; four groups make a theme; four themes make a round, in which the first theme keeps coming back. A pace is how many bars fit into SPAN_SECONDS. Every pace is a small whole number, so two songs that sound together always meet again, and until they do their beats cross as a polyrhythm. */
export const FOUR = 4;
export const TICKS = 64;
export const SPAN_SECONDS = 16;

export type Grid = 4 | 8 | 16 | 32 | 64;
export type Pace = 2 | 3 | 4 | 5 | 6 | 8;

export const barSeconds = (pace: Pace): number => SPAN_SECONDS / pace;
export const ticksOf = (grid: Grid): number => TICKS / grid;

export interface Place {
  readonly repeat: number;
  readonly group: number;
  readonly theme: number;
  readonly groupsPlayed: number;
}

export function placeOfBar(bar: number): Place {
  const groupsPlayed = Math.floor(bar / FOUR);
  return { repeat: bar % FOUR, group: groupsPlayed % FOUR, theme: Math.floor(groupsPlayed / FOUR), groupsPlayed };
}
