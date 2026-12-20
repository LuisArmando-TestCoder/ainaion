import { FOOTPRINT, PLANET, TERRAIN } from './terrain-params.ts';

function f32(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

const T = TERRAIN;

export const WORLD_WGSL = `
const PLANET_RADIUS = ${f32(PLANET.radius)};
const LAYER_HEIGHT = ${f32(PLANET.layerHeight)};
const LAYERS: u32 = ${PLANET.layers}u;
const TERRAIN_TOP = ${f32(PLANET.radius + PLANET.layers * PLANET.layerHeight)};
const ATMOSPHERE_RADIUS = ${f32(PLANET.radius + PLANET.atmosphereHeight)};
const WIND = vec3f(${f32(T.windX)}, ${f32(T.windY)}, ${f32(T.windZ)});

fn hash3(c: vec3i, seed: u32) -> u32 {
  var h = (bitcast<u32>(c.x) * 0x8da6b343u) ^ (bitcast<u32>(c.y) * 0xd8163841u) ^ (bitcast<u32>(c.z) * 0xcb1ab31fu) ^ (seed * 0x165667b1u);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  return h ^ (h >> 16u);
}

fn corner3(c: vec3i, d: vec3f, seed: u32) -> f32 {
  var gradients = array<vec3f, 16>(
    vec3f(1.0, 1.0, 0.0), vec3f(-1.0, 1.0, 0.0), vec3f(1.0, -1.0, 0.0), vec3f(-1.0, -1.0, 0.0),
    vec3f(1.0, 0.0, 1.0), vec3f(-1.0, 0.0, 1.0), vec3f(1.0, 0.0, -1.0), vec3f(-1.0, 0.0, -1.0),
    vec3f(0.0, 1.0, 1.0), vec3f(0.0, -1.0, 1.0), vec3f(0.0, 1.0, -1.0), vec3f(0.0, -1.0, -1.0),
    vec3f(1.0, 1.0, 0.0), vec3f(-1.0, 1.0, 0.0), vec3f(0.0, -1.0, 1.0), vec3f(0.0, -1.0, -1.0)
  );
  return dot(gradients[hash3(c, seed) & 15u], d);
}

fn gradientNoise3(p: vec3f, seed: u32) -> f32 {
  let i = floor(p);
  let f = p - i;
  let c = vec3i(i);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let x00 = mix(corner3(c, f, seed), corner3(c + vec3i(1, 0, 0), f - vec3f(1.0, 0.0, 0.0), seed), u.x);
  let x10 = mix(corner3(c + vec3i(0, 1, 0), f - vec3f(0.0, 1.0, 0.0), seed), corner3(c + vec3i(1, 1, 0), f - vec3f(1.0, 1.0, 0.0), seed), u.x);
  let x01 = mix(corner3(c + vec3i(0, 0, 1), f - vec3f(0.0, 0.0, 1.0), seed), corner3(c + vec3i(1, 0, 1), f - vec3f(1.0, 0.0, 1.0), seed), u.x);
  let x11 = mix(corner3(c + vec3i(0, 1, 1), f - vec3f(0.0, 1.0, 1.0), seed), corner3(c + vec3i(1, 1, 1), f - vec3f(1.0, 1.0, 1.0), seed), u.x);
  return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
}

fn fbm3(p: vec3f, seed: u32, octaves: u32) -> f32 {
  var sum = 0.0;
  var amplitude = 1.0;
  var frequency = 1.0;
  for (var octave = 0u; octave < octaves; octave++) {
    sum += amplitude * gradientNoise3(p * frequency, seed + octave);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return sum;
}

fn ridge3(p: vec3f, seed: u32) -> f32 {
  let crest = max(1.0 - abs(gradientNoise3(p, seed)) * ${f32(T.ridgeSharpness)}, 0.0);
  return pow(crest, ${f32(T.ridgeExponent)});
}

fn surfaceHeight(p: vec3f, seed: u32) -> f32 {
  let wf = ${f32(T.warpFrequency)};
  let warp = vec3f(
    gradientNoise3(p * wf + vec3f(5.2, 1.3, 7.7), seed),
    gradientNoise3(p * wf + vec3f(1.7, 9.2, 3.1), seed + 1u),
    gradientNoise3(p * wf + vec3f(8.3, 2.8, 4.4), seed + 2u)
  );
  let w = p + ${f32(T.warpAmplitude)} * warp;
  let along = dot(w, WIND) * ${f32(T.duneFrequency)} * (1.0 - 1.0 / ${f32(T.duneStretch)});
  let q = w * ${f32(T.duneFrequency)} / ${f32(T.duneStretch)} + WIND * along;
  let dunes = ridge3(q, seed + 3u) + ${f32(T.duneDetailWeight)} * ridge3(q * 2.1 + vec3f(3.1, -1.7, 0.4), seed + 4u);
  let swells = fbm3(p * ${f32(T.swellFrequency)}, seed + 5u, ${T.swellOctaves}u);
  return ${f32(T.baseHeight)} + ${f32(T.duneAmplitude)} * dunes + ${f32(T.swellAmplitude)} * swells;
}

struct Deformation {
  offset: f32,
  slope: vec2f,
}

fn footprintDeformation(along: f32, across: f32, strength: f32) -> Deformation {
  let a = along / ${f32(FOOTPRINT.length)};
  let b = across / ${f32(FOOTPRINT.width)};
  let r2 = a * a + b * b;
  let e = exp(-r2);
  let amount = ${f32(FOOTPRINT.depth)} * strength;
  let dr2 = amount * e * (2.0 - r2);
  return Deformation(-amount * (1.0 - r2) * e, vec2f(dr2 * 2.0 * a / ${f32(FOOTPRINT.length)}, dr2 * 2.0 * b / ${f32(FOOTPRINT.width)}));
}
`;
