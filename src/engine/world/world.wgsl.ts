import { FOOTPRINT, SUNLIGHT, TERRAIN } from './terrain-params.ts';

function f32(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

export const WORLD_WGSL = `
const WIND = vec2f(${f32(TERRAIN.windX)}, ${f32(TERRAIN.windZ)});
const RIPPLE_FREQUENCY = ${f32(TERRAIN.rippleFrequency)};

fn hash2(c: vec2i, seed: u32) -> u32 {
  var h = (bitcast<u32>(c.x) * 0x8da6b343u) ^ (bitcast<u32>(c.y) * 0xd8163841u) ^ (seed * 0xcb1ab31fu);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  return h ^ (h >> 16u);
}

fn corner(c: vec2i, d: vec2f, seed: u32) -> f32 {
  let s = 0.70710678118;
  var gradients = array<vec2f, 8>(
    vec2f(1.0, 0.0), vec2f(-1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, -1.0),
    vec2f(s, s), vec2f(-s, s), vec2f(s, -s), vec2f(-s, -s)
  );
  return dot(gradients[hash2(c, seed) & 7u], d);
}

fn gradientNoise(p: vec2f, seed: u32) -> f32 {
  let i = floor(p);
  let f = p - i;
  let c = vec2i(i);
  let a = corner(c, f, seed);
  let b = corner(c + vec2i(1, 0), f - vec2f(1.0, 0.0), seed);
  let d0 = corner(c + vec2i(0, 1), f - vec2f(0.0, 1.0), seed);
  let d1 = corner(c + vec2i(1, 1), f - vec2f(1.0, 1.0), seed);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(a, b, u.x), mix(d0, d1, u.x), u.y);
}

fn fbm(p: vec2f, seed: u32, octaves: u32) -> f32 {
  var sum = 0.0;
  var amplitude = 1.0;
  var frequency = 1.0;
  for (var octave = 0u; octave < octaves; octave++) {
    sum += amplitude * gradientNoise(p * frequency, seed + octave);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return sum;
}

fn ridge(p: vec2f, seed: u32) -> f32 {
  let crest = max(1.0 - abs(gradientNoise(p, seed)) * ${f32(TERRAIN.ridgeSharpness)}, 0.0);
  return pow(crest, ${f32(TERRAIN.ridgeExponent)});
}

fn height(p: vec2f, seed: u32) -> f32 {
  let wf = ${f32(TERRAIN.warpFrequency)};
  let warp = vec2f(
    gradientNoise(p * wf + vec2f(5.2, 1.3), seed),
    gradientNoise(p * wf + vec2f(1.7, 9.2), seed + 1u)
  );
  let w = p + ${f32(TERRAIN.warpAmplitude)} * warp;
  let along = dot(w, WIND) * ${f32(TERRAIN.duneFrequency)};
  let across = (w.y * WIND.x - w.x * WIND.y) * ${f32(TERRAIN.duneFrequency)} / ${f32(TERRAIN.duneStretch)};
  let q = vec2f(along, across);
  let dunes = ridge(q, seed + 2u) + ${f32(TERRAIN.duneDetailWeight)} * ridge(q * 2.1 + vec2f(3.1, -1.7), seed + 3u);
  let swells = fbm(p * ${f32(TERRAIN.swellFrequency)}, seed + 4u, ${TERRAIN.swellOctaves}u);
  return ${f32(TERRAIN.duneAmplitude)} * dunes + ${f32(TERRAIN.swellAmplitude)} * swells;
}

fn sunVisibility(origin: vec3f, sun: vec3f, seed: u32) -> f32 {
  var visibility = 1.0;
  var distance = ${f32(SUNLIGHT.firstStep)};
  var step = ${f32(SUNLIGHT.firstStep)};
  for (var i = 0u; i < ${SUNLIGHT.marchSteps}u; i++) {
    let probe = origin + sun * distance;
    let clearance = probe.y - height(probe.xz, seed);
    visibility = min(visibility, ${f32(SUNLIGHT.penumbra)} * clearance / distance);
    step *= ${f32(SUNLIGHT.stepGrowth)};
    distance += step;
  }
  return clamp(visibility, 0.0, 1.0);
}

struct Deformation {
  offset: f32,
  slope: vec2f,
}

fn footprintDeformation(print: vec4f, p: vec2f) -> Deformation {
  let d = p - print.xy;
  let c = cos(print.z);
  let s = sin(print.z);
  let along = (d.x * s + d.y * c) / ${f32(FOOTPRINT.length)};
  let across = (d.x * c - d.y * s) / ${f32(FOOTPRINT.width)};
  let r2 = along * along + across * across;
  let e = exp(-r2);
  let amount = ${f32(FOOTPRINT.depth)} * print.w;
  let dr2 = amount * e * (2.0 - r2);
  let dAlong = dr2 * 2.0 * along / ${f32(FOOTPRINT.length)};
  let dAcross = dr2 * 2.0 * across / ${f32(FOOTPRINT.width)};
  let slope = vec2f(dAlong * s + dAcross * c, dAlong * c - dAcross * s);
  return Deformation(-amount * (1.0 - r2) * e, slope);
}
`;
