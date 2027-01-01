/** @central The shape of everything that lies in a heap: clods, crumbs, grains, pebbles. Broken lumps of every size, half round and half cut by flat faces, are thrown into one small block that repeats without a seam, and every point of it holds how high the lump stands there and how it leans. The block is made once when the page starts and never again, whatever the lens does, so a layer of lumps costs one look and no layer waits for another. The same block serves every size, which is what makes a heap a fractal. The block lies turned by `turns`, a turn of whole numbers over `by`, so its rows never run along the ground and it still begins anew after `by` blocks. `worn` below 1 rounds a lump like a grain and above 1 breaks it to a crest like a clod. `rare` leaves out all but the tallest lumps, so grains become single pebbles; `meanOver` is how high the rest stand on average, reckoned from `means`, which were measured on the baked block. `LUMPED_WGSL` needs the block as `lumps`. */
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
  gentlest: 0.04,
  seed: 1201,
  turns: { rows: [[2, 1, 2], [-2, 2, 1], [1, 2, -2]], by: 3 },
  means: [0.5243, 0.4255, 0.3289, 0.2386, 0.1609, 0.1007, 0.0557, 0.0245, 0.0072, 0.0008, 0],
} as const;

const meanAbove = (rare: number): number => {
  const { means } = LUMP_BLOCK;
  const place = Math.min(Math.max(rare, 0), 1) * (means.length - 1);
  const below = Math.min(Math.floor(place), means.length - 2);
  return means[below]! + (means[below + 1]! - means[below]!) * (place - below);
};

const WORN_STEPS = 40;

export const meanOver = (rare: number, worn = 1): number => {
  const step = (1 - rare) / WORN_STEPS;
  const climbsAt = (index: number): number => (index < 0 ? 0 : (((index + 1) * step) ** worn - (index * step) ** worn) / step);
  return step <= 0 ? 0 : Array.from({ length: WORN_STEPS }, (_, index) => (climbsAt(index) - climbsAt(index - 1)) * meanAbove(rare + index * step)).reduce((sum, each) => sum + each, 0);
};

export const meanUnder = (wide: number): number => 1 - (meanAbove(0) - meanAbove(wide)) / wide;

const turnedRow = (row: readonly number[]): string => vec3(row.map((value) => value / LUMP_BLOCK.turns.by));

export const lumpedWgsl = (sampler: string): string => `
const HEAP_TURNS = transpose(mat3x3f(${LUMP_BLOCK.turns.rows.map(turnedRow).join(', ')}));

fn lumpsAt(at: vec3f, pixel: f32, metres: f32, moved: vec3f) -> vec4f {
  let often = 1.0 / (metres * ${f(LUMP_BLOCK.perBlock)});
  let found = textureSampleLevel(lumps, ${sampler}, HEAP_TURNS * at * often + moved, log2(max(pixel * often * ${f(LUMP_BLOCK.size)}, 1e-3)));
  return vec4f((found.xyz * HEAP_TURNS) * often, found.w);
}

fn lumpHigh(at: vec3f, pixel: f32, metres: f32, rare: f32, worn: f32, mean: f32, moved: vec3f) -> f32 {
  let shown = stillSeen(metres, pixel);
  if (shown <= 0.0) {
    return 0.0;
  }
  return (pow(max(lumpsAt(at, pixel, metres, moved).w - rare, 1e-4), worn) - mean) * shown;
}

fn cracked(spot: Spot, metres: f32, stands: f32, shades: f32, wide: f32, mean: f32, moved: vec3f) -> vec3f {
  let pixel = pixelOf(spot.across, spot.down);
  let shown = stillSeen(metres, pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let found = lumpsAt(spot.at, pixel, metres, moved);
  let deep = max(1.0 - found.w / wide, 0.0);
  let climbs = found.xyz * select(0.0, stands / wide, deep > 0.0);
  return vec3f((mean - deep) * shades, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}

fn lumped(spot: Spot, metres: f32, stands: f32, shades: f32, rare: f32, worn: f32, mean: f32, moved: vec3f) -> vec3f {
  let pixel = pixelOf(spot.across, spot.down);
  let shown = stillSeen(metres, pixel);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let found = lumpsAt(spot.at, pixel, metres, moved);
  let over = max(found.w - rare, 1e-4);
  let high = pow(over, worn);
  let climbs = found.xyz * select(0.0, stands * worn * high / max(over, ${f(LUMP_BLOCK.gentlest)}), found.w > rare);
  return vec3f((high - mean) * shades, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}
`;
