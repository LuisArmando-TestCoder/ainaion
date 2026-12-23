/** @central How the menu opens. One share, openness, eases between closed and open in real seconds; the pace of the world, the softness of the sound and the strength of the prism all follow it, so they can never disagree. */
export const MENU_MOTION = { opensIn: 1.1, closesIn: 0.7, slowestPace: 0.1, calmPrism: 0.45 } as const;

export interface MenuMotion {
  readonly step: (frameSeconds: number, isOpen: boolean) => void;
  readonly openness: () => number;
  readonly pace: () => number;
  readonly prism: () => { readonly openness: number; readonly seconds: number } | undefined;
}

export function createMenuMotion(isCalm: () => boolean): MenuMotion {
  let progress = 0;
  let drifted = 0;
  const openness = (): number => progress * progress * (3 - 2 * progress);
  return {
    step: (frameSeconds, isOpen) => {
      const moved = isOpen ? frameSeconds / MENU_MOTION.opensIn : -frameSeconds / MENU_MOTION.closesIn;
      progress = Math.min(1, Math.max(0, progress + moved));
      if (progress > 0 && !isCalm()) drifted += frameSeconds;
    },
    openness,
    pace: () => 1 + (MENU_MOTION.slowestPace - 1) * openness(),
    prism: () => (progress > 0 ? { openness: openness() * (isCalm() ? MENU_MOTION.calmPrism : 1), seconds: drifted } : undefined),
  };
}
