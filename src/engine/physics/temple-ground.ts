/** @central The floors of the temple underfoot. Where its meadow grows (world/temple-meadow.ts) one steps on grass; its steps, its gravel and its stones stay what they are. */
import { PURE } from '../world/ground-kind.ts';
import { bedUnder } from '../world/temple-meadow.ts';
import type { Temple } from '../world/temple.ts';
import type { Ground } from './walker.ts';

export function withMeadowFloors(temple: Temple | undefined, land: Ground): Ground {
  if (!temple) return land;
  return { ...land, mixAt: (direction) => (bedUnder(temple, direction) ? PURE.grass : (land.mixAt?.(direction) ?? PURE.rock)) };
}
