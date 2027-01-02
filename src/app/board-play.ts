/** @central Between the controls and the hoverboard: which short help to show, and how strong the speed is drawn. Each help is shown for its own while and in its own order, so a rider first learns to go, then to slide and leap, and hears of tricks only in the air. */
import type { BoardStage, RidingNow } from '../engine/physics/index.ts';

export const BOARD_PLAY = { shownFor: { mount: 9, ride: 9, curve: 9, trick: 8 }, streaksAt: [0.25, 0.95], farthestStep: 4 } as const;

export type BoardHelp = 'none' | keyof typeof BOARD_PLAY.shownFor;

export interface BoardHint {
  readonly step: (stage: BoardStage, now: Pick<RidingNow, 'isAloft'> | null, isFree: boolean, seconds: number) => BoardHelp;
}

export function createBoardHint(): BoardHint {
  const spent = { mount: 0, ride: 0, curve: 0, trick: 0 };
  const isLearned = (help: keyof typeof spent): boolean => spent[help] >= BOARD_PLAY.shownFor[help];
  const wanted = (stage: BoardStage, now: Pick<RidingNow, 'isAloft'> | null): keyof typeof spent | null => {
    if (!now) return stage === 'none' ? null : 'mount';
    if (!isLearned('ride')) return 'ride';
    return now.isAloft && !isLearned('trick') ? 'trick' : 'curve';
  };
  return {
    step: (stage, now, isFree, seconds) => {
      const help = isFree ? wanted(stage, now) : null;
      if (!help || isLearned(help)) return 'none';
      spent[help] += seconds;
      return help;
    },
  };
}

export function streaksAt(now: Pick<RidingNow, 'pace'> | null, areShown: boolean): number | undefined {
  if (!now) return undefined;
  const [from, to] = BOARD_PLAY.streaksAt;
  return areShown ? Math.max(0, Math.min(1, (now.pace - from) / (to - from))) : 0;
}
