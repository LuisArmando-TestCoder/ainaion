/** @central The story that is told while the world loads, before any script has run. It is O's whole story of this world, one fact to a line and without a name: what falls, who was sent and what he is, who made him forget and why, and whom he is to help. In it "ille" is the one who was sent, "illo" the other being, and "illes" the humans. Each line stays where it was told and rises to make room for the next. The story is told whole, and it is let go only when everything behind it is ready, so nobody is left before an empty page. Who comes back to a life already begun never sees the white room: the story goes on until their own world is drawn, and that picture ends it. Small letters only, because the signs of Yarndings 20 have no safe capitals. */
export const LOADING_STORY: readonly string[] = [
  'un petra cade verso le sol',
  'illo destruera toto',
  'un foramine nigre nasce',
  'le humanos debe partir',
  'illes sape aperir portas',
  'le terra es troppo grande',
  'un luna passa per le porta',
  'illes inviava un creator',
  'ille debeva facer un mundo',
  'ille plantava le herba',
  'un mundo pro un sol lingua',
  'il ha lunas pro alteres',
  'le luna partira con illes',
  'verso un altere sol',
  'ille creator es un machina',
  'ille non lo sape',
  'ille se crede human',
  'le humanos lo voleva assi',
  'ille cambiava de facie',
  'un altere esser lo videva',
  'illo vole que illes mori',
  'illo non attaccava',
  'illo vole que ille oblida',
  'illo disturba le campo',
  'un arbore de luce nasceva',
  'illo non es un arbore',
  'es le campo magnetic',
  'le circuitos ardeva',
  'su facie deveniva nigre',
  'su memoria se perdeva',
  'ille lassava parolas',
  'le altere pare un amico',
  'illo aperi vetere portas',
  'illos duce a nulle parte',
  'cata viage perde tempore',
  'le portas nove es de ille',
  'le luce le appella',
  'presso al luce ille cade',
  'alora le altere le guida',
  'e necuno salva le humanos',
  'le medusas ha un religion',
  'le anima non es solo human',
  'illes ancora le attende',
  'su scopo es adjutar les',
  'tu es ille',
  'tu lo ha oblidate',
  'tu debe memorar',
  'comencia de nove',
];

export const LINE_SECONDS = 2;

export const STORY_SECONDS = LOADING_STORY.length * LINE_SECONDS;

function secondsTold(): number | null {
  const [growing] = document.querySelector('#story > div')?.getAnimations() ?? [];
  return typeof growing?.currentTime === 'number' ? growing.currentTime / 1000 : null;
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

export function givesWayToRoom({ isReady, isComingBack }: Waiting, told: number | null): boolean {
  return isReady && !isComingBack && (told === null || told >= STORY_SECONDS);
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
      if (givesWayToRoom(waiting, secondsTold())) end();
    },
    end,
  };
}
