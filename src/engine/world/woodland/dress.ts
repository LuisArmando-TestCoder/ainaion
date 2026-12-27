/** @central What the forest wears. Its shading, line, light and texture are the meadow's: every entry is the meadow's own object, never a copy, so whatever is improved in the meadow is improved here. Only the density belongs to the forest, and `denser` derives it from the meadow's layers. The shaders take the same dress from gpu/shaders/woodland.wgsl.ts. */
import { BROKEN_COLOUR } from '../broken-colour.ts';
import { FLOWER_DRIFTS, FLOWERS, FULL_BLOOM } from '../flora.ts';
import { BLADES, CLUMPS, type GrassLayer } from '../grass-field.ts';
import { IMPRESSION, IMPRESSION_REACH } from '../impressionism.ts';
import { diceOf } from '../sanctuary-plan.ts';
import { WIND_WAVES } from '../wind-params.ts';
import type { Flat } from './stream.ts';

export const FOREST_DENSITY = { blades: 1.6, clumps: 2.4, flowers: 4 } as const;

export function denser(layer: GrassLayer, times: number): GrassLayer {
  const closer = Math.sqrt(times);
  return { ...layer, name: `forest ${layer.name}`, spacing: layer.spacing / closer, snapCells: 2 * Math.round((layer.snapCells * closer) / 2), salt: layer.salt + 100 };
}

export const FOREST_DRESS = {
  shading: { petals: FULL_BLOOM },
  line: { waves: WIND_WAVES, drifts: FLOWER_DRIFTS },
  light: { hours: IMPRESSION, reach: IMPRESSION_REACH },
  texture: { dabs: BROKEN_COLOUR },
  layers: { blades: denser(BLADES, FOREST_DENSITY.blades), clumps: denser(CLUMPS, FOREST_DENSITY.clumps), flowers: denser(FLOWERS, FOREST_DENSITY.flowers) },
} as const;

export const perSquareMetre = ({ spacing }: Pick<GrassLayer, 'spacing'>): number => 1 / spacing ** 2;

export interface Clump {
  readonly turn: number;
  readonly tone: number;
}

export function clumpsOf(metres: number, seed: number): (at: Flat) => Clump {
  const known = new Map<string, Clump & { readonly at: Flat }>();
  const clumpIn = (column: number, row: number) => {
    const key = `${column}:${row}`;
    const found = known.get(key);
    if (found) return found;
    const dice = diceOf(seed, column * 7919 + row);
    const clump = { at: [(column + dice()) * metres, (row + dice()) * metres] as Flat, turn: dice() * 2 * Math.PI, tone: dice() };
    known.set(key, clump);
    return clump;
  };
  return ([x, z]) => {
    const [column, row] = [Math.floor(x / metres), Math.floor(z / metres)];
    const around = Array.from({ length: 9 }, (_, index) => clumpIn(column - 1 + (index % 3), row - 1 + Math.floor(index / 3)));
    const away = ({ at }: { readonly at: Flat }): number => (at[0] - x) ** 2 + (at[1] - z) ** 2;
    return around.reduce((nearest, clump) => (away(clump) < away(nearest) ? clump : nearest));
  };
}
