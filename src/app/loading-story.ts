/** @central The story that is told while the world loads, before any script has run. It is the approved tale Ante Ainaion in ten lines. Each line stays where it was told and rises to make room for the next. The story is told whole, and it is let go only when everything behind it is ready, so nobody is left before an empty page; who comes back to a life already begun waits only for the world. Small letters only, because the signs of Yarndings 20 have no safe capitals. */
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

export const LINE_SECONDS = 3;

export const STORY_SECONDS = LOADING_STORY.length * LINE_SECONDS;

function secondsTold(): number | null {
  const [flicker] = document.querySelector('#story b')?.getAnimations() ?? [];
  return typeof flicker?.currentTime === 'number' ? flicker.currentTime / 1000 : null;
}

export type Showing = 'nothing' | 'story' | 'room' | 'world';

export function showingOf({ isWorldOpen, isRoomReady, isStoryOver }: { readonly isWorldOpen: boolean; readonly isRoomReady: boolean; readonly isStoryOver: boolean }): Showing {
  if (isWorldOpen) return 'world';
  if (!isRoomReady) return 'nothing';
  return isStoryOver ? 'room' : 'story';
}

export interface Waiting {
  readonly isReady: boolean;
  readonly isComingBack: boolean;
}

export function mayEnd({ isReady, isComingBack }: Waiting, told: number | null): boolean {
  return isReady && (isComingBack || told === null || told >= STORY_SECONDS);
}

export interface Storyteller {
  readonly hasEnded: () => boolean;
  readonly endWhenAllowed: (waiting: Waiting) => void;
}

export function createStoryteller(): Storyteller {
  const { dataset } = document.body;
  return {
    hasEnded: () => dataset.story === 'over',
    endWhenAllowed: (waiting) => {
      if (mayEnd(waiting, secondsTold())) dataset.story = 'over';
    },
  };
}
