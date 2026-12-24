/** @central How thick the clouds are at a point. The sky draws them and their shade falls on the ground from this one description. It reads cloudShape, cloudDetail and cloudSampler. */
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
