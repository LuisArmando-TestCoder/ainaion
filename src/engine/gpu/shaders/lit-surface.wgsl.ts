import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';

export const LIT_SURFACE_WGSL = `
${SUN_VISIBILITY_WGSL}
const GROUND_BOUNCE = vec3f(0.17, 0.14, 0.1);
fn litSurface(world: vec3f, n: vec3f, albedo: vec3f, occlusion: f32) -> vec3f {
  let view = normalize(frame.camera.xyz - world);
  let sun = frame.sun.xyz;
  let up = normalize(world);
  let shadow = sunVisibility(world + n * 0.02, sun, SHADOW_STEPS_NEAR);
  let sunLight = sunLightAt(world, sun, frame.sun.w) * shadow;
  let wrap = clamp((dot(n, sun) + 0.25) / 1.25, 0.0, 1.0);
  let bounced = GROUND_BOUNCE * sunLightAt(world, sun, frame.sun.w) * max(dot(up, sun), 0.0) * (0.5 - 0.5 * dot(n, up));
  let diffuse = albedo * (sunLight * wrap + (skyAmbient(up, sun) * (0.6 + 0.4 * dot(n, up)) + bounced) * occlusion);
  let rim = pow(1.0 - max(dot(n, view), 0.0), 4.0) * 0.08 * (sunLight + skyAmbient(up, sun));
  let gloss = pow(max(dot(n, normalize(sun + view)), 0.0), 40.0) * 0.1 * sunLight;
  return diffuse + rim + gloss;
}
`;
