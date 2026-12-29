/** @central Draws the golden mist over the still water of a planet whose recipe asks for it. The look is walked from the lens to whatever stands there, in steps that grow, and only where the walk passes low over water does it gather any mist; the low sun lights it from behind. */
import { GOLDEN_MIST, GOLDEN_MIST_WGSL, MIST_LOOK_WGSL, mistWalkWgsl, underCloudsWgsl } from '../../techniques/index.ts';
import { seaRadiusOf } from '../../world/planet.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { saltCoverWgsl } from '../../world/salt-land.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

export const GOLDEN_MIST_LOOK = { steps: 9, knots: 4, forward: 0.62, evenly: 0.3, sunShare: 1.7, skyShare: 0.8, ceiling: 12 } as const;

const L = GOLDEN_MIST_LOOK;

export function goldenMistWgsl(plan: PlanetPlan): string | undefined {
  if (!plan.recipe.goldenMist) return undefined;
  const water = f(seaRadiusOf(plan));
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${saltCoverWgsl(plan)}
${GOLDEN_MIST_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;
${MIST_LOOK_WGSL}
fn metresToShell(lens: vec3f, direction: vec3f, radius: f32) -> vec2f {
  let along = dot(lens, direction);
  let crossing = along * along - (dot(lens, lens) - radius * radius);
  let half = sqrt(max(crossing, 0.0));
  return select(vec2f(1.0, -1.0), vec2f(-along - half, half - along), crossing > 0.0);
}

@fragment
fn mistFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let look = mistLook(at.xy, 1e9);
  let lens = look.lens;
  let direction = look.direction;
  let sun = frame.sun.xyz;
  let up = normalize(lens);
  let golden = goldenHour(dot(up, sun));
  let ceiling = metresToShell(lens, direction, ${water} + ${f(L.ceiling)});
  let bed = metresToShell(lens, direction, ${water});
  let start = max(max(ceiling.x, 0.0), entryMetres(lens, direction));
  let ends = min(min(look.seen, ceiling.y), select(1e9, bed.x, bed.y > 0.0 && bed.x > 0.0));
  let gone = min(ends - start, ${f(GOLDEN_MIST.reach)});
  if (golden <= 0.0 || gone <= 0.0 || (bed.x < 0.0 && bed.y > 0.0)) {
    return vec4f(0.0);
  }
${mistWalkWgsl(L, { covers: 'saltOn(normalize(p))', thick: `golden * covered * mistOnWater(p, length(p) - ${water}, metres, frame.camera.w)`, shade: 'cloudShade(p)' })}  return vec4f(light, 1.0 - passed)${underCloudsWgsl(plan.recipe.shape.radius, plan.recipe.clouds)};
}
`;
}
