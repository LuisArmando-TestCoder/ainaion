/** @central Covers a sloping triangle evenly with spots, so that what is sown on them closes over the ground without a gap. The ground is laid out in squares that take one spot each, moved a little inside its square, and steep ground gets more squares, as its own surface is larger than its place on the map. Each spot has a rank between 0 and 1, spread so that taking only the lowest ranks thins the cover evenly instead of tearing holes in it. The same ground always gets the same spots, across every seam of the mesh. */
import { cross, sub, type Vec3 } from '../../math/vec3.ts';
import { hash3 } from '../../world/noise.ts';

export interface EvenCover {
  readonly perSquare: number;
  readonly seed: number;
}

export interface CoverSpot {
  readonly shares: Vec3;
  readonly rank: number;
}

const COVER = { edge: 0.12, steepest: 3, ranks: [0.7548776662, 0.569840291], strays: 0.12 } as const;
const byteOf = (hash: number, which: number): number => ((hash >>> (8 * which)) & 255) / 256;

export function* evenCover([a, b, c]: readonly [Vec3, Vec3, Vec3], { perSquare, seed }: EvenCover): Generator<CoverSpot> {
  const [ux, uz, vx, vz] = [b[0] - a[0], b[2] - a[2], c[0] - a[0], c[2] - a[2]];
  const flat = ux * vz - uz * vx;
  if (flat === 0) return;
  const steeper = Math.min(COVER.steepest, Math.hypot(...cross(sub(b, a), sub(c, a))) / Math.abs(flat));
  const side = 1 / Math.sqrt(perSquare);
  const [left, right] = [Math.floor(Math.min(a[0], b[0], c[0]) / side), Math.floor(Math.max(a[0], b[0], c[0]) / side)];
  const [near, far] = [Math.floor(Math.min(a[2], b[2], c[2]) / side), Math.floor(Math.max(a[2], b[2], c[2]) / side)];
  for (let layer = 0; layer < steeper; layer++) for (let i = left; i <= right; i++) for (let k = near; k <= far; k++) {
    const hash = hash3(i, layer, k, seed);
    if (byteOf(hash, 2) >= steeper - layer) continue;
    const [x, z] = [0, 1].map((which) => COVER.edge + (1 - 2 * COVER.edge) * byteOf(hash, which)) as [number, number];
    const [px, pz] = [(i + x) * side - a[0], (k + z) * side - a[2]];
    const [v, w] = [(px * vz - pz * vx) / flat, (ux * pz - uz * px) / flat];
    if (v < 0 || w < 0 || v + w >= 1) continue;
    const rank = i * COVER.ranks[0] + k * COVER.ranks[1] + layer / 2 + COVER.strays * byteOf(hash, 3);
    yield { shares: [1 - v - w, v, w], rank: rank - Math.floor(rank) };
  }
}
