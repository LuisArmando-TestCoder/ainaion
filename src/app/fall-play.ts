/** @central Between the controls and the being in free fall: what the keys ask of the body, which short help to show and when, and where a fall from the sky begins. */
import type { FallAsk, FallReading } from '../engine/physics/index.ts';
import type { MoveCommand } from './steering.ts';

export const FALL_PLAY = { over: 'golden-valley', from: 6200, counts: 30, lookUp: -0.5, shownFor: { fall: 7, move: 12, more: 12, again: 14 }, moreFrom: 2, trembles: 0.006, tremblesAt: 2600 } as const;

export type FallHelp = 'none' | 'fall' | 'move' | 'more' | 'again' | 'watch';

export const fallAskOf = ({ aside, ahead, sliding, jumping, sprinting }: MoveCommand): FallAsk => ({ bank: aside, pitch: ahead, arrow: sliding, performs: jumping, twists: sprinting });

export interface FallHint {
  readonly step: (fall: FallReading | null, replay: { readonly isReady: boolean; readonly isPlaying: boolean }, isFree: boolean, seconds: number) => FallHelp;
  readonly forget: () => void;
}

const helpNow = (fall: FallReading | null, { isReady, isPlaying }: { readonly isReady: boolean; readonly isPlaying: boolean }): FallHelp => {
  if (isPlaying) return 'watch';
  if (!fall) return isReady ? 'again' : 'none';
  if (!fall.isOpen) return fall.flow.clean === 0 ? 'fall' : 'none';
  return fall.flow.clean >= FALL_PLAY.moreFrom ? 'more' : 'move';
};

export function createFallHint(): FallHint {
  const spent = { fall: 0, move: 0, more: 0, again: 0 };
  return {
    step: (fall, replay, isFree, seconds) => {
      if (!isFree) return 'none';
      const help = helpNow(fall, replay);
      if (help === 'none' || help === 'watch') return help;
      if (help !== 'again') spent.again = 0;
      spent[help] += seconds;
      return spent[help] < FALL_PLAY.shownFor[help] ? help : 'none';
    },
    forget: () => {
      spent.again = 0;
    },
  };
}

export const metresLeft = (above: number): string => {
  const step = above > 1000 ? 100 : above > 100 ? 10 : 1;
  return `${String(Math.max(0, Math.round(above / step)) * step).replace(/\B(?=(\d{3})+$)/, ' ')} m`;
};

