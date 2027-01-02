/** @central The wood of a land and the stone built on it as one thing to be touched: a place is solid where either is, and as free as the nearer of them leaves it. */
import { TOUCHED_BODY } from '../mappings/collision/index.ts';
import type { StoneFlesh } from './felt-walls.ts';
import type { Flesh } from './forest/tree-flesh.ts';

export const besideStone = (wood: Flesh, stones: StoneFlesh | undefined): Flesh => (stones ? {
  ...wood,
  holds: (point) => wood.holds(point) || stones.outside(point, TOUCHED_BODY.asksOnlySide) < 0,
  freeAt: (point, within) => Math.min(wood.freeAt(point, within), stones.outside(point, within)),
} : wood);
