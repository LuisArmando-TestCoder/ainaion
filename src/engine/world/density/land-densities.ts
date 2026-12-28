/** @central The densities of the lands that are not shaped in full 3D: a planet by the height of its ground, a cave by its columns. With them such a land can be the base of a field, or a volume in the field of another. */
import type { Planet } from '../planet.ts';
import { surfaceRadius } from '../planet.ts';
import type { CaveColumn, CaveShape } from '../cave/cave-shape.ts';
import type { Shaper } from './density-field.ts';

export const FAR_IN_ROCK = 9;

export const landShaper = (planet: Planet): Shaper => ({
  name: 'land',
  technique: 'height',
  density: (x, y, z) => {
    const radius = Math.hypot(x, y, z);
    return radius === 0 ? planet.recipe.shape.radius : surfaceRadius(planet, [x / radius, y / radius, z / radius]) - radius;
  },
});

export function caveShaper(shape: Pick<CaveShape, 'column' | 'rock'>): Shaper {
  let last: { readonly x: number; readonly z: number; readonly column: CaveColumn | undefined } | undefined;
  return {
    name: 'cave',
    technique: 'columns',
    density: (x, y, z) => {
      if (last?.x !== x || last.z !== z) last = { x, z, column: shape.column(x, z) };
      return last.column ? shape.rock(last.column, y) : FAR_IN_ROCK;
    },
  };
}
