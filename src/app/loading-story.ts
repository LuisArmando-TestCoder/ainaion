/** @central The story that is told while the world loads, one line at a time, before any script has run. It is the approved tale Ante Ainaion in ten breaths, and it ends where the white room begins: the room waits until the line being told is over, and never longer than one line. Small letters only, because the signs of Yarndings 20 have no safe capitals. */
export const LOADING_STORY: readonly string[] = [
  'il habeva un strata',
  'cata anno plus personas',
  'le citate mangiava le celo',
  'illes aperiva portas',
  'le stellas se obscurava',
  'le lampas se extingueva',
  'remaneva un porta',
  'detra illo nihil',
  'alicuno pensava a un valle',
  'le camera se aperiva',
];

export const LINE_SECONDS = 3.6;

export function breathAfter(told: number): number {
  const wholeStory = LOADING_STORY.length * LINE_SECONDS;
  return told >= wholeStory ? told : Math.ceil(told / LINE_SECONDS) * LINE_SECONDS;
}

function secondsTold(): number | null {
  const [flicker] = document.querySelector('#story p')?.getAnimations({ subtree: true }) ?? [];
  return typeof flicker?.currentTime === 'number' ? flicker.currentTime / 1000 : null;
}

function silenceFrom(line: number): void {
  document.querySelectorAll<HTMLElement>('#story p').forEach((told, index) => (told.hidden = index >= line));
}

export type Showing = 'nothing' | 'story' | 'room' | 'world';

export function showingOf({ isWorldOpen, isRoomReady, isStoryOver }: { readonly isWorldOpen: boolean; readonly isRoomReady: boolean; readonly isStoryOver: boolean }): Showing {
  if (isWorldOpen) return 'world';
  if (!isRoomReady) return 'nothing';
  return isStoryOver ? 'room' : 'story';
}

export interface Storyteller {
  readonly hasEnded: () => boolean;
  readonly endAfterTheLine: () => void;
}

export function createStoryteller(): Storyteller {
  const { dataset } = document.body;
  let endsAt: number | undefined;
  return {
    hasEnded: () => dataset.story === 'over',
    endAfterTheLine: () => {
      const told = secondsTold();
      if (told !== null && endsAt === undefined) {
        endsAt = breathAfter(told);
        silenceFrom(Math.round(endsAt / LINE_SECONDS));
      }
      if (told === null || told >= (endsAt ?? 0)) dataset.story = 'over';
    },
  };
}
