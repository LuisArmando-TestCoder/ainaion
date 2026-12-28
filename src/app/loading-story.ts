/** @central When the story that is told while the world loads may end, and what is shown meanwhile. Its lines stand in engine/world/script/loading-lines.ts. The world loads while the story is told, and nobody waits for its end: it is let go, wherever it is, as soon as everything behind it is ready, and not before, so nobody is left before an empty page. Who comes back to a life already begun never sees the white room: the story goes on until their own world is drawn, and that picture ends it. */
import { LOADING_STORY } from '../engine/world/index.ts';

export const LINE_SECONDS = 2;

export const STORY_SECONDS = LOADING_STORY.length * LINE_SECONDS;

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

export function givesWayToRoom({ isReady, isComingBack }: Waiting): boolean {
  return isReady && !isComingBack;
}

export interface Storyteller {
  readonly hasEnded: () => boolean;
  readonly giveWayToRoom: (waiting: Waiting) => void;
  readonly end: () => void;
}

export function tellStoryAgain(): void {
  delete document.body.dataset.story;
}

export function createStoryteller(): Storyteller {
  const { dataset } = document.body;
  const end = (): void => {
    dataset.story = 'over';
  };
  return {
    hasEnded: () => dataset.story === 'over',
    giveWayToRoom: (waiting) => {
      if (givesWayToRoom(waiting)) end();
    },
    end,
  };
}
