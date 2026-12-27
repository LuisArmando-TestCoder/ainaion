/** @central Draws the shade of the clouds: each pixel is one sun ray, and holds how much of the sun is left after it crossed the cloud layer. */
import { CLOUDS_WGSL } from './clouds.wgsl.ts';
import { cloudscapeShadeWgsl } from './cloudscape.wgsl.ts';
import { FRAME } from '../frame-layout.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { PASSING_SHADE } from './passing-shade-look.ts';
import { RAY_SPHERE_WGSL } from './ray-sphere.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

const { reach, pixels, steps, thickness } = PASSING_SHADE.clouds;

export const cloudShadeMapWgsl = ({ recipe: { shape, clouds } }: PlanetPlan): string => `
${FRAME.wgsl}
const PLANET_RADIUS = ${f(shape.radius)};
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var cloudShape: texture_3d<f32>;
@group(0) @binding(2) var cloudDetail: texture_3d<f32>;
@group(0) @binding(3) var cloudSampler: sampler;
${RAY_SPHERE_WGSL}
${clouds ? cloudscapeShadeWgsl(clouds, shape.radius) : CLOUDS_WGSL}
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let flat = (clip.xy / ${f(pixels)} * 2.0 - 1.0) * vec2f(${f(reach)}, ${f(-reach)});
  let origin = frame.sunRight.xyz * flat.x + frame.sunOver.xyz * flat.y;
  let enters = raySphere(origin, frame.sun.xyz, CLOUD_BOTTOM).y;
  let leaves = raySphere(origin, frame.sun.xyz, CLOUD_TOP).y;
  if (enters < -1e8 || leaves < -1e8) {
    return vec4f(1.0);
  }
  let stride = (leaves - enters) / ${f(steps)};
  var depth = 0.0;
  for (var i = 0; i < ${steps}; i++) {
    depth += cloudDensity(origin + frame.sun.xyz * (enters + (f32(i) + 0.5) * stride)) * stride;
  }
  return vec4f(exp(-depth * ${f(thickness)}));
}
`;
