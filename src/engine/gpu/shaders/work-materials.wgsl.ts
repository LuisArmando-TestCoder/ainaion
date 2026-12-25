/** @central The materials things are built of, painted by their own grain: boards laid side by side in old wood (old-wood.wgsl.ts), metal worn dull with a breath of rust or verdigris, stone made of many small crystals with blotches, fine cracks and a skin one can feel. Every detail fades before it grows smaller than a pixel, so nothing flickers. `alongOf` reads from a corner's last number the way its piece runs, which the shapes wrote there (mesh/work-shapes.ts). */
import { TEMPLE_MOSS } from '../../mesh/temple-moss.ts';
import { WORK_ALONG } from '../../mesh/work-shapes.ts';
import { OLD_WOOD, OLD_WOOD_WGSL } from './old-wood.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WORK_GRAIN = {
  rust: 0.2,
  speckles: 150,
  blotches: 0.2,
  stoneFeels: 0.007,
} as const;

const G = WORK_GRAIN;

export const WORK_MATERIALS_WGSL = `
${OLD_WOOD_WGSL}
fn matterOf(code: f32) -> u32 {
  return u32(code) % ${WORK_ALONG.matters}u;
}

fn alongOf(code: f32) -> vec3f {
  let packed = u32(code) / ${WORK_ALONG.matters}u;
  let flat_ = vec2f(f32(packed % ${WORK_ALONG.steps + 1}u), f32(packed / ${WORK_ALONG.steps + 1}u)) / ${f(WORK_ALONG.steps / 2)} - 1.0;
  let high = 1.0 - abs(flat_.x) - abs(flat_.y);
  return normalize(vec3f(flat_.x, high, flat_.y));
}

fn rustAt(p: vec3f, pixel: f32) -> f32 {
  let spots = gradientNoise3(p * 5.0, 405u) + 0.6 * gradientNoise3(p * 23.0, 406u) * keptAt(0.06, pixel) + 0.35 * gradientNoise3(p * 90.0, 407u) * keptAt(0.016, pixel);
  return smoothstep(0.1, 0.85, spots) * ${f(G.rust)};
}

fn stoneHeight(p: vec3f, pixel: f32) -> f32 {
  return gradientNoise3(p * 13.0, 408u) + 0.4 * gradientNoise3(p * 44.0, 409u) * keptAt(0.04, pixel);
}

fn stoneNormal(p: vec3f, n: vec3f, pixel: f32) -> vec3f {
  let felt = keptAt(0.07, pixel);
  if (felt <= 0.0) {
    return n;
  }
  let e = 0.006;
  let here = stoneHeight(p, pixel);
  let slope = (vec3f(stoneHeight(p + vec3f(e, 0.0, 0.0), pixel), stoneHeight(p + vec3f(0.0, e, 0.0), pixel), stoneHeight(p + vec3f(0.0, 0.0, e), pixel)) - here) / e;
  return normalize(n - (slope - n * dot(slope, n)) * ${f(G.stoneFeels)} * felt);
}

fn stoneAt(p: vec3f, n: vec3f, paint: vec3f, pixel: f32) -> vec3f {
  let broad = gradientNoise3(p * 1.7, 410u);
  let blotch = gradientNoise3(p * 6.5, 411u) * keptAt(0.15, pixel);
  let streak = smoothstep(0.05, 0.55, gradientNoise3(p * vec3f(4.6, 0.45, 4.6), 412u)) * (1.0 - abs(n.y));
  var colour = paint * (1.0 + ${f(G.blotches)} * (broad + 0.7 * blotch) - 0.2 * streak);
  let fine = keptAt(${f(1.6 / G.speckles)}, pixel);
  if (fine > 0.0) {
    let crystal = gradientNoise3(p * ${f(G.speckles)}, 413u) + 0.5 * gradientNoise3(p * ${f(G.speckles * 0.43)} + 7.0, 418u);
    colour *= mix(1.0, 1.0 + 0.22 * crystal - 0.4 * smoothstep(0.34, 0.5, crystal) + 0.22 * smoothstep(0.4, 0.55, -crystal), fine);
  }
  let vein = abs(gradientNoise3(p * 1.9 + 0.12 * blotch, 414u));
  colour *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.012, vein)) * smoothstep(0.05, 0.3, broad) * keptAt(0.03, pixel);
  let lichen = smoothstep(0.3, 0.55, gradientNoise3(p * 2.4, 415u) + 0.45 * blotch) * max(0.35 + 0.65 * n.y, 0.0);
  return mix(colour, vec3f(0.23, 0.25, 0.15), 0.3 * lichen);
}

fn agedBoards(p: vec3f, n: vec3f, along: vec3f, paint: vec3f, wide: f32, weather: f32, worn: f32, pixel: Pixel) -> Aged {
  let side = normalize(cross(along, n) + vec3f(1e-5, 0.0, 0.0));
  let run = dot(p, along);
  let board = dot(p, side) / wide;
  let which = floor(board);
  let startsAt = f32(hash3(vec3i(i32(which), 2, 5), 449u) & 1023u) / 1023.0;
  let length_ = run / 3.7 + startsAt;
  let chance = hash3(vec3i(i32(which), i32(floor(length_)), 5), 81u);
  let own = f32(chance & 255u) / 255.0;
  let sun = f32((chance >> 8u) & 255u) / 255.0;
  let apart = pixelAcross(pixel, along);
  let over = fract(board);
  let edge = min(over, 1.0 - over) * wide;
  let end = min(fract(length_), 1.0 - fract(length_)) * 3.7;
  let ragged = 0.003 * woodNoise(vec3f(run * 5.0, which * 3.7, 1.0), 450u) * keptAt(0.03, apart);
  let gap = 1.0 - smoothstep(0.003, 0.011, min(edge, end) + ragged);
  let round_ = (1.0 - smoothstep(0.0, 0.02, edge)) * keptAt(0.04, apart);
  let nailed = vec2f(end - 0.05, abs(edge - 0.05));
  let nail = (1.0 - smoothstep(0.006, 0.01, length(nailed))) * keptAt(0.03, apart);
  let weeps = (1.0 - smoothstep(0.0, 0.075, length(nailed * vec2f(0.35, 1.6)))) * keptAt(0.06, apart) * sun;
  let shifted = p + along * own * 13.0 + side * sun * 0.7;
  let grain = grainOf(shifted, along, side, apart);
  let patch_ = agePatches(p) + 0.5 * (sun - 0.5);
  var colour = woodUnder(grain, patch_, paint, weather, worn) * (0.8 + 0.4 * own);
  colour = mix(colour, ${vec3(OLD_WOOD.rust)}, clamp(0.85 * nail + 0.4 * weeps, 0.0, 1.0));
  colour *= mix(1.0 - 0.012 / wide, 1.0 - 0.78 * gap, keptAt(0.05, apart)) * (1.0 - 0.12 * round_);
  let cups = (0.09 * (over - 0.5) * weather + 0.045 * (own - 0.5) + 0.35 * round_ * sign(over - 0.5)) * keptAt(0.2, apart);
  return Aged(colour, normalize(feltGrain(n, side, grain, weather, worn) + side * cups));
}

fn mossiness(p: vec3f) -> f32 {
  return gradientNoise3(p * ${f(TEMPLE_MOSS.patches)}, ${TEMPLE_MOSS.salt}u) + 0.4 * gradientNoise3(p * ${f(TEMPLE_MOSS.patches * 3.1)}, ${TEMPLE_MOSS.salt + 1}u);
}

fn mossPaint(p: vec3f, paint: vec3f, pixel: f32) -> vec3f {
  let clumps = gradientNoise3(p * 21.0, 422u) * keptAt(0.05, pixel);
  let tips = gradientNoise3(p * 95.0, 423u) * keptAt(0.012, pixel);
  let hue = gradientNoise3(p * 3.4, 424u);
  return paint * vec3f(1.0 + 0.5 * hue, 1.0 + 0.22 * hue, 1.0) * (1.0 + 0.55 * clumps + 0.75 * tips);
}

fn mossOver(albedo: vec3f, p: vec3f, n: vec3f, hollow: f32, trodden: f32, pixel: f32) -> vec3f {
  let ragged = 0.22 * gradientNoise3(p * 9.0, 425u) * keptAt(0.11, pixel) + 0.12 * gradientNoise3(p * 34.0, 426u) * keptAt(0.03, pixel);
  let grown = smoothstep(0.22, 0.46, mossiness(p) + 1.5 * ragged + 0.3 * hollow + 0.1 * n.y - 0.1 - trodden) * step(-0.2, n.y);
  return mix(albedo, mossPaint(p, vec3f(0.052, 0.078, 0.018), pixel), 0.88 * grown);
}

fn paperLamp(p: vec3f, facing: f32, pixel: f32) -> f32 {
  let fibres = gradientNoise3(p * vec3f(34.0, 120.0, 34.0), 416u) * keptAt(0.02, pixel) + 0.6 * gradientNoise3(p * 15.0, 417u);
  return (0.5 + 0.62 * pow(clamp(facing, 0.0, 1.0), 1.6)) * (1.0 + 0.16 * fibres);
}
`;
