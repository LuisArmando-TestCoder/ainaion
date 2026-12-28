/** @central The land at both lips of the great rift where the great bridge comes down on it, as it is drawn. The bridge is planned long before the skin of the roots is worked out, so its builders carry this survey: RIFT_LIPS says where it was taken, rift-lip-heights.ts holds the heights, and a test measures the skin again. When the land has changed, `node scripts/survey-rift-lips.mjs` takes the survey anew. */
import { riftLipHeights } from './rift-lip-heights.ts';

export const RIFT_LIPS = { every: 2, inward: [540, 660], west: [-240, -176], east: [112, 184], lowest: 60 } as const;

export type Lip = 'west' | 'east';

export interface LipSpot {
  readonly lip: Lip;
  readonly across: number;
  readonly inward: number;
}

const stops = ([from, to]: readonly [number, number]): readonly number[] => Array.from({ length: (to - from) / RIFT_LIPS.every + 1 }, (_, index) => from + index * RIFT_LIPS.every);

export const lipSpots = (lip: Lip): readonly (readonly LipSpot[])[] => stops(RIFT_LIPS[lip]).map((across) => stops(RIFT_LIPS.inward).map((inward) => ({ lip, across, inward })));

const surveyed = (lip: Lip): readonly (readonly number[])[] => riftLipHeights[lip].map((row) => row.split(' ').map((tenths) => Number(tenths) / 10));
const HEIGHTS: Readonly<Record<Lip, readonly (readonly number[])[]>> = { west: surveyed('west'), east: surveyed('east') };

export function lipHeightAt(across: number, inward: number): number {
  const lip: Lip = across < 0 ? 'west' : 'east';
  const heights = HEIGHTS[lip];
  const cellOf = (metres: number, from: number, count: number): readonly [index: number, share: number] => {
    const cells = Math.min(count - 1, Math.max(0, (metres - from) / RIFT_LIPS.every));
    const index = Math.min(count - 2, Math.floor(cells));
    return [index, cells - index];
  };
  const [i, s] = cellOf(across, RIFT_LIPS[lip][0], heights.length);
  const [k, t] = cellOf(inward, RIFT_LIPS.inward[0], heights[0]!.length);
  const [near, far] = [heights[i]!, heights[i + 1]!].map((row) => row[k]! + (row[k + 1]! - row[k]!) * t) as [number, number];
  return near + (far - near) * s;
}
