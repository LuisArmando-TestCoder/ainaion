/** @central Bakes the block of round lumps that engine/mappings/textures/lumps.wgsl.ts reads. Every cell throws one lump of its own size, height and turn somewhere inside itself, the highest lump wins, finer ones fill the gaps between, noise bends them all so none is a ball, and the cells count round and round so the block repeats without a seam. */
import { LUMP_BLOCK } from '../../mappings/textures/index.ts';
import { REPEATING_NOISE_WGSL } from './grit-noise.wgsl.ts';
import { f } from './wgsl-values.ts';

const { size, perBlock, sizes: [smallest, largest], strays, facets, flattens, bends, between, seed } = LUMP_BLOCK;

export const LUMP_BAKE_WGSL = `
${REPEATING_NOISE_WGSL}
@group(0) @binding(0) var baked: texture_storage_3d<rgba16float, write>;

fn lumpFrom(cell: vec3i, place: vec3f, cells: i32) -> f32 {
  let home = ((cell % cells) + cells) % cells;
  let h = hash3(home, ${seed}u);
  let one = leanOf(home, cells, ${seed + 1}u);
  let aside = normalize(cross(one, leanOf(home, cells, ${seed + 2}u) + 1e-3));
  let own = vec3f(vec3u(h, h >> 8u, h >> 16u) & vec3u(255u)) / 255.0;
  let wide = mix(${f(smallest)}, ${f(largest)}, f32(h >> 24u) / 255.0);
  let off = (place - vec3f(cell) - 0.5 - (own - 0.5) * ${f(strays)}) / wide;
  let faces = abs(vec3f(dot(off, one), dot(off, aside), dot(off, cross(one, aside))));
  let reach = mix(length(off), 1.25 * max(faces.x, max(faces.y, faces.z)), ${f(facets)});
  let out = pow(reach, ${f(2 * flattens)});
  return wide / ${f(largest)} * max(1.0 - out, 0.0);
}

fn heapAt(bent: vec3f, cells: i32) -> f32 {
  let place = bent * f32(cells);
  let home = vec3i(floor(place));
  var high = 0.0;
  for (var which = 0; which < 27; which++) {
    high = max(high, lumpFrom(home + vec3i(which % 3, (which / 3) % 3, which / 9) - 1, place, cells));
  }
  return high;
}

fn highAt(p: vec3f) -> f32 {
  let bend = vec3f(repeating(p, ${bends.cells}, ${seed + 3}u), repeating(p, ${bends.cells}, ${seed + 4}u), repeating(p, ${bends.cells}, ${seed + 5}u));
  let bent = p + bend * ${f(bends.by / perBlock)};
  return max(heapAt(bent, ${perBlock}), ${f(between.stands)} * heapAt(bent, ${perBlock * between.finer}));
}

@compute @workgroup_size(4, 4, 4)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / ${f(size)};
  let e = vec2f(${f(0.5 / size)}, 0.0);
  let leans = vec3f(highAt(p + e.xyy) - highAt(p - e.xyy), highAt(p + e.yxy) - highAt(p - e.yxy), highAt(p + e.yyx) - highAt(p - e.yyx)) / (2.0 * e.x);
  textureStore(baked, id, vec4f(leans, highAt(p)));
}
`;
