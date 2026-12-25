/** @central How wood grows old when it is left alone but cared for, one way for every piece of wood in the world: decks, benches, painted posts, roofs of bark, gates, fences, stairs, bridges and boats. Sun takes the brown out of what lies open and leaves a silver skin, shelter keeps it warm, feet smooth it, soft wood wears away between the hard lines of its growth, long checks open along the grain, and old paint goes to chalk and lets go where wood moves most. Nothing shines and nothing repeats: `agePatches` is noise bent by other noise, read at the place itself, so no tile exists to be recognised. `woodNoise` is that noise, worked out four corners at a time because a deck fills the whole picture and asks for it a dozen times a point. Every detail fades before it grows smaller than a pixel. */
import { f, vec3 } from './wgsl-values.ts';

export const OLD_WOOD = {
  silver: [0.145, 0.129, 0.108],
  heart: [0.125, 0.08, 0.049],
  rust: [0.05, 0.027, 0.018],
  chalk: [0.55, 0.28, 0.2],
  barkBrown: [0.066, 0.05, 0.038],
  barkSilver: [0.112, 0.102, 0.088],
  silvers: 0.78,
  patches: 0.37,
  bends: 0.85,
  growth: 0.3,
  fibre: 0.26,
  relief: 0.0022,
  checks: 0.62,
  checkWide: 0.04,
  stains: 0.17,
  wornSmooth: 0.7,
  chalks: 0.62,
  bareFrom: 0.33,
  barkCourse: 0.17,
  barkStrip: 0.1,
} as const;

const W = OLD_WOOD;

export const OLD_WOOD_WGSL = `
struct Pixel {
  right: vec3f,
  down: vec3f,
}

struct Aged {
  colour: vec3f,
  normal: vec3f,
}

struct Grain {
  late: f32,
  fibre: f32,
  check: f32,
  slope: f32,
}

fn woodNoise(p: vec3f, seed: u32) -> f32 {
  let i = floor(p);
  let f = p - i;
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let c = bitcast<vec3u>(vec3i(i)) * vec3u(0x8da6b343u, 0xd8163841u, 0xcb1ab31fu);
  let x = vec4u(c.x, c.x + 0x8da6b343u, c.x, c.x + 0x8da6b343u);
  let y = vec4u(c.y, c.y, c.y + 0xd8163841u, c.y + 0xd8163841u);
  let flat_ = x ^ y ^ vec4u(seed * 0x165667b1u);
  var low = flat_ ^ vec4u(c.z);
  var high = flat_ ^ vec4u(c.z + 0xcb1ab31fu);
  low = (low ^ (low >> vec4u(16u))) * 0x7feb352du;
  high = (high ^ (high >> vec4u(16u))) * 0x7feb352du;
  let dx = vec4f(f.x, f.x - 1.0, f.x, f.x - 1.0);
  let dy = vec4f(f.y, f.y, f.y - 1.0, f.y - 1.0);
  let near = signedBy(low, 31u) * dx + signedBy(low, 30u) * dy + signedBy(low, 29u) * f.z;
  let far = signedBy(high, 31u) * dx + signedBy(high, 30u) * dy + signedBy(high, 29u) * (f.z - 1.0);
  let level = mix(near, far, u.z);
  let row = mix(level.xz, level.yw, u.x);
  return 0.82 * mix(row.x, row.y, u.y);
}

fn signedBy(h: vec4u, bit: u32) -> vec4f {
  return 1.0 - 2.0 * vec4f((h >> vec4u(bit)) & vec4u(1u));
}

fn keptAt(size: f32, pixel: f32) -> f32 {
  return 1.0 - smoothstep(0.2 * size, 0.55 * size, pixel);
}

fn pixelAcross(pixel: Pixel, along: vec3f) -> f32 {
  return max(length(pixel.right - along * dot(pixel.right, along)), length(pixel.down - along * dot(pixel.down, along)));
}

fn agePatches(p: vec3f) -> f32 {
  let bent = p * ${f(W.patches)} + ${f(W.bends)} * vec3f(woodNoise(p * 0.23, 431u), woodNoise(p * 0.29 + 11.0, 432u), woodNoise(p * 0.26 + 23.0, 433u));
  return 1.5 * (woodNoise(bent, 434u) + 0.55 * woodNoise(bent * 3.7 + 5.0, 435u));
}

fn growthAt(q: vec3f, fine: f32) -> f32 {
  let figure = woodNoise(q * 6.5, 401u);
  let broad = sin((figure * 3.1 + dot(q, vec3f(5.1, 6.3, 5.7)) + 1.7 * woodNoise(q * 1.9, 436u)) * 6.2831853);
  let lines = sin((figure * 17.0 + dot(q, vec3f(29.0, 35.0, 31.0))) * 6.2831853);
  return 0.45 * smoothstep(-0.2, 1.0, broad) + 0.55 * smoothstep(0.0, 1.0, lines) * fine;
}

fn grainOf(p: vec3f, along: vec3f, side: vec3f, wide: f32) -> Grain {
  if (wide > 0.12) {
    return Grain(0.22, 0.0, 0.0, 0.0);
  }
  let run = dot(p, along);
  let across = p - along * run;
  let q = across + along * run * 0.045;
  let fine = keptAt(0.014, wide);
  let late = mix(0.22, growthAt(q, fine), keptAt(0.16, wide));
  if (wide > 0.012) {
    return Grain(late, 0.0, 0.0, 0.0);
  }
  let felt = keptAt(0.02, wide);
  let slope = (growthAt(q + side * 0.003, fine) - late) / 0.003 * felt;
  let fibre = woodNoise((across + along * run * 0.022) * 90.0, 402u) * felt;
  let split = abs(woodNoise((across + along * run * 0.05) * 12.0, 403u));
  let opens = smoothstep(0.02, 0.34, woodNoise((across + along * run * 0.4) * 2.3, 404u));
  let check = (1.0 - smoothstep(0.0, ${f(W.checkWide)} * (0.35 + opens), split)) * opens * felt;
  return Grain(late, fibre, check, slope);
}

fn acrossOf(n: vec3f, along: vec3f) -> vec3f {
  let side = cross(along, n);
  let size = length(side);
  if (size < 0.2) {
    let other = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), abs(along.y) < 0.7);
    return normalize(cross(along, other));
  }
  return side / size;
}

fn woodUnder(grain: Grain, patch_: f32, paint: vec3f, weather: f32, worn: f32) -> vec3f {
  let silvered = clamp(weather * (${f(W.silvers)} + 0.5 * patch_) + 0.1 * weather * (0.5 - grain.late) - 0.4 * worn, 0.0, 0.95);
  let stained = smoothstep(0.1, 0.75, -patch_) * ${f(W.stains)};
  let colour = mix(paint, ${vec3(W.silver)}, silvered) * (1.0 + 0.12 * patch_) * mix(vec3f(1.0), vec3f(0.62, 0.55, 0.5), stained);
  return colour * (1.0 + ${f(W.growth)} * (0.22 - grain.late) * 1.6) * (1.0 + ${f(W.fibre)} * grain.fibre) * (1.0 - ${f(W.checks)} * grain.check * mix(0.55, 1.0, weather) * (1.0 - 0.5 * worn));
}

fn feltGrain(n: vec3f, side: vec3f, grain: Grain, weather: f32, worn: f32) -> vec3f {
  let lean = clamp(grain.slope * ${f(W.relief)} * mix(0.35, 1.0, weather) * (1.0 - ${f(W.wornSmooth)} * worn), -0.45, 0.45);
  return normalize(n - side * lean);
}

fn agedWood(p: vec3f, n: vec3f, along: vec3f, paint: vec3f, weather: f32, worn: f32, pixel: Pixel) -> Aged {
  let side = acrossOf(n, along);
  let grain = grainOf(p, along, side, pixelAcross(pixel, along));
  return Aged(woodUnder(grain, agePatches(p), paint, weather, worn), feltGrain(n, side, grain, weather, worn));
}

fn agedPaint(p: vec3f, n: vec3f, along: vec3f, paint: vec3f, weather: f32, pixel: Pixel) -> Aged {
  let side = acrossOf(n, along);
  let wide = pixelAcross(pixel, along);
  let grain = grainOf(p, along, side, wide);
  let patch_ = agePatches(p + 31.0);
  let run = dot(p, along);
  let ragged = p - along * run * 0.86;
  let torn = woodNoise(ragged * 7.0, 437u) * keptAt(0.14, wide) + 0.5 * woodNoise(ragged * 31.0, 438u) * keptAt(0.032, wide);
  let lifts = 0.45 * patch_ + 0.95 * torn + 0.3 * grain.check + 0.12 * (0.5 - grain.late);
  let holds = ${f(W.bareFrom)} + 0.42 * (1.0 - weather);
  let soft = mix(0.3, 0.05, keptAt(0.05, wide));
  let bare = smoothstep(holds, holds + soft, lifts);
  let rim = smoothstep(holds - 0.09, holds, lifts) * (1.0 - bare) * keptAt(0.05, wide);
  let chalked = clamp(weather * ${f(W.chalks)} * (0.85 + 1.1 * patch_ + 0.35 * torn), 0.0, 0.85);
  let dusty = paint * 0.45 + ${vec3(W.chalk)} * dot(paint, vec3f(0.36, 0.3, 0.2));
  var skin = mix(paint * vec3f(0.52, 0.76, 0.95), dusty, chalked) * (1.0 + 0.14 * patch_);
  skin *= (1.0 + 0.5 * ${f(W.growth)} * (0.22 - grain.late)) * (1.0 + 0.12 * grain.fibre) * (1.0 - 0.5 * grain.check) * (1.0 - 0.25 * rim);
  skin *= 1.0 - 0.28 * smoothstep(0.15, 0.7, woodNoise(vec3f(p.x * 3.1, p.y * 0.5, p.z * 3.1) + 3.0, 439u)) * (1.0 - abs(n.y));
  let wood = woodUnder(grain, patch_ * 0.5, ${vec3(W.heart)}, weather, 0.0);
  return Aged(mix(skin, wood, bare), feltGrain(n, side, grain, mix(0.3, 1.0, bare) * weather, 0.0));
}

fn agedBark(p: vec3f, n: vec3f, paint: vec3f, pixel: f32) -> Aged {
  let patch_ = agePatches(p + 57.0);
  let silvered = clamp(0.55 + 0.6 * patch_, 0.0, 1.0);
  let own = clamp(dot(paint, vec3f(0.333)) / 0.033, 0.55, 1.35);
  var colour = mix(${vec3(W.barkBrown)}, ${vec3(W.barkSilver)}, silvered) * own * (1.0 + 0.2 * patch_);
  let slope = select(vec2f(0.0, 1.0), normalize(n.xz + vec2f(1e-5, 0.0)), length(n.xz) > 0.02);
  let fall = dot(p.xz, slope);
  let over = dot(p.xz, vec2f(-slope.y, slope.x));
  if (n.y < 0.45) {
    let layers = woodNoise(vec3f(over * 1.3, p.y * 46.0, 3.0), 440u) * keptAt(0.03, pixel) + 0.7 * woodNoise(vec3f(over * 5.0, p.y * 17.0, 7.0), 441u) * keptAt(0.08, pixel);
    return Aged(colour * (1.0 + 0.7 * layers), n);
  }
  let uneven = woodNoise(vec3f(over * 1.1, fall * 0.7, 2.0), 442u);
  let climbs = (fall + 0.09 * uneven) / ${f(W.barkCourse)};
  let row = floor(climbs);
  let shift = f32(hash3(vec3i(i32(row), 3, 8), 443u) & 1023u) / 1023.0;
  let strips = over / ${f(W.barkStrip)} + shift * 7.0 + 0.5 * woodNoise(vec3f(over * 2.7, row * 1.7, 5.0), 444u);
  let strip = floor(strips);
  let chance = hash3(vec3i(i32(row), i32(strip), 9), 445u);
  let tint = f32(chance & 1023u) / 1023.0;
  let frays = f32((chance >> 10u) & 1023u) / 1023.0;
  let down = fract(climbs);
  let shown = keptAt(${f(W.barkStrip)}, pixel);
  let lip = smoothstep(0.78 - 0.4 * frays, 0.96 - 0.3 * frays, down + 0.18 * woodNoise(vec3f(over * 38.0, row, 1.0), 446u) * keptAt(0.03, pixel));
  let seam = 1.0 - smoothstep(0.0, 0.09, min(fract(strips), 1.0 - fract(strips)));
  let fibre = woodNoise(vec3f(over * 82.0, fall * 3.0, row * 3.3), 447u) * keptAt(0.016, pixel) + 0.6 * woodNoise(vec3f(over * 24.0, fall * 1.6, tint * 40.0), 448u) * keptAt(0.05, pixel);
  colour *= mix(1.0, (0.88 + 0.26 * tint) * (1.0 - 0.34 * lip) * (1.0 - 0.14 * seam), shown) * (1.0 + 0.5 * fibre);
  let bend = (0.16 * (frays - 0.5) + 0.2 * lip) * shown;
  let fell = normalize(vec3f(slope.x, -length(n.xz) / max(n.y, 0.1), slope.y));
  return Aged(colour, normalize(n + fell * bend + vec3f(-slope.y, 0.0, slope.x) * 0.16 * (tint - 0.5) * shown));
}
`;
