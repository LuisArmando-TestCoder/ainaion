/** @central How the world comes after the white room: once enough tiles have turned the meadow rises around the being, then trees and rocks, each only when all of it has arrived. */
import { type FrameView, type PassName, WHOLLY_OPEN } from '../engine/gpu/index.ts';
import { darkFrontAt } from '../engine/world/index.ts';

export const OPENING = {
  meadow: { from: 0.8, metres: 1.5, growth: 2.1 },
  wood: { from: 1.5, metres: 6, growth: 1.9 },
  farthest: 1200,
  leansWithin: 2.4,
} as const;

type Kind = 'meadow' | 'wood';

const ARRIVES_WITH: Readonly<Record<Kind, readonly PassName[]>> = { meadow: ['grass blades'], wood: ['trees', 'rocks', 'tree shade'] };

export interface Opening {
  readonly step: (secondsOpen: number, seconds: number) => void;
  readonly shown: (secondsOpen: number) => FrameView['opening'];
  readonly isComplete: () => boolean;
}

export function createOpening(hasArrived: (name: PassName) => boolean): Opening {
  const rising: Record<Kind, number> = { meadow: 0, wood: 0 };
  const metresOf = (kind: Kind): number => {
    if (rising[kind] === 0) return 0;
    const metres = OPENING[kind].metres * Math.exp(OPENING[kind].growth * rising[kind]);
    return metres > OPENING.farthest ? WHOLLY_OPEN.meadowMetres : metres;
  };
  return {
    step: (secondsOpen, seconds) => {
      (['meadow', 'wood'] as const).forEach((kind) => {
        if (secondsOpen >= OPENING[kind].from && ARRIVES_WITH[kind].every(hasArrived)) rising[kind] += seconds;
      });
    },
    shown: (secondsOpen) => ({ meadowMetres: metresOf('meadow'), woodMetres: metresOf('wood'), darkMetres: darkFrontAt(secondsOpen) }),
    isComplete: () => metresOf('meadow') >= WHOLLY_OPEN.meadowMetres && metresOf('wood') >= WHOLLY_OPEN.woodMetres,
  };
}

export function leanLeft(secondsOpen: number): number {
  const share = Math.min(1, Math.max(0, secondsOpen / OPENING.leansWithin));
  return 1 - share * share * (3 - 2 * share);
}
