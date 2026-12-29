/** @central How thick the clouds are at a point. The sky draws them and their shade falls on the ground from this one description. THIN_CLOUDS_WGSL walks a line of sight through them for a planet without a cloudscape. It reads cloudShape, cloudDetail and cloudSampler. */
import { IMPRESSION_REACH } from '../../world/impressionism.ts';
import { SKY } from './sea-surface.wgsl.ts';

export const CLOUD_LAYER = { bottom: 72, top: 92 } as const;

export const CLOUDS_WGSL = `
const CLOUD_BOTTOM = PLANET_RADIUS + ${CLOUD_LAYER.bottom}.0;
const CLOUD_TOP = PLANET_RADIUS + ${CLOUD_LAYER.top}.0;
const CLOUD_DENSITY = 1.1;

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
`;

export const THIN_CLOUDS_WGSL = `
fn cloudDab(p: vec3f) -> f32 {
  return (textureSampleLevel(cloudShape, cloudSampler, p * 0.013 + frame.clouds.xyz * 1.7, 0.0).g - 0.5) * ${IMPRESSION_REACH.cloudDab.toFixed(3)};
}

${CLOUDS_WGSL}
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
  let evening = eveningShare(origin, sun);
  for (var i = 0; i < ${SKY.cloudSteps}; i++) {
    let p = origin + direction * (start + (f32(i) + jitter) * stepLength);
    let density = cloudDensity(p);
    if (density > 0.0) {
      let reached = cloudLightMarch(p, sun);
      let sunlight = sunLightAt(p, sun, frame.sun.w) * reached;
      let powder = 1.0 - exp(-density * stepLength * 2.0);
      let lit = cloudLight(sunlight, phase * (0.3 + 0.7 * powder), skyAmbient(normalize(p), sun), reached + cloudDab(p), evening);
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
`;
