/** @central What one can put on, as lines for the menu. Each thing is drawn with few lines along the edges one knows it by. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { centred, type Form, joined, listed, strand } from './form.ts';

type Flat = readonly [x: number, y: number];

const BROW: readonly Flat[] = [[0.06, 0.06], [0.3, 0.18], [0.56, 0.24], [0.6, 0.05], [0.52, -0.16], [0.3, -0.24], [0.13, -0.14]];
const SIDE: readonly Flat[] = [[0, 0.88], [0.34, 0.84], [0.62, 0.64], [0.7, 0.36], [0.64, 0.14], [0.76, -0.12], [0.68, -0.28], [0.46, -0.42], [0.42, -0.66]];
const STRIPES: readonly (readonly Flat[])[] = [[[0.265, 0.85], [0.265, 0.22]], [[0.475, 0.77], [0.475, 0.27]], [[0.265, -0.26], [0.265, -0.64]], [[0.475, -0.2], [0.44, -0.42]]];
const TEETH = { gum: -0.66, edges: [-0.88, -0.84, -0.9, -0.85, -0.82, -0.84, -0.89, -0.83], half: 0.42 } as const;

const onSkull = ([x, y]: Flat): Vec3 => [x, y, 0.45 - 0.7 * x * x - 0.18 * Math.max(0, y) ** 2];
const line = (flats: readonly Flat[], isClosed = false): Form => strand(flats.map(onSkull), isClosed);
const mirrored = (flats: readonly Flat[]): readonly Flat[] => flats.map(([x, y]) => [-x, y]);
const onBothSides = (flats: readonly Flat[], isClosed = false): Form => joined(line(flats, isClosed), line(mirrored(flats), isClosed));

const teeth = (): Form => {
  const wide = (2 * TEETH.half) / TEETH.edges.length;
  return joined(...listed(TEETH.edges.length, (_, nth) => {
    const [from, to] = [nth * wide - TEETH.half + 0.008, (nth + 1) * wide - TEETH.half - 0.008];
    return line([[from, TEETH.gum], [from, TEETH.edges[nth]!], [to, TEETH.edges[nth]!], [to, TEETH.gum]], true);
  }));
};

export const skullMask = (): Form => centred(joined(onBothSides(SIDE), onBothSides(BROW, true), line([[0, -0.1], [0.14, -0.44], [0, -0.38], [-0.14, -0.44]], true), ...STRIPES.map((stripe) => onBothSides(stripe)), teeth()), 1.5);
