/** @central Turns "which of these numbered things show in the picture, and how finely" into the fewest draws: neighbours of one level are drawn together, and a gap too short to be worth a draw of its own is drawn over. */
export const HIDDEN = -1;

export interface Run {
  readonly first: number;
  readonly count: number;
  readonly level: number;
}

export function runsWhere(count: number, levelAt: (index: number) => number, bridges = 0): readonly Run[] {
  const runs: { first: number; count: number; readonly level: number }[] = [];
  for (let index = 0; index < count; index++) {
    const level = levelAt(index);
    if (level === HIDDEN) continue;
    const last = runs.at(-1);
    if (last && last.level === level && index - (last.first + last.count) <= bridges) last.count = index - last.first + 1;
    else runs.push({ first: index, count: 1, level });
  }
  return runs;
}
