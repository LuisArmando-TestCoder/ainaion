/** @central The Perlin noise that the rock, soil and moss of the caves are made of, as one small block that repeats without a seam. Every point holds how high the noise stands and how it leans, so one look gives a relief and its normal at once. The coarser levels are the mean of the finer ones, so what is smaller than a pixel melts away instead of shimmering. */
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { f } from './wgsl-values.ts';

export const GRIT = { size: 64, levels: 5, octaves: [{ cells: 4, stands: 1 }, { cells: 8, stands: 0.5 }, { cells: 16, stands: 0.25 }], gain: 1.15, seed: 877 } as const;

const { size, octaves, gain, seed } = GRIT;

export const REPEATING_NOISE_WGSL = `
${GRADIENT_NOISE_WGSL}
fn leanOf(cell: vec3i, cells: i32, seed: u32) -> vec3f {
  let h = hash3(((cell % cells) + cells) % cells, seed);
  return normalize(vec3f(f32(h & 1023u), f32((h >> 10u) & 1023u), f32((h >> 20u) & 1023u)) / 511.5 - 1.0 + 1e-3);
}

fn repeating(p: vec3f, cells: i32, seed: u32) -> f32 {
  let q = p * f32(cells);
  let base = floor(q);
  let within = q - base;
  let u = within * within * within * (within * (within * 6.0 - 15.0) + 10.0);
  var sum = 0.0;
  for (var which = 0; which < 8; which++) {
    let corner = vec3f(f32(which & 1), f32((which >> 1) & 1), f32(which >> 2));
    let share = mix(1.0 - u, u, corner);
    sum += share.x * share.y * share.z * dot(leanOf(vec3i(base + corner), cells, seed), within - corner);
  }
  return sum;
}
`;

export const GRIT_BAKE_WGSL = `
${REPEATING_NOISE_WGSL}
@group(0) @binding(0) var baked: texture_storage_3d<rgba16float, write>;

fn highAt(p: vec3f) -> f32 {
  return (${octaves.map(({ cells, stands }, octave) => `${f(stands)} * repeating(p, ${cells}, ${seed + octave}u)`).join(' + ')}) * ${f(gain)};
}

@compute @workgroup_size(4, 4, 4)
fn bake(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / ${f(size)};
  let e = ${f(0.5 / size)};
  let leans = vec3f(highAt(p + vec3f(e, 0.0, 0.0)) - highAt(p - vec3f(e, 0.0, 0.0)), highAt(p + vec3f(0.0, e, 0.0)) - highAt(p - vec3f(0.0, e, 0.0)), highAt(p + vec3f(0.0, 0.0, e)) - highAt(p - vec3f(0.0, 0.0, e))) / (2.0 * e);
  textureStore(baked, id, vec4f(leans, highAt(p)));
}
`;

export const GRIT_LEVEL_WGSL = `
@group(0) @binding(0) var coarser: texture_storage_3d<rgba16float, write>;
@group(0) @binding(1) var finer: texture_3d<f32>;

@compute @workgroup_size(4, 4, 4)
fn halve(@builtin(global_invocation_id) id: vec3u) {
  if (any(id >= textureDimensions(coarser))) {
    return;
  }
  var sum = vec4f(0.0);
  for (var which = 0u; which < 8u; which++) {
    sum += textureLoad(finer, 2u * id + vec3u(which & 1u, (which >> 1u) & 1u, which >> 2u), 0);
  }
  textureStore(coarser, id, sum / 8.0);
}
`;
