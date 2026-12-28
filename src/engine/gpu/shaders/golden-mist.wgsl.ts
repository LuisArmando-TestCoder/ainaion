/** @central Draws the golden mist over the still water of a planet whose recipe asks for it. The look is walked from the lens to whatever stands there, in steps that grow, and only where the walk passes low over water does it gather any mist; the low sun lights it from behind. */
import { GOLDEN_MIST, GOLDEN_MIST_WGSL, mistPhaseWgsl, underCloudsWgsl } from '../../techniques/index.ts';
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

fn metresToShell(lens: vec3f, direction: vec3f, radius: f32) -> vec2f {
  let along = dot(lens, direction);
  let crossing = along * along - (dot(lens, lens) - radius * radius);
  let half = sqrt(max(crossing, 0.0));
  return select(vec2f(1.0, -1.0), vec2f(-along - half, half - along), crossing > 0.0);
}

@fragment
fn mistFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let ndc = vec2f(at.x / frame.screen.x * 2.0 - 1.0, 1.0 - at.y / frame.screen.y * 2.0);
  let lens = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - lens);
  let sun = frame.sun.xyz;
  let up = normalize(lens);
  let golden = goldenHour(dot(up, sun));
  let ceiling = metresToShell(lens, direction, ${water} + ${f(L.ceiling)});
  let bed = metresToShell(lens, direction, ${water});
  let depth = textureLoad(sceneDepth, vec2i(at.xy), 0);
  let seen = select(1e9, dot(unproject(ndc, depth) - lens, direction), depth > 0.0);
  let start = max(max(ceiling.x, 0.0), entryMetres(lens, direction));
  let ends = min(min(seen, ceiling.y), select(1e9, bed.x, bed.y > 0.0 && bed.x > 0.0));
  let gone = min(ends - start, ${f(GOLDEN_MIST.reach)});
  if (golden <= 0.0 || gone <= 0.0) {
    return vec4f(0.0);
  }
  var lakes: array<f32, ${L.knots}>;
  var most = 0.0;
  for (var knot = 0; knot < ${L.knots}; knot++) {
    lakes[knot] = saltOn(normalize(lens + direction * (start + gone * f32(knot) / ${f(L.knots - 1)})));
    most = max(most, lakes[knot]);
  }
  if (most <= 0.0) {
    return vec4f(0.0);
  }
  let phase = ${mistPhaseWgsl(L, 'dot(direction, sun)')};
  let sky = skyAmbient(up, sun) * ${f(L.skyShare)} * frame.shadeTint.rgb;
  let sunLight = sunLightAt(lens, sun, frame.sun.w) * phase * frame.lightTint.rgb;
  let offset = interleaved(at.xy, frame.screen.z % 64.0);
  var light = vec3f(0.0);
  var passed = 1.0;
  var before = 0.0;
  for (var step = 0; step < ${L.steps}; step++) {
    let share = (f32(step) + 1.0) / ${f(L.steps)};
    let after = gone * share * share;
    let metres = start + mix(before, after, offset);
    let p = lens + direction * metres;
    let place = (metres - start) / gone * ${f(L.knots - 1)};
    let knot = min(i32(place), ${L.knots - 2});
    let lake = mix(lakes[knot], lakes[knot + 1], place - f32(knot));
    let kept = exp(-golden * lake * mistOnWater(p, length(p) - ${water}, metres, frame.camera.w) * (after - before));
    if (kept < 0.9999) {
      light += (sky + sunLight * cloudShade(p)) * passed * (1.0 - kept);
      passed *= kept;
    }
    before = after;
  }
  return vec4f(light, 1.0 - passed)${underCloudsWgsl(plan.recipe.shape.radius, plan.recipe.clouds)};
}
`;
}
