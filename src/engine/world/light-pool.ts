/** @central Pools of warm light on the ground under lamps and fires. Each is a flat disc of rings that the GPU lays over the terrain and adds as light, brightest in the middle and gone at the rim, so lights reach the ground around them without a light list. */
import { gardenPart, ownPaint, type GardenPart } from './garden-part.ts';
import { FIRE_COLOURS } from './fire.ts';
import { LAMP_YELLOW } from './lamp-light.ts';
import type { Loft, Ring } from './loft.ts';

export const LIGHT_POOL = {
  lampMetres: 4.5,
  fireMetres: 7.5,
  rings: 9,
  sides: 24,
  liftMetres: 0.05,
  lampStrength: 0.34,
  fireStrength: 0.7,
  flicker: 0.16,
} as const;

function disc(radius: number): Loft {
  const rings = Array.from({ length: LIGHT_POOL.rings }, (_, index): Ring => {
    const reach = (index / (LIGHT_POOL.rings - 1)) * radius;
    return { at: [0, 0, 0], wide: [reach, 0, 0], tall: [0, 0, reach] };
  });
  return { rings, sides: LIGHT_POOL.sides };
}

const pool = (radius: number, colour: readonly [number, number, number], strength: number): readonly GardenPart[] => [
  gardenPart(disc(radius), ownPaint([colour[0] * strength, colour[1] * strength, colour[2] * strength], 1), { matter: 'pool' }),
];

export const LAMP_LIGHT_PARTS = pool(LIGHT_POOL.lampMetres, LAMP_YELLOW, LIGHT_POOL.lampStrength);
export const FIRE_LIGHT_PARTS = pool(LIGHT_POOL.fireMetres, FIRE_COLOURS.body, LIGHT_POOL.fireStrength);
