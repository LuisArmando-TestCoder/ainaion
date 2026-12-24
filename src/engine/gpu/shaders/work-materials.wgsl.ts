/** @central The materials things are built of, painted by their own grain: wood whose fibres and hair cracks run along the piece they are in, metal worn dull with a breath of rust or verdigris, stone made of many small crystals with blotches, fine cracks and a skin one can feel. Every detail fades before it grows smaller than a pixel, so nothing flickers. `alongOf` reads from a corner's last number the way its piece runs, which the shapes wrote there (mesh/work-shapes.ts). */
import { TEMPLE_MOSS } from '../../mesh/temple-moss.ts';
import { WORK_ALONG } from '../../mesh/work-shapes.ts';
import { f } from './wgsl-values.ts';

export const WORK_GRAIN = {
  stretch: 0.045,
  figure: 0.2,
  fibre: 0.24,
  crack: 0.5,
  crackWide: 0.045,
  paintLetsThrough: 0.62,
  rust: 0.2,
  speckles: 150,
  blotches: 0.2,
  stoneFeels: 0.007,
} as const;

const G = WORK_GRAIN;

export const WORK_MATERIALS_WGSL = `
fn matterOf(code: f32) -> u32 {
  return u32(code) % ${WORK_ALONG.matters}u;
}

fn alongOf(code: f32) -> vec3f {
  let packed = u32(code) / ${WORK_ALONG.matters}u;
  let flat_ = vec2f(f32(packed % ${WORK_ALONG.steps + 1}u), f32(packed / ${WORK_ALONG.steps + 1}u)) / ${f(WORK_ALONG.steps / 2)} - 1.0;
  let high = 1.0 - abs(flat_.x) - abs(flat_.y);
  return normalize(vec3f(flat_.x, high, flat_.y));
}

fn keptAt(size: f32, pixel: f32) -> f32 {
  return 1.0 - smoothstep(0.2 * size, 0.55 * size, pixel);
}

struct Pixel {
  right: vec3f,
  down: vec3f,
}

fn pixelAcross(pixel: Pixel, along: vec3f) -> f32 {
  return max(length(pixel.right - along * dot(pixel.right, along)), length(pixel.down - along * dot(pixel.down, along)));
}

fn woodAt(p: vec3f, along: vec3f, pixel: Pixel) -> f32 {
  let wide = pixelAcross(pixel, along);
  if (wide > 0.12) {
    return 1.0;
  }
  let run = dot(p, along);
  let across = p - along * run;
  let figure = gradientNoise3((across + along * run * ${f(G.stretch)}) * 6.5, 401u);
  let rings = sin((figure * 2.6 + dot(across, vec3f(5.1, 6.3, 5.7))) * 6.2831853);
  var tone = 1.0 + ${f(G.figure)} * (0.55 * rings + figure) * keptAt(0.16, wide);
  if (wide < 0.012) {
    tone += ${f(G.fibre)} * gradientNoise3((across + along * run * 0.022) * 90.0, 402u) * keptAt(0.02, wide);
    let split = abs(gradientNoise3((across + along * run * 0.05) * 12.0, 403u));
    let where_ = smoothstep(0.12, 0.34, gradientNoise3((across + along * run * 0.4) * 2.3, 404u));
    tone *= 1.0 - ${f(G.crack)} * (1.0 - smoothstep(0.0, ${f(G.crackWide)}, split)) * where_ * keptAt(0.02, wide);
  }
  return tone;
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

fn boardsAt(p: vec3f, n: vec3f, along: vec3f, wide: f32, pixel: Pixel) -> vec2f {
  let side = normalize(cross(along, n) + vec3f(1e-5, 0.0, 0.0));
  let run = dot(p, along);
  let board = dot(p, side) / wide;
  let which = floor(board);
  let length_ = run / 3.7 + 0.31 * which;
  let own = f32(hash3(vec3i(i32(which), i32(floor(length_)), 5), 81u) & 255u) / 255.0;
  let apart = pixelAcross(pixel, along);
  let edge = min(fract(board), 1.0 - fract(board)) * wide;
  let end = min(fract(length_), 1.0 - fract(length_)) * 3.7;
  let gap = 1.0 - smoothstep(0.003, 0.009, min(edge, end));
  let nail = 1.0 - smoothstep(0.006, 0.01, length(vec2f(end - 0.05, abs(edge - 0.05))));
  let grain = woodAt(p + along * own * 13.0 + side * own * 0.7, along, pixel);
  return vec2f((0.72 + 0.5 * own) * grain * mix(1.0 - 0.012 / wide, 1.0 - 0.72 * gap, keptAt(0.05, apart)) * (1.0 - 0.5 * nail * keptAt(0.03, apart)), own);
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
