/** @central A planet without caves, for whoever tries another land. */
import type { Caverns } from '../src/engine/physics/index.ts';

export const NO_CAVES: Caverns = {
  open: () => undefined, isOpen: () => false, rests: () => [], attend: () => undefined, leave: () => undefined, holds: () => false, isBeneath: () => false, dripped: () => [], falling: () => undefined,
  withCaves: (land) => land, halls: { holds: () => false, under: () => ({ radius: 0 }), waterRadius: 0 }, sight: (open) => open, placeAt: () => undefined,
};
