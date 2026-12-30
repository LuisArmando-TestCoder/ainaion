/** @central When the lands that are worked out while one already plays can be entered: the caves, and Voluna beyond the rift. A land is ready only when it can be both stood on and drawn, and this is the only place that says so. Every door into a land is asked for through `door`, so no door shows a land that nobody can step into yet, and every place in the menu names its lands in `landsBefore` and is gone to through `goTo`: at once when they are ready, or else the being stays where it is and leaves by itself the moment they are. Only the latest wish is kept. */
import { isDeepPlace, isRoomPlace, type PortalPair } from '../engine/world/index.ts';
import type { CheatPlace } from './cheats.ts';
import { isLandmark } from './voluna-outlooks.ts';

export const FAR_LANDS = ['caves', 'voluna'] as const;
export type FarLand = (typeof FAR_LANDS)[number];

export type Reached = 'there' | 'awaited' | 'nowhere';

export interface LandMaking {
  readonly canStand: () => boolean;
  readonly canShow: () => boolean;
  readonly begin: () => void;
}

export interface FarLands {
  readonly isReady: (land: FarLand) => boolean;
  readonly door: (pair: PortalPair, lands: readonly FarLand[]) => PortalPair | null;
  readonly goTo: (lands: readonly FarLand[], go: () => boolean) => Reached;
  readonly step: () => void;
}

const LANDS_BEFORE: Partial<Record<CheatPlace, readonly FarLand[]>> = {
  cave: ['caves'],
  gallery: ['caves'],
  'story-dome': ['caves'],
  'little-giant': ['caves'],
  rift: FAR_LANDS,
  roots: ['voluna'],
  jungle: ['voluna'],
  'giant-forest': ['voluna'],
  prairie: ['voluna'],
  salt: ['voluna'],
  'sky-fall': ['voluna'],
};

export const landsBefore = (place: CheatPlace): readonly FarLand[] => LANDS_BEFORE[place] ?? (isLandmark(place) || isDeepPlace(place) || isRoomPlace(place) ? ['voluna'] : []);

export function createFarLands(making: Readonly<Record<FarLand, LandMaking>>, arrived: () => void): FarLands {
  let wish: { readonly lands: readonly FarLand[]; readonly go: () => boolean } | undefined;
  const isReady = (land: FarLand): boolean => making[land].canStand() && making[land].canShow();
  return {
    isReady,
    door: (pair, lands) => (lands.every(isReady) ? pair : null),
    goTo: (lands, go) => {
      wish = undefined;
      if (lands.every(isReady)) return go() ? 'there' : 'nowhere';
      wish = { lands, go };
      lands.forEach((land) => making[land].begin());
      return 'awaited';
    },
    step: () => {
      if (!wish?.lands.every(isReady)) return;
      const { go } = wish;
      wish = undefined;
      if (go()) arrived();
    },
  };
}
