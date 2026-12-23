import { MIDNIGHT_WGSL } from '../../world/midnight-look.ts';
import { AURORA_WGSL } from '../../world/aurora.ts';
import { BLACK_HOLE_WGSL } from '../../world/black-hole.ts';
import { RUBBLE_WGSL } from '../../world/meteorites.ts';
import { SATURN_SKY_WGSL, SATURN_WGSL } from '../../world/saturn.ts';
import { IMPRESSION_REACH } from '../../world/impressionism.ts';
import { RIPPLE } from '../../world/ripple-params.ts';
import { commonWgsl } from './common.wgsl.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { OCCLUSION } from './occlusion.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';
import { UNDERWATER, UNDERWATER_WGSL } from './underwater.wgsl.ts';
import { SUN_RAYS_WGSL } from './sun-rays.wgsl.ts';
import { HALO_WGSL, VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export const CLOUD_LAYER = { bottom: 72, top: 92 } as const;
export const SKY_DOWNSCALE = 2;
export const MIST = { density: 0.011, highestSun: 0.42, fullBelow: 0.12, lowestSun: -0.06, ceiling: 60, settlesWithin: 7, reach: 420, steps: 8 } as const;
export const RIPPLE_SLOTS = RIPPLE.capacity;
export const SKY = { atmosphereSteps: 16, nearAtmosphereSteps: 4, nearAtmosphereReach: 400, cloudSteps: 24, cloudLightSteps: 5, farthest: 60000 };

const LUT_BINDINGS_WGSL = `
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(3) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(4) var lutSampler: sampler;
`;

const SEA_WGSL = `
${CUT_WGSL}
const LENS_METRES = 0.12;
const WATER_TO_AIR = ${f(UNDERWATER.waterToAir)};
const SKY_FARTHEST = ${SKY.farthest.toFixed(1)};

fn seaCeiling(lens: vec3f, direction: vec3f) -> vec3f {
  return lens + direction * max(raySphere(lens, direction, SEA_RADIUS).y, 0.01);
}

fn lensMetres(origin: vec3f, direction: vec3f) -> f32 {
  return max(entryMetres(origin, direction), LENS_METRES);
}

fn seaLimit(origin: vec3f, direction: vec3f, limit: f32) -> f32 {
  let start = lensMetres(origin, direction);
  let entry = origin + direction * start;
  let sea = raySphere(entry, direction, SEA_RADIUS);
  return select(limit, start + sea.x, length(entry) > SEA_RADIUS && sea.x > 0.0 && start + sea.x < min(limit, 1e8));
}
`;

export function skyWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
const CLOUD_BOTTOM = PLANET_RADIUS + ${CLOUD_LAYER.bottom}.0;
const CLOUD_TOP = PLANET_RADIUS + ${CLOUD_LAYER.top}.0;
const CLOUD_DENSITY = 1.1;
const SKY_GAIN = 3.2;
const STAR_GAIN = 1.0;
const STAR_CELLS = 260.0;

${LUT_BINDINGS_WGSL}
@group(0) @binding(5) var cloudShape: texture_3d<f32>;
@group(0) @binding(6) var cloudDetail: texture_3d<f32>;
@group(0) @binding(7) var cloudSampler: sampler;
${SCREEN_WGSL}
${SEA_WGSL}
fn painted(touched: f32) -> vec3f {
  return mix(frame.shadeTint.rgb, frame.lightTint.rgb, clamp(touched, 0.0, 1.0));
}

fn cloudDab(p: vec3f) -> f32 {
  return (textureSampleLevel(cloudShape, cloudSampler, p * 0.013 + frame.clouds.xyz * 1.7, 0.0).g - 0.5) * ${IMPRESSION_REACH.cloudDab.toFixed(3)};
}

fn cloudDensity(p: vec3f) -> f32 {
  let h = (length(p) - CLOUD_BOTTOM) / (CLOUD_TOP - CLOUD_BOTTOM);
  if (h <= 0.0 || h >= 1.0) {
    return 0.0;
  }
  let profile = smoothstep(0.0, 0.25, h) * smoothstep(1.0, 0.55, h);
  let drift = frame.clouds.xyz;
  let s = textureSampleLevel(cloudShape, cloudSampler, p * 0.0045 + drift, 0.0);
  let base = (s.r * 0.6 + s.g * 0.28 + s.b * 0.12) * profile - (1.0 - frame.clouds.w);
  if (base <= 0.0) {
    return 0.0;
  }
  let d = textureSampleLevel(cloudDetail, cloudSampler, p * 0.021 + drift * 2.3, 0.0);
  let erosion = (1.0 - (d.r * 0.6 + d.g * 0.3 + d.b * 0.1)) * 0.22 * (1.0 - base);
  return max(base - erosion, 0.0) * CLOUD_DENSITY;
}

fn cloudLightMarch(p: vec3f, sun: vec3f) -> f32 {
  let exit = raySphere(p, sun, CLOUD_TOP).y;
  let stepLength = max(exit, 0.0) / ${SKY.cloudLightSteps.toFixed(1)};
  var depth = 0.0;
  for (var i = 0; i < ${SKY.cloudLightSteps}; i++) {
    depth += cloudDensity(p + sun * (f32(i) + 0.5) * stepLength) * stepLength;
  }
  return exp(-depth * 1.2);
}

struct Layer {
  light: vec3f,
  transmittance: f32,
}

fn marchClouds(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Layer {
  let outer = raySphere(origin, direction, CLOUD_TOP);
  let inner = raySphere(origin, direction, CLOUD_BOTTOM);
  var start = max(outer.x, 0.0);
  var end = min(outer.y, limit);
  let inside = length(origin) < CLOUD_BOTTOM;
  if (inside) {
    start = max(inner.y, 0.0);
  } else if (inner.x > 0.0 && inner.x < 1e8) {
    end = min(end, inner.x);
  }
  var layer = Layer(vec3f(0.0), 1.0);
  if (end <= start) {
    return layer;
  }
  let steps = ${SKY.cloudSteps};
  let stepLength = (end - start) / f32(steps);
  let cosine = dot(direction, sun);
  let phase = mix(henyeyGreenstein(cosine, 0.7), henyeyGreenstein(cosine, -0.2), 0.35);
  for (var i = 0; i < steps; i++) {
    let p = origin + direction * (start + (f32(i) + jitter) * stepLength);
    let density = cloudDensity(p);
    if (density > 0.0) {
      let reached = cloudLightMarch(p, sun);
      let sunlight = sunLightAt(p, sun, frame.sun.w) * reached;
      let powder = 1.0 - exp(-density * stepLength * 2.0);
      let lit = (sunlight * phase * (0.3 + 0.7 * powder) + skyAmbient(normalize(p), sun) * 1.4) * painted(reached + cloudDab(p));
      let absorbed = exp(-density * stepLength);
      layer.light += lit * layer.transmittance * (1.0 - absorbed);
      layer.transmittance *= absorbed;
      if (layer.transmittance < 0.02) {
        break;
      }
    }
  }
  return layer;
}

struct Air {
  light: vec3f,
  transmittance: vec3f,
}

fn scatteredToward(p: vec3f, medium: Medium, direction: vec3f, toLight: vec3f) -> vec3f {
  let cosine = dot(direction, toLight);
  let single = (medium.rayleigh * rayleighPhase(cosine) + vec3f(medium.mie * cornetteShanksPhase(cosine, MIE_G))) * lightAt(p, toLight);
  let multiple = (medium.rayleigh + vec3f(medium.mie)) * multiScattering(p, toLight);
  return single + multiple;
}

fn marchAtmosphere(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f, jitter: f32) -> Air {
  let shell = raySphere(origin, direction, ATMOSPHERE_RADIUS);
  let start = max(shell.x, 0.0);
  let end = min(shell.y, limit);
  var air = Air(vec3f(0.0), vec3f(1.0));
  if (end <= start) {
    return air;
  }
  let sunLight = SUN_COLOR * frame.sun.w;
  let moon = normalize(frame.moon.xyz);
  let moonLight = sunLight * moonIllumination(sun);
  let steps = select(${SKY.atmosphereSteps}, ${SKY.nearAtmosphereSteps}, end - start < ${SKY.nearAtmosphereReach.toFixed(1)});
  let stepLength = (end - start) / f32(steps);
  var light = vec3f(0.0);
  for (var i = 0; i < steps; i++) {
    let p = origin + direction * (start + (f32(i) + jitter) * stepLength);
    let medium = mediumAt(p);
    let source = scatteredToward(p, medium, direction, sun) * sunLight + scatteredToward(p, medium, direction, moon) * moonLight;
    let stepTransmittance = exp(-medium.extinction * stepLength);
    light += air.transmittance * (source - source * stepTransmittance) / max(medium.extinction, vec3f(1e-7));
    air.transmittance *= stepTransmittance;
  }
  air.light = light * SKY_GAIN;
  return air;
}

fn marchMist(origin: vec3f, direction: vec3f, limit: f32, sun: vec3f) -> Layer {
  var layer = Layer(vec3f(0.0), 1.0);
  let up = normalize(origin);
  let elevation = dot(up, sun);
  let strength = ${MIST.density.toFixed(4)} * smoothstep(${MIST.highestSun.toFixed(2)}, ${MIST.fullBelow.toFixed(2)}, elevation) * smoothstep(${MIST.lowestSun.toFixed(2)}, 0.0, elevation);
  let slab = raySphere(origin, direction, PLANET_RADIUS + ${MIST.ceiling.toFixed(1)});
  let veil = frame.lightTint.w;
  if (length(origin) > PLANET_RADIUS + ${MIST.ceiling.toFixed(1)}) {
    return layer;
  }
  let reach = min(min(slab.y, limit), ${MIST.reach.toFixed(1)});
  let toward = dot(direction, sun);
  let phase = henyeyGreenstein(toward, 0.65) * 4.0;
  for (var i = 0; i < ${MIST.steps}; i++) {
    let near = f32(i) / ${MIST.steps}.0;
    let far = (f32(i) + 1.0) / ${MIST.steps}.0;
    let stepLength = reach * (far * far - near * near);
    let p = origin + direction * reach * 0.5 * (far * far + near * near);
    let height = max(length(p) - SEA_RADIUS, 0.0);
    let billow = 0.65 + 0.7 * gradientNoise3(p * 0.045 + frame.clouds.xyz * 6.0, 61u);
    let mist = strength * exp(-height / ${MIST.settlesWithin.toFixed(1)}) * max(billow, 0.0);
    let absorbed = exp(-(mist + veil * exp(-height / ${IMPRESSION_REACH.settlesWithin.toFixed(1)})) * stepLength);
    let lit = (sunLightAt(p, sun, frame.sun.w) * phase * 0.35 + skyAmbient(up, sun) * 0.9) * painted(0.5 + 0.5 * toward + (billow - 0.65) * ${IMPRESSION_REACH.airDab.toFixed(3)});
    layer.light += lit * layer.transmittance * (1.0 - absorbed);
    layer.transmittance *= absorbed;
  }
  return layer;
}

${SUN_RAYS_WGSL}
struct SkyOut {
  @location(0) light: vec4f,
  @location(1) transmittance: vec4f,
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> SkyOut {
  let full = vec2i(clip.xy) * ${SKY_DOWNSCALE};
  let size = frame.screen.xy;
  let centre = vec2f(full) + vec2f(0.5);
  let ndc = vec2f(centre.x / size.x * 2.0 - 1.0, 1.0 - centre.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, min(full, vec2i(size) - vec2i(1)), 0);
  var limit = ${SKY.farthest.toFixed(1)};
  if (depth > 0.0) {
    limit = min(length(unproject(ndc, depth) - origin), ${SKY.farthest.toFixed(1)});
  }
  let sun = frame.sun.xyz;
  let cell = vec2i(clip.xy) & vec2i(1);
  let jitter = f32(cell.x * 2 + (cell.x ^ cell.y)) * 0.25 + 0.125;
  var start = entryMetres(origin, direction);
  var entry = origin + direction * start;
  var toward = direction;
  let lens = origin + direction * lensMetres(origin, direction);
  if (length(lens) < SEA_RADIUS) {
    entry = seaCeiling(lens, direction);
    toward = refract(direction, -normalize(entry), WATER_TO_AIR);
    if (dot(toward, toward) < 0.5) {
      return SkyOut(vec4f(0.0, 0.0, 0.0, SKY_FARTHEST), vec4f(0.0, 0.0, 0.0, 1.0));
    }
    start = 0.0;
    limit = SKY_FARTHEST;
  } else {
    limit = seaLimit(origin, direction, limit);
  }
  let reach = max(limit - start, 0.0);
  let air = marchAtmosphere(entry, toward, reach, sun, 0.5);
  let clouds = marchClouds(entry, toward, reach, sun, jitter);
  let mist = marchMist(entry, toward, reach, sun);
  let rays = sunRays(entry, toward, reach, sun, jitter);
  let beyond = (air.light * clouds.transmittance + clouds.light + rays.light * mix(1.0, clouds.transmittance, 0.5)) * exp(-rays.shade);
  return SkyOut(vec4f(beyond * mist.transmittance + mist.light, limit), vec4f(air.transmittance * clouds.transmittance * mist.transmittance, 1.0));
}
`;
}

export function compositeWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
const STAR_GAIN = 1.0;
const STAR_CELLS = 260.0;
${VOID_MARK_WGSL}
${HALO_WGSL}
${LUT_BINDINGS_WGSL}
@group(0) @binding(5) var sceneColor: texture_2d<f32>;
@group(0) @binding(6) var skyLight: texture_2d<f32>;
@group(0) @binding(7) var skyTransmittance: texture_2d<f32>;
struct Ripple {
  place: vec4f,
  force: vec4f,
}
@group(0) @binding(9) var glow: texture_2d<f32>;
@group(0) @binding(10) var occlusion: texture_2d<f32>;
@group(0) @binding(11) var spaceLayer: texture_2d<f32>;
@group(0) @binding(8) var<uniform> ripples: array<Ripple, ${RIPPLE_SLOTS}>;
${SCREEN_WGSL}
${SEA_WGSL}
${AURORA_WGSL}
${SATURN_WGSL}
${RUBBLE_WGSL}
${SATURN_SKY_WGSL}
${BLACK_HOLE_WGSL}
fn stars(direction: vec3f) -> vec3f {
  let cell = vec3i(floor(direction * STAR_CELLS));
  let h = hash3(cell, 99u);
  if ((h & 0xffu) > 3u) {
    return vec3f(0.0);
  }
  let place = normalize(vec3f(cell) + 0.5) * STAR_CELLS;
  let edges = min(fract(place), 1.0 - fract(place));
  let room = min(edges.x, min(edges.y, edges.z));
  let away = distance(direction * STAR_CELLS, place);
  if (any(vec3i(floor(place)) != cell) || room < 0.12) {
    return vec3f(0.0);
  }
  let point = 2.4 * smoothstep(min(room, 0.42), 0.0, away);
  let brightness = f32((h >> 8u) & 0xffu) / 255.0;
  let tint = mix(vec3f(0.8, 0.85, 1.0), vec3f(1.0, 0.9, 0.75), f32((h >> 16u) & 0xffu) / 255.0);
  return tint * brightness * brightness * point;
}

fn moonColor(origin: vec3f, direction: vec3f, sun: vec3f) -> vec4f {
  let hit = raySphere(origin - frame.moon.xyz, direction, frame.moon.w);
  if (hit.x < 0.0 || hit.x > 1e8) {
    return vec4f(0.0);
  }
  let p = origin + direction * hit.x;
  let n = normalize(p - frame.moon.xyz);
  let craters = 0.75 + 0.25 * fbm3(n * 6.0, 77u, 4u);
  let lit = max(dot(n, sun), 0.0) * frame.sun.w * 0.9;
  return vec4f(vec3f(0.72, 0.7, 0.68) * craters * (lit + 0.003), hit.x);
}

const SUN_HIDES_BEHIND_WHALES = 5.0;

struct Heavens {
  light: vec3f,
  faint: vec3f,
}

fn heavensAt(origin: vec3f, direction: vec3f, sun: vec3f, seconds: f32, uncovered: f32) -> Heavens {
  let sunLight = SUN_COLOR * frame.sun.w;
  let pixel = 2.0 * length(unproject(vec2f(0.0, 1.0), 0.5) - unproject(vec2f(0.0, 0.0), 0.5)) / (frame.screen.y * length(unproject(vec2f(0.0, 0.0), 0.5) - origin));
  let saturn = saturnHit(origin, direction);
  var beyond = vec3f(0.0);
  var faint = vec3f(0.0);
  if (saturn.x > 0.0) {
    beyond = saturnSurface(origin, direction, saturn, sun, sunLight, pixel);
  } else {
    let hole = holeSky(direction, seconds);
    let disk = smoothstep(0.99955, 0.9998, dot(direction, sun)) * 60.0 * frame.sun.w * pow(uncovered, SUN_HIDES_BEHIND_WHALES);
    beyond = hole.light + SUN_COLOR * disk;
    faint = stars(hole.direction) * STAR_GAIN * hole.passes;
  }
  let rings = ringsAt(origin, direction, sun, sunLight, seconds, pixel, saturn.x);
  return Heavens(beyond * rings.passes + rings.light, faint * rings.passes);
}

fn farthestLight(origin: vec3f, direction: vec3f, sun: vec3f, uncovered: f32, clip: vec2f) -> Heavens {
  var far = heavensAt(origin, direction, sun, frame.camera.w, uncovered);
  let moon = moonColor(origin, direction, sun);
  if (moon.w > 0.0) {
    far = Heavens(moon.rgb, vec3f(0.0));
  }
  if (frame.auroraLow.a > 0.0) {
    let cell = vec2i(clip) & vec2i(1);
    let jitter = f32(cell.x * 2 + (cell.x ^ cell.y)) * 0.25 + 0.125;
    far.light += auroraLight(origin, direction, frame.auroraLow.rgb, frame.auroraHigh.rgb, frame.auroraStorm, frame.camera.w, jitter) * frame.auroraLow.a;
  }
  return far;
}

struct Sky {
  light: vec3f,
  transmittance: vec3f,
}

fn skyAt(pixel: vec2i, limit: f32) -> Sky {
  let extent = vec2i(textureDimensions(skyLight)) - vec2i(1);
  let position = (vec2f(pixel) + vec2f(0.5)) / ${SKY_DOWNSCALE}.0 - vec2f(0.5);
  let base = vec2i(floor(position));
  let blend = position - floor(position);
  var sky = Sky(vec3f(0.0), vec3f(0.0));
  var total = 0.0;
  for (var k = 0; k < 4; k++) {
    let corner = vec2i(k & 1, k >> 1);
    let texel = clamp(base + corner, vec2i(0), extent);
    let light = textureLoad(skyLight, texel, 0);
    let across = mix(1.0 - blend.x, blend.x, f32(corner.x));
    let down = mix(1.0 - blend.y, blend.y, f32(corner.y));
    let weight = (across * down + 1e-3) / (0.02 + abs(light.a - limit) / max(limit, 1e-3));
    sky.light += light.rgb * weight;
    sky.transmittance += textureLoad(skyTransmittance, texel, 0).rgb * weight;
    total += weight;
  }
  return Sky(sky.light / total, sky.transmittance / total);
}

fn openness(pixel: vec2i, limit: f32) -> f32 {
  let extent = vec2i(textureDimensions(occlusion)) - vec2i(1);
  let position = (vec2f(pixel) + vec2f(0.5)) / ${OCCLUSION.downscale}.0 - vec2f(0.5);
  let base = vec2i(floor(position));
  let blend = position - floor(position);
  var open = 0.0;
  var total = 0.0;
  for (var k = 0; k < 4; k++) {
    let corner = vec2i(k & 1, k >> 1);
    let found = textureLoad(occlusion, clamp(base + corner, vec2i(0), extent), 0);
    let across = mix(1.0 - blend.x, blend.x, f32(corner.x));
    let down = mix(1.0 - blend.y, blend.y, f32(corner.y));
    let weight = (across * down + 1e-3) / (0.02 + abs(found.g - limit) / max(limit, 1e-3));
    open += found.r * weight;
    total += weight;
  }
  return open / total;
}

const SUNLIT_KEEPS = 0.45;

fn shadedByNeighbours(color: vec3f, pixel: vec2i, limit: f32) -> vec3f {
  let brightness = dot(color, vec3f(0.2126, 0.7152, 0.0722));
  let kept = SUNLIT_KEEPS * brightness / (brightness + 0.6);
  return color * mix(openness(pixel, limit), 1.0, kept);
}

const WATER_ABSORPTION = vec3f(0.42, 0.11, 0.07);
const WATER_DEEP = vec3f(0.012, 0.075, 0.105);
const WATER_SHALLOW = vec3f(0.04, 0.26, 0.24);
const WAVE_COUNT = 6;
const WAVE_TURN = 2.2;
const WAVE_DRAG = 0.12;
const SHORE_SOFTNESS = 0.07;
const REFRACTION_PIXELS = 26.0;
const REFLECTION_STEPS = 12;
const REFLECTION_REFINEMENTS = 4;
const REFLECTION_FIRST_STEP = 0.25;
const REFLECTION_GROWTH = 1.5;
const FOAM_DEPTH = 0.16;

struct Tangents {
  east: vec3f,
  north: vec3f,
}

fn tangentsOf(up: vec3f) -> Tangents {
  let axis = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9);
  let east = normalize(cross(axis, up));
  return Tangents(east, cross(up, east));
}

fn waveSlope(p: vec3f, up: vec3f, seconds: f32, footprint: f32) -> vec3f {
  let basis = tangentsOf(up);
  var slope = vec3f(0.0);
  var at = p;
  var angle = 0.4;
  var wavelength = 5.5;
  var height = 0.055;
  for (var i = 0; i < WAVE_COUNT; i++) {
    let heading = basis.east * cos(angle) + basis.north * sin(angle);
    let k = 6.2831853 / wavelength;
    let phase = dot(at, heading) * k + seconds * sqrt(9.8 * k) * 0.55;
    let crest = exp(sin(phase) - 1.0);
    let steepness = height * k * crest * cos(phase) * smoothstep(1.5, 4.0, wavelength / footprint);
    slope += heading * steepness;
    at -= heading * steepness * WAVE_DRAG * wavelength;
    angle += WAVE_TURN;
    wavelength *= 0.62;
    height *= 0.6;
  }
  return slope;
}

const RIPPLE_SPEED = ${RIPPLE.metresPerSecond.toFixed(3)};
const RIPPLE_HEIGHT = 0.0035;

fn rippleSlope(p: vec3f, up: vec3f) -> vec3f {
  var slope = vec3f(0.0);
  let count = i32(frame.screen.w);
  for (var i = 0; i < count; i++) {
    let ripple = ripples[i];
    let age = ripple.place.w;
    let outward = p - ripple.place.xyz;
    let across = outward - up * dot(outward, up);
    let distance = max(length(across), 1e-3);
    let front = RIPPLE_SPEED * age;
    let behind = front - distance;
    let spacing = 0.28 + 0.16 * distance;
    let width = 0.25 + 0.5 * front;
    let ring = exp(-(behind * behind) / (width * width)) * step(-0.5 * spacing, behind);
    let fade = ripple.force.x * exp(-age * 0.7) / (1.0 + distance * 0.9);
    let k = 6.2831853 / spacing;
    slope += (across / distance) * RIPPLE_HEIGHT * fade * ring * k * cos(behind * k);
  }
  return slope;
}

fn caustics(p: vec3f, up: vec3f, seconds: f32) -> f32 {
  let basis = tangentsOf(up);
  let x = dot(p, basis.east);
  let y = dot(p, basis.north);
  let weave = sin(x * 5.1 + seconds * 0.9) + sin((x * 0.5 + y * 0.87) * 6.3 - seconds * 1.2) + sin((x * -0.5 + y * 0.87) * 4.3 + seconds * 0.7);
  return pow(max(1.0 - abs(weave) * 0.55, 0.0), 5.0);
}

struct ScreenPoint {
  pixel: vec2i,
  ndc: vec2f,
  inside: f32,
}

fn onScreen(p: vec3f) -> ScreenPoint {
  let clip = frame.viewProjection * vec4f(p, 1.0);
  let ndc = clip.xy / max(clip.w, 1e-6);
  let size = frame.screen.xy;
  let pixel = vec2i(vec2f((ndc.x * 0.5 + 0.5) * size.x, (0.5 - ndc.y * 0.5) * size.y));
  let margin = min(1.0 - abs(ndc.x), 1.0 - abs(ndc.y));
  return ScreenPoint(clamp(pixel, vec2i(0), vec2i(size) - vec2i(1)), ndc, select(0.0, smoothstep(0.0, 0.12, margin), clip.w > 0.0));
}

fn gapBehind(probe: vec3f, spot: ScreenPoint) -> f32 {
  let depth = textureLoad(sceneDepth, spot.pixel, 0);
  if (depth <= 0.0) {
    return -1.0;
  }
  let origin = frame.camera.xyz;
  return length(probe - origin) - length(unproject(spot.ndc, depth) - origin);
}

struct Traced {
  light: vec3f,
  found: f32,
  metres: f32,
}

fn tracedScene(p: vec3f, toward: vec3f) -> Traced {
  var reach = REFLECTION_FIRST_STEP;
  var travelled = 0.0;
  for (var i = 0; i < REFLECTION_STEPS; i++) {
    let probe = p + toward * (travelled + reach);
    let spot = onScreen(probe);
    if (spot.inside <= 0.0) {
      return Traced(vec3f(0.0), 0.0, 0.0);
    }
    let gap = gapBehind(probe, spot);
    if (gap > 0.0 && gap < reach + 0.3) {
      var near = travelled;
      var beyond = travelled + reach;
      for (var j = 0; j < REFLECTION_REFINEMENTS; j++) {
        let middle = 0.5 * (near + beyond);
        let between = p + toward * middle;
        if (gapBehind(between, onScreen(between)) > 0.0) {
          beyond = middle;
        } else {
          near = middle;
        }
      }
      let hit = onScreen(p + toward * beyond);
      return Traced(textureLoad(sceneColor, hit.pixel, 0).rgb, hit.inside, beyond);
    }
    travelled += reach;
    reach *= REFLECTION_GROWTH;
  }
  return Traced(vec3f(0.0), 0.0, 0.0);
}

fn skyToward(p: vec3f, toward: vec3f) -> vec4f {
  let far = onScreen(p + toward * 4000.0);
  if (far.inside <= 0.0 || textureLoad(sceneDepth, far.pixel, 0) > 0.0) {
    return vec4f(0.0);
  }
  return vec4f(skyAt(far.pixel, ${SKY.farthest.toFixed(1)}).light, far.inside);
}

fn unseenSky(p: vec3f, toward: vec3f, sun: vec3f) -> vec3f {
  return skyAmbient(toward, sun) * mix(2.6, 1.3, clamp(dot(toward, normalize(p)), 0.0, 1.0));
}

fn reflectedScene(p: vec3f, mirrored: vec3f, sun: vec3f) -> vec3f {
  let hit = tracedScene(p, mirrored);
  let sky = skyToward(p, mirrored);
  let seen = select(sky, vec4f(hit.light, hit.found), hit.found > 0.0);
  return mix(unseenSky(p, mirrored, sun), seen.rgb, seen.a);
}

fn bedAt(pixel: vec2i) -> vec3f {
  let inside = clamp(pixel, vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  let ndc = vec2f((f32(inside.x) + 0.5) / frame.screen.x * 2.0 - 1.0, 1.0 - (f32(inside.y) + 0.5) / frame.screen.y * 2.0);
  return unproject(ndc, textureLoad(sceneDepth, inside, 0));
}

fn bedFlatness(pixel: vec2i, up: vec3f) -> f32 {
  let here = bedAt(pixel);
  let facing = normalize(cross(bedAt(pixel + vec2i(1, 0)) - here, bedAt(pixel + vec2i(0, 1)) - here));
  return smoothstep(0.55, 0.85, abs(dot(facing, up)));
}

const GLOW_UNDER_WATER = 0.25;
const GLOW_HALO = 0.35;

fn glowAt(uv: vec2f) -> vec3f {
  let texel = 1.0 / vec2f(textureDimensions(glow));
  let core = textureSampleLevel(glow, lutSampler, uv, 0.0).rgb;
  let halo = textureSampleLevel(glow, lutSampler, uv + vec2f(texel.x * 3.0, 0.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv - vec2f(texel.x * 3.0, 0.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv + vec2f(0.0, texel.y * 3.0), 0.0).rgb
    + textureSampleLevel(glow, lutSampler, uv - vec2f(0.0, texel.y * 3.0), 0.0).rgb;
  return core + halo * 0.25 * GLOW_HALO;
}

fn mirroredGlow(p: vec3f, mirrored: vec3f) -> vec3f {
  let spot = onScreen(p + mirrored * length(frame.tree.xyz - p));
  return glowAt(spot.ndc * vec2f(0.5, -0.5) + 0.5) * spot.inside;
}

fn shadeWater(pixel: vec2i, p: vec3f, direction: vec3f, straight: vec3f, limit: f32, surface: f32, sun: vec3f) -> vec3f {
  let origin = frame.camera.xyz;
  let up = normalize(p);
  let downward = max(abs(dot(direction, up)), 0.05);
  let footprint = surface * 2.0 / (frame.screen.y * downward);
  let slope = waveSlope(p, up, frame.camera.w, footprint) + rippleSlope(p, up);
  let n = normalize(up - slope);
  let depthHere = (limit - surface) * downward;
  let shore = smoothstep(0.0, SHORE_SOFTNESS, depthHere);

  let bend = vec2f(dot(slope, tangentsOf(up).east), dot(slope, tangentsOf(up).north)) * REFRACTION_PIXELS * min(depthHere * 2.0, 1.0) * frame.screen.y / (720.0 * max(surface * 0.25, 1.0));
  let bentPixel = clamp(pixel + vec2i(bend), vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  let bentDepth = textureLoad(sceneDepth, bentPixel, 0);
  let bentNdc = vec2f((f32(bentPixel.x) + 0.5) / frame.screen.x * 2.0 - 1.0, 1.0 - (f32(bentPixel.y) + 0.5) / frame.screen.y * 2.0);
  let bentLimit = length(unproject(bentNdc, bentDepth) - origin);
  let submerged = bentDepth > 0.0 && bentLimit > surface;
  let seabed = select(straight, textureLoad(sceneColor, bentPixel, 0).rgb, submerged);
  let column = select(limit, bentLimit, submerged) - surface;
  let floorPoint = origin + direction * (surface + column);

  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let daylight = sunLight * max(dot(up, sun), 0.0) + skyAmbient(up, sun);
  let depth = column * downward;
  let ripples = caustics(floorPoint, up, frame.camera.w) * exp(-depth * 0.9) * smoothstep(0.02, 0.25, depth);
  let absorbed = exp(-column * WATER_ABSORPTION);
  let tint = mix(WATER_SHALLOW, WATER_DEEP, smoothstep(0.0, 2.5, depth));
  let body = seabed * (1.0 + ripples * 0.7) * absorbed + tint * daylight * (1.0 - absorbed);

  let facing = max(dot(-direction, n), 0.0);
  let fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  let mirrored = reflect(direction, n);
  let lifted = normalize(mirrored + up * max(0.02 - dot(mirrored, up), 0.0));
  let glint = pow(max(dot(lifted, sun), 0.0), 420.0) * sunLight * 22.0;
  let reflection = reflectedScene(p, lifted, sun) + glint + mirroredGlow(p, lifted);

  var water = mix(body, reflection, fresnel);
  if (depthHere < FOAM_DEPTH * 2.0) {
    let breakup = gradientNoise3(p * 3.1 + vec3f(frame.camera.w * 0.15), 87u) * 0.5 + 0.5;
    let lapping = 0.5 + 0.5 * sin(frame.camera.w * 1.1 - depthHere * 55.0 + breakup * 4.0);
    let edge = smoothstep(FOAM_DEPTH, 0.0, depthHere);
    let foam = edge * smoothstep(0.55, 0.9, lapping * 0.6 + breakup * 0.6 + edge * 0.35) * bedFlatness(pixel, up);
    water = mix(water, daylight * 0.85, foam * 0.8);
  }
  return mix(straight, water, shore);
}

fn isVoid(pixel: vec2i) -> bool {
  let inside = clamp(pixel, vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  return textureLoad(sceneColor, inside, 0).a < VOID_MARK_BELOW && textureLoad(sceneDepth, inside, 0) > 0.0;
}

fn voidAround(pixel: vec2i, pixels: f32) -> f32 {
  var covered = 0.0;
  for (var bearing = 0; bearing < HALO_BEARINGS; bearing++) {
    covered += select(0.0, 1.0, isVoid(pixel + vec2i(round(HALO_OFFSETS[bearing] * pixels))));
  }
  return min(1.0, 2.0 * covered / f32(HALO_BEARINGS));
}

fn pixelOf(clip: vec4f) -> vec2f {
  return (clip.xy / clip.w * vec2f(0.5, -0.5) + 0.5) * frame.screen.xy;
}

fn nearFigure(clip: vec2f) -> bool {
  let middle = frame.walker.xyz + normalize(frame.walker.xyz) * HALO_FIGURE_MIDDLE;
  let aside = normalize(cross(middle - frame.camera.xyz, frame.walker.xyz)) * HALO_FIGURE_REACH;
  let centre = frame.viewProjection * vec4f(middle, 1.0);
  let edge = frame.viewProjection * vec4f(middle + aside, 1.0);
  if (centre.w <= 0.0 || edge.w <= 0.0) {
    return false;
  }
  let spot = pixelOf(centre);
  return distance(clip, spot) < distance(pixelOf(edge), spot);
}

${UNDERWATER_WGSL}
${MIDNIGHT_WGSL}
fn underClouds() -> f32 {
  return 1.0 - smoothstep(PLANET_RADIUS + ${CLOUD_LAYER.bottom}.0, PLANET_RADIUS + ${CLOUD_LAYER.top}.0, length(frame.camera.xyz));
}

fn lavaHalo(clip: vec2f, behind: vec3f) -> vec3f {
  let pixel = vec2i(clip);
  if (!nearFigure(clip) || isVoid(pixel)) {
    return behind;
  }
  let scale = frame.screen.y / HALO_REFERENCE_HEIGHT;
  let rim = voidAround(pixel, max(1.0, HALO_RIM_PIXELS * scale));
  let glow = voidAround(pixel, max(1.0, HALO_GLOW_PIXELS * scale));
  let flow = 0.5 + 0.5 * sin((clip.y + 3.0 * sin(clip.x * HALO_FLOW_PER_PIXEL / scale)) * HALO_FLOW_PER_PIXEL / scale - frame.camera.w * HALO_FLOW_PER_SECOND);
  let lava = mix(HALO_EMBER, HALO_GOLD, 0.35 + 0.65 * flow);
  return mix(behind, lava * HALO_RIM_GAIN, rim) + lava * glow * HALO_GLOW_GAIN * (1.0 - rim);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  let size = frame.screen.xy;
  let ndc = vec2f(clip.x / size.x * 2.0 - 1.0, 1.0 - clip.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, pixel, 0);
  let sun = frame.sun.xyz;
  let lens = origin + direction * lensMetres(origin, direction);
  let inWater = length(lens) < SEA_RADIUS;

  var color = vec3f(0.0);
  var faint = vec3f(0.0);
  var limit = ${SKY.farthest.toFixed(1)};
  if (depth > 0.0) {
    color = textureLoad(sceneColor, pixel, 0).rgb;
    limit = min(length(unproject(ndc, depth) - origin), ${SKY.farthest.toFixed(1)});
    color = shadedByNeighbours(color, pixel, limit);
  } else {
    let planetHit = raySphere(origin + direction * entryMetres(origin, direction), direction, PLANET_RADIUS);
    let blocked = planetHit.x > 0.0 && planetHit.x < 1e8;
    if (!blocked && !inWater) {
      let far = farthestLight(origin, direction, sun, 1.0 - textureLoad(spaceLayer, pixel, 0).a, clip.xy);
      color = far.light;
      faint = far.faint;
    }
  }
  if (inWater) {
    if (isVoid(pixel)) {
      return vec4f(0.0);
    }
    color = shadeFromBelow(pixel, lens, direction, color, limit - lensMetres(origin, direction), sun);
    return vec4f(lavaHalo(clip.xy, color * waterline(lens)), 1.0);
  }
  let surface = seaLimit(origin, direction, limit);
  let submerged = surface < limit;
  if (submerged) {
    color = shadeWater(pixel, origin + direction * surface, direction, color, limit, surface, sun);
    limit = surface;
  }
  if (!submerged && isVoid(pixel)) {
    return vec4f(0.0);
  }
  let sky = skyAt(pixel, limit);
  let swimmer = textureLoad(spaceLayer, pixel, 0);
  let behindAir = swimmer * underClouds();
  color = color * (1.0 - behindAir.a) + behindAir.rgb;
  faint *= 1.0 - swimmer.a;
  if (depth <= 0.0) {
    color += faint * (1.0 - smoothstep(0.01, 0.12, dot(sky.light, vec3f(0.2126, 0.7152, 0.0722))));
  }
  color = color * sky.transmittance + sky.light + glowAt(vec2f(clip.xy) / size) * select(1.0, GLOW_UNDER_WATER, surface < ${SKY.farthest.toFixed(1)} && limit == surface);
  let beforeAir = swimmer - behindAir;
  color = color * (1.0 - beforeAir.a) + beforeAir.rgb;
  color = atMidnight(color, direction, limit, depth <= 0.0 && !submerged, submerged);
  color = lavaHalo(clip.xy, color * waterline(lens));
  return vec4f(color, 1.0);
}
`;
}
