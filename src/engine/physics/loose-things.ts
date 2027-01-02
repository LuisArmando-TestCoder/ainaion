/** @central What stands loose in a built place, as hands and feet meet it beside everything else of the ground. It is asked anew each time where the things stand, for they are taken up and put down. A ground keeps its own getters, since its sea changes with whoever stands there. */
import { type Outside, TOUCHED_BODY } from '../mappings/collision/index.ts';
import type { Ground } from './walker.ts';

export function withLoose(land: Ground, outside: Outside | undefined): Ground {
  if (!outside) return land;
  const { isSolid, freeAt, wood } = land;
  const isInside = (point: Parameters<Outside>[0]): boolean => outside(point, TOUCHED_BODY.asksOnlySide) < 0;
  const felt: Partial<Ground> = {
    freeAt: (point, within) => outside(point, freeAt?.(point, within) ?? within),
    ...(isSolid && { isSolid: (point) => isSolid(point) || isInside(point) }),
    ...(wood && { wood: { ...wood, holds: (point) => wood.holds(point) || isInside(point) } }),
  };
  return Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(land), ...Object.getOwnPropertyDescriptors(felt) }) as Ground;
}
