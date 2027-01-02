/** @central A bound book that stands on a shelf with its back to the room. `boundFaces` lays its round back, its head, whose front is cloth and whose rest is paper, and the sides that no neighbour hides, counted in metres `[along, up, out]` from the middle of its foot. The back is an arc of as many pieces as it is asked for, and looks round even with one, since its edges already look aside; a book that leans is pushed over at its head and keeps its foot. Whoever lays it is told for each corner how far it lies across (-1 to 1, and beyond that into the depth of a side) and up, or below nought how deep in the head. */
import { normalize, type Vec3 } from '../../math/vec3.ts';

export const BOUND = { bulge: 0.3, most: 0.013 } as const;

export interface Bound {
  readonly wide: number;
  readonly tall: number;
  readonly deep: number;
  readonly leans?: number;
  readonly bares: readonly (-1 | 1)[];
}

export interface BoundCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly within: readonly [across: number, up: number];
}

export function boundFaces({ wide, tall, deep, leans = 0, bares }: Bound, pieces: number, lay: (corners: readonly BoundCorner[]) => void): void {
  const bulge = Math.min(BOUND.most, wide * BOUND.bulge);
  const at = (across: number, up: number, out: number): Vec3 => [(across * wide) / 2 + leans * up, up, out];
  const outAt = (across: number): number => -bulge * across ** 2;
  const arc = Array.from({ length: pieces + 1 }, (_, nth) => (2 * nth) / pieces - 1);
  const backs = arc.map((across) => [0, tall].map((up): BoundCorner => ({ at: at(across, up, outAt(across)), normal: normalize([(4 * bulge * across) / wide, 0, 1]), within: [across, up] })));
  backs.slice(1).forEach(([foot, head], nth) => lay([backs[nth]![0]!, foot!, head!, backs[nth]![1]!]));
  const headOf = (across: number, out: number): BoundCorner => ({ at: at(across, tall, out), normal: [0, 1, 0], within: [across, -1 + out / deep] });
  lay([...arc.map((across) => headOf(across, outAt(across))), headOf(1, -deep), headOf(-1, -deep)]);
  for (const side of bares) {
    const flank = (up: number, out: number, into: number): BoundCorner => ({ at: at(side, up, out), normal: normalize([side, -side * leans, 0]), within: [side * (1 + into), up] });
    lay([flank(0, -bulge, 0), flank(0, -deep, 1), flank(tall, -deep, 1), flank(tall, -bulge, 0)]);
  }
}
