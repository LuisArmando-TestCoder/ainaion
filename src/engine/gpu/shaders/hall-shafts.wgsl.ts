/** @central The map of sunlight in the air of the great hall, looked at along the sun. All points on one line toward the sun leave through the same piece of glass, so one picture of every such line tells the haze its colour with a single look. Lines that end under the hall's ceiling lie in the first layer, those in the well of light in the second. SUN_SHAFTS in temple-light.wgsl.ts holds its size and how far the sun may turn before it is drawn anew. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SHAFT_MAP_FORMAT, SUN_SHAFTS, TEMPLE_LIGHT_WGSL } from './temple-light.wgsl.ts';
import { f } from './wgsl-values.ts';

export const sunShaftsWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
@group(1) @binding(1) var stained: texture_2d_array<f32>;
@group(1) @binding(2) var clean: sampler;
@group(1) @binding(7) var drawnShafts: texture_storage_2d_array<${SHAFT_MAP_FORMAT}, write>;
${TEMPLE_LIGHT_WGSL}
fn lightAlong(point: vec3f, sun: vec3f, least: vec3f, most: vec3f) -> vec3f {
  let steep = select(sun, vec3f(1e-5), abs(sun) < vec3f(1e-5));
  let toLeast = (least - point) / steep;
  let toMost = (most - point) / steep;
  let nearest = min(toLeast, toMost);
  let farthest = max(toLeast, toMost);
  let enters = max(nearest.x, max(nearest.y, nearest.z));
  let leaves = min(farthest.x, min(farthest.y, farthest.z));
  if (leaves <= enters) {
    return vec3f(0.0);
  }
  return windowBeyond(point + steep * (enters + leaves) * 0.5, sun, true).rgb;
}

@compute @workgroup_size(${SUN_SHAFTS.group}, ${SUN_SHAFTS.group})
fn drawShafts(@builtin(global_invocation_id) texel: vec3u) {
  let flat = ((vec2f(texel.xy) + 0.5) / ${f(SUN_SHAFTS.size)} * 2.0 - 1.0) * ${f(SUN_SHAFTS.reach)};
  let point = vec3f(0.0, ${f(SUN_SHAFTS.middle)}, 0.0) + sunShafts.right.xyz * flat.x + sunShafts.over.xyz * flat.y;
  let sun = sunShafts.sun.xyz;
  textureStore(drawnShafts, texel.xy, 0, vec4f(lightAlong(point, sun, vec3f(-HALL_HALF.x, 0.0, -HALL_HALF.z), HALL_HALF), 1.0));
  textureStore(drawnShafts, texel.xy, 1, vec4f(lightAlong(point, sun, vec3f(-WELL_HALF.x, HALL_HALF.y, -WELL_HALF.z), WELL_HALF), 1.0));
}
`;
