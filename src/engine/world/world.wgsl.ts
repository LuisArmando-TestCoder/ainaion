import { lastLightWgsl, NO_LAST_LIGHT } from './last-light.ts';
import { FOOTPRINT, PLANET, type PlanetShape, TERRAIN, type TerrainTable } from './terrain-params.ts';

function f32(value: number): string {
  return Number.isInteger(value) ? `${value}.0` : `${value}`;
}

const MOST_OCTAVES = 8;

export const GRADIENT_NOISE_WGSL = `fn hash3(c: vec3i, seed: u32) -> u32 {
  var h = (bitcast<u32>(c.x) * 0x8da6b343u) ^ (bitcast<u32>(c.y) * 0xd8163841u) ^ (bitcast<u32>(c.z) * 0xcb1ab31fu) ^ (seed * 0x165667b1u);
  h = h ^ (h >> 16u);
  h = h * 0x7feb352du;
  h = h ^ (h >> 15u);
  h = h * 0x846ca68bu;
  return h ^ (h >> 16u);
}

fn corners3(c: vec3i, d: vec3f, seed: u32) -> vec4f {
  let x = vec4f(d.x, d.x - 1.0, d.x, d.x - 1.0);
  let y = vec4f(d.yy, d.yy - 1.0);
  var h = (bitcast<vec4u>(c.x + vec4i(0, 1, 0, 1)) * 0x8da6b343u) ^ (bitcast<vec4u>(c.y + vec4i(0, 0, 1, 1)) * 0xd8163841u) ^ vec4u((bitcast<u32>(c.z) * 0xcb1ab31fu) ^ (seed * 0x165667b1u));
  h = (h ^ (h >> vec4u(16u))) * 0x7feb352du;
  h = (h ^ (h >> vec4u(15u))) * 0x846ca68bu;
  h = (h ^ (h >> vec4u(16u))) & vec4u(15u);
  h = select(h, vec4u(9u), h == vec4u(14u));
  let isFlat = (h >> vec4u(1u)) == vec4u(6u);
  let one = select(y, x, (h < vec4u(8u)) | isFlat);
  let other = select(vec4f(d.z), y, (h < vec4u(4u)) | isFlat);
  return select(one, -one, (h & vec4u(1u)) == vec4u(1u)) + select(other, -other, (h & vec4u(2u)) == vec4u(2u));
}

fn gradientNoise3(p: vec3f, seed: u32) -> f32 {
  let i = floor(p);
  let f = p - i;
  let c = vec3i(i);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let low = corners3(c, f, seed);
  let high = corners3(c + vec3i(0, 0, 1), f - vec3f(0.0, 0.0, 1.0), seed);
  let near = mix(low.xz, low.yw, u.x);
  let far = mix(high.xz, high.yw, u.x);
  return mix(mix(near.x, near.y, u.y), mix(far.x, far.y, u.y), u.z);
}`;

export const GRADIENT_NOISE_DERIVATIVE_WGSL = `fn gradientNoiseDerivative3(p: vec3f, seed: u32) -> vec4f {
  let i = floor(p);
  let f = p - i;
  let c = vec3i(i);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let du = 30.0 * f * f * (f - 1.0) * (f - 1.0);
  var gradients = array<vec3f, 16>(
    vec3f(1.0, 1.0, 0.0), vec3f(-1.0, 1.0, 0.0), vec3f(1.0, -1.0, 0.0), vec3f(-1.0, -1.0, 0.0),
    vec3f(1.0, 0.0, 1.0), vec3f(-1.0, 0.0, 1.0), vec3f(1.0, 0.0, -1.0), vec3f(-1.0, 0.0, -1.0),
    vec3f(0.0, 1.0, 1.0), vec3f(0.0, -1.0, 1.0), vec3f(0.0, 1.0, -1.0), vec3f(0.0, -1.0, -1.0),
    vec3f(1.0, 1.0, 0.0), vec3f(-1.0, 1.0, 0.0), vec3f(0.0, -1.0, 1.0), vec3f(0.0, -1.0, -1.0)
  );
  let ga = gradients[hash3(c, seed) & 15u];
  let gb = gradients[hash3(c + vec3i(1, 0, 0), seed) & 15u];
  let gc = gradients[hash3(c + vec3i(0, 1, 0), seed) & 15u];
  let gd = gradients[hash3(c + vec3i(1, 1, 0), seed) & 15u];
  let ge = gradients[hash3(c + vec3i(0, 0, 1), seed) & 15u];
  let gf = gradients[hash3(c + vec3i(1, 0, 1), seed) & 15u];
  let gg = gradients[hash3(c + vec3i(0, 1, 1), seed) & 15u];
  let gh = gradients[hash3(c + vec3i(1, 1, 1), seed) & 15u];
  let va = dot(ga, f);
  let vb = dot(gb, f - vec3f(1.0, 0.0, 0.0));
  let vc = dot(gc, f - vec3f(0.0, 1.0, 0.0));
  let vd = dot(gd, f - vec3f(1.0, 1.0, 0.0));
  let ve = dot(ge, f - vec3f(0.0, 0.0, 1.0));
  let vf = dot(gf, f - vec3f(1.0, 0.0, 1.0));
  let vg = dot(gg, f - vec3f(0.0, 1.0, 1.0));
  let vh = dot(gh, f - vec3f(1.0, 1.0, 1.0));
  let k1 = vb - va;
  let k2 = vc - va;
  let k3 = ve - va;
  let k4 = va - vb - vc + vd;
  let k5 = va - vc - ve + vg;
  let k6 = va - vb - ve + vf;
  let k7 = -va + vb + vc - vd + ve - vf - vg + vh;
  let value = va + u.x * k1 + u.y * k2 + u.z * k3 + u.x * u.y * k4 + u.y * u.z * k5 + u.z * u.x * k6 + u.x * u.y * u.z * k7;
  let blend = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.z * (ge - ga) + u.x * u.y * (ga - gb - gc + gd) + u.y * u.z * (ga - gc - ge + gg) + u.z * u.x * (ga - gb - ge + gf) + u.x * u.y * u.z * (-ga + gb + gc - gd + ge - gf - gg + gh);
  let slope = du * vec3f(
    k1 + u.y * k4 + u.z * k6 + u.y * u.z * k7,
    k2 + u.x * k4 + u.z * k5 + u.x * u.z * k7,
    k3 + u.y * k5 + u.x * k6 + u.x * u.y * k7
  );
  return vec4f(value, blend + slope);
}
`;

export const ballWgsl = ({ radius, atmosphereHeight, sunGoneAt, sunWholeFrom, lastLight = NO_LAST_LIGHT }: PlanetShape): string => `
const PLANET_RADIUS = ${f32(radius)};
const ATMOSPHERE_RADIUS = ${f32(radius + atmosphereHeight)};
const SUN_GONE_RADIUS = ${f32(radius + sunGoneAt)};
const SUN_WHOLE_RADIUS = ${f32(radius + sunWholeFrom)};
${lastLightWgsl(lastLight, PLANET.radius / radius)}`;

export const worldWgsl = ({ shape, terrain: T }: { readonly shape: PlanetShape; readonly terrain: TerrainTable }): string => `${ballWgsl(shape)}
const SEA_RADIUS = ${f32(shape.radius + T.seaLevel)};
const WIND = vec3f(${f32(T.windX)}, ${f32(T.windY)}, ${f32(T.windZ)});

${GRADIENT_NOISE_WGSL}

fn fbm3(p: vec3f, seed: u32, octaves: u32) -> f32 {
  var sum = 0.0;
  var amplitude = 1.0;
  var frequency = 1.0;
  for (var octave = 0u; octave < min(octaves, ${MOST_OCTAVES}u); octave++) {
    sum += amplitude * gradientNoise3(p * frequency, seed + octave);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return sum;
}

fn ridge3(p: vec3f, seed: u32) -> f32 {
  let crest = max(1.0 - abs(gradientNoise3(p, seed)) * ${f32(T.ridgeSharpness)}, 0.0);
  return pow(max(crest, 0.0), ${f32(T.ridgeExponent)});
}

${GRADIENT_NOISE_DERIVATIVE_WGSL}
fn erodedFbm3(p: vec3f, seed: u32, octaves: u32, erosion: f32) -> f32 {
  var sum = 0.0;
  var amplitude = 1.0;
  var frequency = 1.0;
  var gradient = vec3f(0.0);
  for (var octave = 0u; octave < min(octaves, ${MOST_OCTAVES}u); octave++) {
    let n = gradientNoiseDerivative3(p * frequency, seed + octave);
    gradient += n.yzw;
    sum += amplitude * n.x / (1.0 + erosion * dot(gradient, gradient));
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return sum;
}

fn smoothMin(a: f32, b: f32, k: f32) -> f32 {
  let h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

fn smoothMax(a: f32, b: f32, k: f32) -> f32 {
  return -smoothMin(-a, -b, k);
}

fn continentShape(p: vec3f, seed: u32) -> f32 {
  return smoothMax(fbm3(p * ${f32(T.continentFrequency)}, seed + 20u, ${T.continentOctaves}u), ${f32(T.basinFloor)}, ${f32(T.basinSmoothing)});
}

fn mountainMask(p: vec3f, seed: u32) -> f32 {
  return smoothstep(${f32(T.mountainMaskLow)}, ${f32(T.mountainMaskHigh)}, fbm3(p * ${f32(T.mountainMaskFrequency)}, seed + 30u, 2u));
}

fn mountains(p: vec3f, seed: u32) -> f32 {
  return erodedFbm3(p * ${f32(T.mountainFrequency)}, seed + 40u, ${T.mountainOctaves}u, ${f32(T.mountainErosion)}) * 0.5 + 0.5;
}

fn craterProfile(distance: f32, radius: f32) -> f32 {
  let x = distance / radius;
  let cavity = x * x - 1.0;
  let rimX = min(x - 1.0 - ${f32(T.craterRimWidth)}, 0.0);
  let rim = ${f32(T.craterRimSteepness)} * rimX * rimX;
  let bowl = smoothMax(cavity, ${f32(T.craterFloor)}, ${f32(T.craterSmoothing)});
  return smoothMin(bowl, rim, ${f32(T.craterSmoothing)}) * radius * ${f32(T.craterDepth)};
}

fn unitHash(c: vec3i, seed: u32) -> f32 {
  return f32(hash3(c, seed)) / 4294967296.0;
}

fn craters(p: vec3f, seed: u32) -> f32 {
  let cell = ${f32(T.craterCell)};
  let base = vec3i(floor(p / cell));
  var sum = 0.0;
  for (var i = -1; i <= 1; i++) {
    for (var j = -1; j <= 1; j++) {
      for (var k = -1; k <= 1; k++) {
        let c = base + vec3i(i, j, k);
        if (unitHash(c, seed + 50u) >= ${f32(T.craterChance)}) { continue; }
        let center = (vec3f(c) + vec3f(unitHash(c, seed + 51u), unitHash(c, seed + 52u), unitHash(c, seed + 53u))) * cell;
        let radius = ${f32(T.craterMinRadius)} + ${f32(T.craterMaxRadius - T.craterMinRadius)} * unitHash(c, seed + 54u);
        sum += craterProfile(length(p - center), radius);
      }
    }
  }
  return sum;
}

fn slipFaceCrest(q: vec3f, seed: u32) -> f32 {
  let sample = gradientNoiseDerivative3(q, seed);
  let downwind = dot(sample.yzw, WIND) / (length(sample.yzw) + 1e-6);
  let lee = smoothstep(-${f32(T.duneSideSoftness)}, ${f32(T.duneSideSoftness)}, sign(sample.x) * downwind);
  let sharpness = mix(${f32(T.duneWindwardSharpness)}, ${f32(T.duneLeeSharpness)}, lee);
  return pow(max(1.0 - abs(sample.x) * sharpness, 0.0), ${f32(T.ridgeExponent)});
}

fn dunes(p: vec3f, seed: u32) -> f32 {
  let wf = ${f32(T.warpFrequency)};
  let warp = vec3f(
    gradientNoise3(p * wf + vec3f(5.2, 1.3, 7.7), seed),
    gradientNoise3(p * wf + vec3f(1.7, 9.2, 3.1), seed + 1u),
    gradientNoise3(p * wf + vec3f(8.3, 2.8, 4.4), seed + 2u)
  );
  let w = p + ${f32(T.warpAmplitude)} * warp;
  let along = dot(w, WIND) * ${f32(T.duneFrequency)} * (1.0 - 1.0 / ${f32(T.duneStretch)});
  let q = w * ${f32(T.duneFrequency)} / ${f32(T.duneStretch)} + WIND * along;
  let crests = slipFaceCrest(q, seed + 3u) + ${f32(T.duneDetailWeight)} * ridge3(q * 2.1 + vec3f(3.1, -1.7, 0.4), seed + 4u);
  let swells = fbm3(p * ${f32(T.swellFrequency)}, seed + 5u, ${T.swellOctaves}u);
  return ${f32(T.duneAmplitude)} * crests + ${f32(T.swellAmplitude)} * swells;
}

fn moisture(p: vec3f, seed: u32) -> f32 {
  let latitude = abs(p.y) / length(p);
  let desertBelt = 1.0 - smoothstep(${f32(T.desertBeltInner)}, ${f32(T.desertBeltOuter)}, latitude);
  return 0.5 + ${f32(T.moistureNoise)} * fbm3(p * ${f32(T.moistureFrequency)}, seed + 60u, ${T.moistureOctaves}u) - ${f32(T.desertBeltDryness)} * desertBelt + 0.25 * (1.0 - desertBelt);
}

fn dryness(p: vec3f, seed: u32) -> f32 {
  return 1.0 - smoothstep(${f32(T.wetEdge)}, ${f32(T.dryEdge)}, moisture(p, seed));
}

fn hills(p: vec3f, seed: u32) -> f32 {
  return ${f32(T.hillAmplitude)} * (fbm3(p * ${f32(T.hillFrequency)}, seed + 70u, ${T.hillOctaves}u) * 0.5 + 0.5);
}

fn wildHeight(p: vec3f, seed: u32) -> f32 {
  let mask = mountainMask(p, seed);
  let dry = dryness(p, seed);
  return ${f32(T.baseHeight)}
    + ${f32(T.continentAmplitude)} * continentShape(p, seed)
    + ${f32(T.mountainAmplitude)} * mask * mountains(p, seed)
    + craters(p, seed)
    + (1.0 - mask) * (dry * dunes(p, seed) + (1.0 - dry) * hills(p, seed));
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

fn trailOffset(across: f32, width: f32, depth: f32) -> f32 {
  let x = across / width;
  return -depth * (1.0 - 2.0 * x * x) * exp(-x * x);
}
`;

export const WORLD_WGSL = worldWgsl({ shape: PLANET, terrain: TERRAIN });
