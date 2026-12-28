/** @central The one place where a cloud gets its colours, for every planet and every kind of cloud. The side the sun reaches takes the light of the sun, the side it misses takes the whole light of the sky, so shade is blue and never grey; then the hue of the hour is laid over the lit side and its complement over the shaded side, as impressionism.ts picks them. Whoever draws a cloud only says how much of the sun arrives and how much of a spot is touched by it. tests/cloud-light.test.ts fails when a shader colours a cloud by itself. */
import { EVENING_SKY } from '../../world/evening-sky.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CLOUD_LIGHT = { skyGain: 1.4 } as const;

export const CLOUD_LIGHT_WGSL = `
fn painted(touched: f32) -> vec3f {
  return mix(frame.shadeTint.rgb, frame.lightTint.rgb, clamp(touched, 0.0, 1.0));
}

fn cloudLight(sunlight: vec3f, sunShare: f32, skylight: vec3f, touched: f32, evening: f32) -> vec3f {
  let sunPaint = mix(vec3f(1.0), ${vec3(EVENING_SKY.cloudSun)}, evening);
  let shadePaint = mix(vec3f(1.0), ${vec3(EVENING_SKY.cloudShade)}, evening);
  return (sunlight * sunPaint * sunShare + skylight * shadePaint * ${f(CLOUD_LIGHT.skyGain)}) * painted(touched);
}
`;
