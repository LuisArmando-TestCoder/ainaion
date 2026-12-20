import { commonWgsl } from './common.wgsl.ts';

export const CLOUD_LAYER = { bottom: 40, top: 58 } as const;

export function compositeWgsl(seed: number): string {
  return `
${commonWgsl(seed, 1)}
const CLOUD_BOTTOM = PLANET_RADIUS + ${CLOUD_LAYER.bottom}.0;
const CLOUD_TOP = PLANET_RADIUS + ${CLOUD_LAYER.top}.0;
const EXPOSURE = 0.42;
const CLOUD_DENSITY = 1.1;
const SKY_GAIN = 3.2;
const ATMOSPHERE_STEPS = 16;
const STAR_GAIN = 1.0;

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sceneColor: texture_2d<f32>;
@group(0) @binding(2) var sceneDepth: texture_depth_2d;
@group(0) @binding(3) var cloudShape: texture_3d<f32>;
@group(0) @binding(4) var cloudDetail: texture_3d<f32>;
@group(0) @binding(5) var cloudSampler: sampler;
@group(0) @binding(6) var transmittanceLut: texture_2d<f32>;
@group(0) @binding(7) var multiScatteringLut: texture_2d<f32>;
@group(0) @binding(8) var lutSampler: sampler;

@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}

fn unproject(ndc: vec2f, depth: f32) -> vec3f {
  let p = frame.inverseViewProjection * vec4f(ndc, depth, 1.0);
  return p.xyz / p.w;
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
  let stepLength = max(exit, 0.0) / 5.0;
  var depth = 0.0;
  for (var i = 0; i < 5; i++) {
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
  let steps = 24;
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
  let steps = ATMOSPHERE_STEPS;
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
  var limit = 1e9;
  if (depth > 0.0) {
    color = textureLoad(sceneColor, pixel, 0).rgb;
    limit = length(unproject(ndc, depth) - origin);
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
  let jitter = f32(hash3(vec3i(pixel, 0), 7u) & 0xffffu) / 65535.0;
  let air = marchAtmosphere(origin, direction, limit, sun, jitter);
  if (depth <= 0.0) {
    let skyLuminance = dot(air.light, vec3f(0.2126, 0.7152, 0.0722));
    color = mix(color, color * (1.0 - smoothstep(0.01, 0.12, skyLuminance)), 1.0);
  }
  color = color * air.transmittance + air.light;
  let clouds = marchClouds(origin, direction, limit, sun, jitter);
  color = color * clouds.transmittance + clouds.light;
  return vec4f(tonemap(color * EXPOSURE) + grain(clip.xy, frame.screen.z), 1.0);
}
`;
}
