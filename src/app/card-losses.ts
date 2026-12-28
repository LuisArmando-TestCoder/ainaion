/** @central What the page does when the graphics card lets go of the world, because the card was reset, by this page or by any other program. The being goes on where it was: the page waits until a card answers, then builds everything on it anew from the life it kept, under the loading story. Each loss lowers the finest picture allowed, so a card that broke under the load gets less of it, until the world has run calmly for a while. Only a card that is lost again and again ends the world with a message. */
export const CARD_LOSSES = { most: 4, calmSeconds: 60, breathFrames: 30, awaitedFrames: 900, coarsestLevel: 2 } as const;

export interface CardLosses {
  readonly note: () => void;
  readonly calm: (seconds: number) => void;
  readonly areTooMany: () => boolean;
  readonly finestLevel: (highest: number, start: number) => number;
}

export function createCardLosses(): CardLosses {
  let inARow = 0;
  let calmFor = 0;
  return {
    note: () => {
      inARow += 1;
      calmFor = 0;
    },
    calm: (seconds) => {
      calmFor += seconds;
      if (calmFor >= CARD_LOSSES.calmSeconds) inARow = 0;
    },
    areTooMany: () => inARow >= CARD_LOSSES.most,
    finestLevel: (highest, start) => (inARow === 0 ? highest : Math.min(highest, Math.max(CARD_LOSSES.coarsestLevel, start + 1 - inARow))),
  };
}

export async function cardIsBack(answers: () => Promise<boolean>, nextFrame: () => Promise<void>): Promise<boolean> {
  for (let frame = 1; frame <= CARD_LOSSES.awaitedFrames; frame++) {
    await nextFrame();
    if (frame % CARD_LOSSES.breathFrames === 0 && (await answers())) return true;
  }
  return false;
}
