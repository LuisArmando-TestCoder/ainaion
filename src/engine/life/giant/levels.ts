/** @central Which version of a giant is drawn. Each level of detail knows how far, in metres, it strays from the true shape. The lightest level whose error stays small on screen is the one shown. A level is only left when the next one is clearly better, so a giant standing on the border does not switch back and forth, and the change itself is a short cross-fade: each pixel belongs to one of the two versions, never to both or neither. */
import type { GiantLevel } from './rig.ts';

export const GIANT_LEVELS = { picturedPixels: 1.8, plainPixels: 3.5, clearlyBetter: 1.15, fadeSeconds: 0.6 } as const;

export interface LevelShown {
  readonly level: number;
  readonly from: number;
  readonly to: number;
}

export interface LevelChoice {
  readonly step: (pixelsPerMetre: number, seconds: number) => void;
  readonly forget: () => void;
  readonly shown: () => readonly LevelShown[];
}

function lightestFit(levels: readonly GiantLevel[], height: number, pixelsPerMetre: number): number {
  const fits = levels.map(({ error, plain }) => error * height * pixelsPerMetre <= (plain ? GIANT_LEVELS.plainPixels : GIANT_LEVELS.picturedPixels));
  return Math.max(0, fits.lastIndexOf(true));
}

export function createLevelChoice(levels: readonly GiantLevel[], height: number): LevelChoice {
  let current: number | undefined;
  let leaving = 0;
  let faded = 1;
  return {
    step: (pixelsPerMetre, seconds) => {
      const lightest = lightestFit(levels, height, pixelsPerMetre / GIANT_LEVELS.clearlyBetter);
      const finest = lightestFit(levels, height, pixelsPerMetre * GIANT_LEVELS.clearlyBetter);
      if (current === undefined) {
        current = lightestFit(levels, height, pixelsPerMetre);
        faded = 1;
        return;
      }
      faded = Math.min(1, faded + seconds / GIANT_LEVELS.fadeSeconds);
      if (faded < 1) return;
      const wanted = Math.max(finest, Math.min(lightest, current));
      if (wanted === current) return;
      [leaving, current, faded] = [current, wanted, 0];
    },
    forget: () => {
      current = undefined;
    },
    shown: () => {
      if (current === undefined) return [];
      if (faded >= 1) return [{ level: current, from: 0, to: 1 }];
      return [{ level: current, from: 0, to: faded }, { level: leaving, from: faded, to: 1 }];
    },
  };
}
