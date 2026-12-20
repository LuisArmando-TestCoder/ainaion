import { commonWgsl } from './common.wgsl.ts';

export const CLOUD_LAYER = { bottom: 40, top: 58 } as const;
export const SKY_DOWNSCALE = 2;
export const SKY = { atmosphereSteps: 16, nearAtmosphereSteps: 4, nearAtmosphereReach: 400, cloudSteps: 24, cloudLightSteps: 5, farthest: 60000 };

const SCREEN_WGSL = `
@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

fn unproject(ndc: vec2f, depth: f32) -> vec3f {
  let p = frame.inverseViewProjection * vec4f(ndc, depth, 1.0);
  return p.xyz / p.w;
}

`;

const LUT_BINDINGS_WGSL = `
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
@group(0) @binding(2) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(3) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(4) var lutSampler: sampler;
`;

const SEA_WGSL = `
fn seaLimit(origin: vec3f, direction: vec3f, limit: f32) -> f32 {
  let sea = raySphere(origin, direction, SEA_RADIUS);
  return select(limit, sea.x, length(origin) > SEA_RADIUS && sea.x > 0.0 && sea.x < min(limit, 1e8));
}
`;

export function skyWgsl(seed: number): string {
  return `
${commonWgsl(seed, 1)}
const CLOUD_BOTTOM = PLANET_RADIUS + ${CLOUD_LAYER.bottom}.0;
const CLOUD_TOP = PLANET_RADIUS + ${CLOUD_LAYER.top}.0;
const CLOUD_DENSITY = 1.1;
const SKY_GAIN = 3.2;
const STAR_GAIN = 1.0;

${LUT_BINDINGS_WGSL}
@group(0) @binding(5) var cloudShape: texture_3d<f32>;
@group(0) @binding(6) var cloudDetail: texture_3d<f32>;
@group(0) @binding(7) var cloudSampler: sampler;
${SCREEN_WGSL}
${SEA_WGSL}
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
      let sunlight = sunLightAt(p, sun, frame.sun.w) * cloudLightMarch(p, sun);
      let powder = 1.0 - exp(-density * stepLength * 2.0);
      let lit = sunlight * phase * (0.3 + 0.7 * powder) + skyAmbient(normalize(p), sun) * 1.4;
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
  limit = seaLimit(origin, direction, limit);
  let sun = frame.sun.xyz;
  let cell = vec2i(clip.xy) & vec2i(1);
  let jitter = f32(cell.x * 2 + (cell.x ^ cell.y)) * 0.25 + 0.125;
  let air = marchAtmosphere(origin, direction, limit, sun, 0.5);
  let clouds = marchClouds(origin, direction, limit, sun, jitter);
  return SkyOut(vec4f(air.light * clouds.transmittance + clouds.light, limit), vec4f(air.transmittance * clouds.transmittance, 1.0));
}
`;
}

export function compositeWgsl(seed: number): string {
  return `
${commonWgsl(seed, 1)}
const EXPOSURE = 0.42;
const STAR_GAIN = 1.0;
${LUT_BINDINGS_WGSL}
@group(0) @binding(5) var sceneColor: texture_2d<f32>;
@group(0) @binding(6) var skyLight: texture_2d<f32>;
@group(0) @binding(7) var skyTransmittance: texture_2d<f32>;
${SCREEN_WGSL}
${SEA_WGSL}
fn stars(direction: vec3f) -> vec3f {
  let cell = vec3i(floor(direction * 260.0));
  let h = hash3(cell, 99u);
  if ((h & 0xffu) > 3u) {
    return vec3f(0.0);
  }
  let brightness = f32((h >> 8u) & 0xffu) / 255.0;
  let tint = mix(vec3f(0.8, 0.85, 1.0), vec3f(1.0, 0.9, 0.75), f32((h >> 16u) & 0xffu) / 255.0);
  return tint * brightness * brightness * 0.9;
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

const WATER_ABSORPTION = vec3f(0.42, 0.11, 0.07);
const WATER_DEEP = vec3f(0.015, 0.09, 0.12);

fn waveNormal(p: vec3f, up: vec3f, seconds: f32) -> vec3f {
  let t = seconds * 0.35;
  let a = vec3f(gradientNoise3(p * 0.9 + vec3f(t, 0.0, t * 0.6), 81u), gradientNoise3(p * 0.9 + vec3f(0.0, t, -t), 82u), gradientNoise3(p * 0.9 + vec3f(-t, t * 0.4, 0.0), 83u));
  let b = vec3f(gradientNoise3(p * 3.1 - vec3f(t * 2.0), 84u), gradientNoise3(p * 3.1 + vec3f(t * 1.7), 85u), gradientNoise3(p * 3.1 + vec3f(0.0, t * 2.2, 0.0), 86u));
  let ripple = a * 0.07 + b * 0.025;
  return normalize(up + ripple - up * dot(ripple, up));
}

fn shadeWater(p: vec3f, direction: vec3f, seabed: vec3f, column: f32, sun: vec3f) -> vec3f {
  let up = normalize(p);
  let n = waveNormal(p, up, frame.camera.w);
  let facing = max(dot(-direction, n), 0.0);
  let fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let mirrored = reflect(direction, n);
  let reflection = skyAmbient(mirrored, sun) * 2.2 + pow(max(dot(mirrored, sun), 0.0), 350.0) * sunLight * 18.0;
  let absorbed = exp(-column * WATER_ABSORPTION);
  let scattered = WATER_DEEP * (sunLight * max(dot(up, sun), 0.0) + skyAmbient(up, sun));
  let body = seabed * absorbed + scattered * (1.0 - absorbed);
  let shallowness = column * max(abs(dot(direction, up)), 0.15);
  let foamNoise = gradientNoise3(p * 2.4 + vec3f(frame.camera.w * 0.2), 87u) * 0.5 + 0.5;
  let foam = smoothstep(0.22, 0.0, shallowness) * smoothstep(0.35, 0.75, foamNoise + 0.3 * sin(frame.camera.w * 1.3 - shallowness * 30.0));
  return mix(body, reflection, fresnel) + foam * (sunLight * max(dot(up, sun), 0.0) + skyAmbient(up, sun)) * 0.55;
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

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  let size = frame.screen.xy;
  let ndc = vec2f(clip.x / size.x * 2.0 - 1.0, 1.0 - clip.y / size.y * 2.0);
  let origin = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - origin);
  let depth = textureLoad(sceneDepth, pixel, 0);
  let sun = frame.sun.xyz;

  var color: vec3f;
  var limit = ${SKY.farthest.toFixed(1)};
  if (depth > 0.0) {
    color = textureLoad(sceneColor, pixel, 0).rgb;
    limit = min(length(unproject(ndc, depth) - origin), ${SKY.farthest.toFixed(1)});
  } else {
    let toSun = dot(direction, sun);
    let planetHit = raySphere(origin, direction, PLANET_RADIUS);
    let blocked = planetHit.x > 0.0 && planetHit.x < 1e8;
    let disk = select(smoothstep(0.99955, 0.9998, toSun) * 60.0 * frame.sun.w, 0.0, blocked);
    color = select(stars(direction) * STAR_GAIN, vec3f(0.0), blocked) + SUN_COLOR * disk;
    let moon = moonColor(origin, direction, sun);
    if (moon.w > 0.0 && !blocked) {
      color = moon.rgb;
    }
  }
  let surface = seaLimit(origin, direction, limit);
  if (surface < limit) {
    color = shadeWater(origin + direction * surface, direction, color, limit - surface, sun);
    limit = surface;
  }
  let sky = skyAt(pixel, limit);
  if (depth <= 0.0) {
    color *= 1.0 - smoothstep(0.01, 0.12, dot(sky.light, vec3f(0.2126, 0.7152, 0.0722)));
  }
  color = color * sky.transmittance + sky.light;
  return vec4f(tonemap(color * EXPOSURE) + grain(clip.xy, frame.screen.z), 1.0);
}
`;
}
