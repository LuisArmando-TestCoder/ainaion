/** @central The daylight that reaches the great hall, worked out once for every picture instead of once for every point inside: how much sun stands over the roof, past mountains, trees, bodies and clouds, and how bright the sky is that each wall of windows faces. temple-light.wgsl.ts carries it on through the glass. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { HALL_DAY_WGSL, HALL_LIGHT } from './temple-light.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

const OVER_THE_ROOF = 21;

export function hallDayWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${ROCK_PLACEMENT_WGSL}
${HALL_DAY_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@group(1) @binding(1) var<storage, read_write> day: HallDay;

@compute @workgroup_size(1)
fn hallDaylight() {
  let sun = frame.sun.xyz;
  let ground = works[0].foot.xyz;
  let up = normalize(ground);
  let above = ground + up * ${f(OVER_THE_ROOF)};
  let open = sunLightAt(above, sun, frame.sun.w) * sunVisibility(above, sun, SHADOW_STEPS_NEAR) * smoothstep(-0.03, 0.03, dot(sun, up));
  let front = rockTurned(works[0], vec3f(1.0, 0.0, 0.0));
  let side = rockTurned(works[0], vec3f(0.0, 0.0, 1.0));
  let walls = array<vec3f, 4>(front, -front, side, -side);
  day.open = vec4f(open, 0.0);
  for (var wall = 0; wall < 4; wall++) {
    day.sky[wall] = vec4f(skyFacing(walls[wall], up, sun) + open * max(dot(walls[wall], sun), 0.0) * ${f(HALL_LIGHT.windowSun)}, 0.0);
  }
  day.sky[4] = vec4f(skyFacing(up, up, sun) + open * ${f(HALL_LIGHT.windowSun * 0.5)}, 0.0);
}
`;
}
