/** @central When the lands that are worked out while one already plays can be entered: the caves, and Voluna beyond the rift. A land is ready only when it can be both stood on and drawn, with the trees round its door standing, and this is the only place that says so. Every door into a land is asked for through `door`, so no door shows a land that nobody can step into yet, and every place in the menu names its lands in `landsBefore` and is gone to through `goTo`: at once when they are ready, or else the being stays where it is and leaves by itself the moment they are. A place may also name its own `ground`, such as the trees around it, which is begun when its lands are ready and awaited in the same way, so nobody arrives before what stands there. Only the latest wish is kept. */
import { isDeepPlace, isRoomPlace, type PortalPair } from '../engine/world/index.ts';
import type { CheatPlace } from './cheats.ts';
import { isLandmark } from './voluna-outlooks.ts';

export const FAR_LANDS = ['caves', 'voluna'] as const;
export type FarLand = (typeof FAR_LANDS)[number];

export type Reached = 'there' | 'awaited' | 'nowhere';

export interface LandMaking {
  readonly canStand: () => boolean;
  readonly canShow: () => boolean;
  readonly hasTrees: () => boolean;
  readonly begin: () => void;
}

export interface PlaceGround {
  readonly isReady: () => boolean;
  readonly begin: () => void;
}

interface Wish {
  readonly lands: readonly FarLand[];
  readonly go: () => boolean;
  readonly groundOf: () => PlaceGround | undefined;
  ground?: PlaceGround | undefined;
}

export interface FarLands {
  readonly isReady: (land: FarLand) => boolean;
  readonly door: (pair: PortalPair, lands: readonly FarLand[]) => PortalPair | null;
  readonly goTo: (lands: readonly FarLand[], go: () => boolean, groundOf?: () => PlaceGround | undefined) => Reached;
  readonly isAwaiting: () => boolean;
  readonly step: () => void;
}

const OPEN_GROUND: PlaceGround = { isReady: () => true, begin: () => undefined };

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
  let wish: Wish | undefined;
  const isReady = (land: FarLand): boolean => making[land].canStand() && making[land].canShow() && making[land].hasTrees();
  const isReached = (asked: Wish): boolean => {
    if (!asked.lands.every(isReady)) return false;
    if (!asked.ground) {
      asked.ground = asked.groundOf() ?? OPEN_GROUND;
      if (!asked.ground.isReady()) asked.ground.begin();
    }
    return asked.ground.isReady();
  };
  return {
    isReady,
    door: (pair, lands) => (lands.every(isReady) ? pair : null),
    goTo: (lands, go, groundOf = () => undefined) => {
      wish = undefined;
      const asked: Wish = { lands, go, groundOf };
      if (isReached(asked)) return go() ? 'there' : 'nowhere';
      wish = asked;
      lands.filter((land) => !isReady(land)).forEach((land) => making[land].begin());
      return 'awaited';
    },
    isAwaiting: () => wish !== undefined,
    step: () => {
      if (!wish || !isReached(wish)) return;
      const { go } = wish;
      wish = undefined;
      if (go()) arrived();
    },
  };
}
