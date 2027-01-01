/** @central The shape of everything that lies in a heap: clods, crumbs, grains, pebbles. Broken lumps of every size, half round and half cut by flat faces, are thrown into one small block that repeats without a seam, and every point of it holds how high the lump stands there and how it leans. The block is made once when the page starts and never again, whatever the lens does, so a layer of lumps costs one look and no layer waits for another. The same block serves every size, which is what makes a heap a fractal. The block lies turned by `turns`, a turn of whole numbers over `by`, so its rows never run along the ground and it still begins anew after `by` blocks. `rare` leaves out all but the tallest lumps, so grains become single pebbles; `meanOver` is how high the rest stand on average, and it was measured on the baked block. `LUMPED_WGSL` needs the block as `lumps`. */
import { f, vec3 } from '../../math/wgsl-values.ts';

export const LUMP_BLOCK = {
  size: 64,
  levels: 6,
  perBlock: 5,
  sizes: [0.5, 1],
  strays: 0.9,
  facets: 0.55,
  flattens: 1.5,
  bends: { cells: 10, by: 0.55 },
  between: { finer: 2, stands: 0.5 },
  seed: 1201,
  turns: { rows: [[2, 1, 2], [-2, 2, 1], [1, 2, -2]], by: 3 },
  means: [0.5243, 0.4255, 0.3289, 0.2386, 0.1609, 0.1007, 0.0557, 0.0245, 0.0072, 0.0008, 0],
} as const;

export const meanOver = (rare: number): number => {
  const { means } = LUMP_BLOCK;
  const place = Math.min(Math.max(rare, 0), 1) * (means.length - 1);
  const below = Math.min(Math.floor(place), means.length - 2);
  return means[below]! + (means[below + 1]! - means[below]!) * (place - below);
};

const turnedRow = (row: readonly number[]): string => vec3(row.map((value) => value / LUMP_BLOCK.turns.by));

export const lumpedWgsl = (sampler: string): string => `
const HEAP_TURNS = transpose(mat3x3f(${LUMP_BLOCK.turns.rows.map(turnedRow).join(', ')}));

fn lumped(spot: Spot, metres: f32, stands: f32, shades: f32, rare: f32, mean: f32, moved: vec3f) -> vec3f {
  let pixel = pixelOf(spot.across, spot.down);
  let shown = stillSeen(metres, pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let often = 1.0 / (metres * ${f(LUMP_BLOCK.perBlock)});
  let found = textureSampleLevel(lumps, ${sampler}, HEAP_TURNS * spot.at * often + moved, log2(max(pixel * often * ${f(LUMP_BLOCK.size)}, 1e-3)));
  let over = found.w - rare;
  let climbs = (found.xyz * HEAP_TURNS) * select(0.0, stands * often, over > 0.0);
  return vec3f((max(over, 0.0) - mean) * shades, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}
`;
