/** @central The hand on time. While the player holds the hour, the sun stands exactly where they drag it, and life runs at the pace of the drag: faster, slower, still or backwards. */
export const TIME_HAND = { ordinaryDrag: 45, fastest: 4, stillBelow: 0.05, settlesIn: 0.12 } as const;

export interface TimeHand {
  readonly take: (sunSeconds: number) => void;
  readonly drag: (seconds: number) => void;
  readonly letGo: () => void;
  readonly step: (frameSeconds: number) => void;
  readonly sunSeconds: () => number | null;
  readonly pace: () => number;
}

export function createTimeHand(): TimeHand {
  let held: number | null = null;
  let dragged = 0;
  let dragsAt = 0;
  return {
    take: (sunSeconds) => {
      [held, dragged, dragsAt] = [sunSeconds, 0, 0];
    },
    drag: (seconds) => {
      if (held === null) return;
      held += seconds;
      dragged += seconds;
    },
    letGo: () => {
      held = null;
    },
    step: (frameSeconds) => {
      if (held === null || frameSeconds <= 0) return;
      dragsAt += (dragged / frameSeconds - dragsAt) * (1 - Math.exp(-frameSeconds / TIME_HAND.settlesIn));
      dragged = 0;
    },
    sunSeconds: () => held,
    pace: () => {
      if (held === null) return 1;
      const pace = dragsAt / TIME_HAND.ordinaryDrag;
      return Math.abs(pace) < TIME_HAND.stillBelow ? 0 : Math.max(-TIME_HAND.fastest, Math.min(TIME_HAND.fastest, pace));
    },
  };
}
