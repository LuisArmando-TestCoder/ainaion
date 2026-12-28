/** @central The sea mist of a planet that has a misty coast. It lies as one bank with a rolling top over that land and the water beside it, and comes and goes with mistOn: on a clear day only thin pools are left. The fog adds it to its own, so the sun, the clouds, the crowns and the hills shade it as they shade everything else, and whoever climbs over its top looks down on a white sea. */
import { mistPhaseWgsl, underCloudsWgsl } from '../../techniques/index.ts';
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { saltCoverWgsl } from '../../world/salt-land.ts';
import { seaRadiusOf } from '../../world/planet.ts';
import { HABITATS, MIST_BANK } from '../../world/woodland/index.ts';
import { f } from './wgsl-values.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const WOOD_MIST = { edge: [-30, 25], drawsBack: [3, 34], leastNear: 0.25, thicker: 2, steps: 7, knots: 4, fineUntil: 140, reach: 420, forward: 0.6, evenly: 0.25, sunShare: 1.4, skyShare: 0.9 } as const;

const NO_MIST = 'fn woodMistAt(p: vec3f, metres: f32) -> f32 { return 0.0; }';

const countryWgsl = (salt: number, seed: number): string => `gradientNoise3(p / ${f(HABITATS.metres)}, ${seed + salt}u) * ${f(HABITATS.metres * HABITATS.steep)}`;

export function inlandWgsl(seed: number): string {
  const [forest, valley] = HABITATS.salts;
  return `
fn metresInland(p: vec3f) -> f32 {
  return max(${countryWgsl(forest, seed)} - ${f(HABITATS.forestFrom)}, ${countryWgsl(valley, seed)});
}
`;
}

const hasMist = ({ recipe: { biomes = {} } }: PlanetPlan): boolean => 'misty coast' in biomes;

export function woodMistWgsl(plan: PlanetPlan): string {
  if (!hasMist(plan)) return NO_MIST;
  return `
${inlandWgsl(plan.seed)}
fn mistCoast(p: vec3f) -> f32 {
  return 1.0 - smoothstep(${WOOD_MIST.edge.map(f).join(', ')}, metresInland(p));
}

fn mistTop() -> f32 {
  return frame.woodMist.y + frame.woodMist.z + frame.woodMist.w;
}

fn mistLying(p: vec3f, metres: f32, coast: f32) -> f32 {
  let height = length(p) - ${f(seaRadiusOf(plan))};
  let bank = frame.woodMist;
  if (coast * bank.x <= 0.0 || height > mistTop()) {
    return 0.0;
  }
  var rolling = bank.y + bank.z * gradientNoise3(p / ${f(MIST_BANK.across)} + frame.clouds.xyz * 3.0, 62u);
  if (metres < ${f(WOOD_MIST.fineUntil)}) {
    rolling += 0.4 * bank.z * gradientNoise3(p * 3.0 / ${f(MIST_BANK.across)}, 63u) * (1.0 - metres / ${f(WOOD_MIST.fineUntil)});
  }
  return ${f(WOOD_MIST.thicker)} * bank.x * coast * smoothstep(-bank.w, bank.w, rolling - height) * mix(${f(WOOD_MIST.leastNear)}, 1.0, smoothstep(${WOOD_MIST.drawsBack.map(f).join(', ')}, metres));
}

fn woodMistAt(p: vec3f, metres: f32) -> f32 {
  return mistLying(p, metres, mistCoast(p));
}
`;
}

export function woodMistPassWgsl(plan: PlanetPlan): string | undefined {
  if (!hasMist(plan)) return undefined;
  const { woodsOpen } = plan.recipe;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${woodMistWgsl(plan)}
${declaredWgsl(woodsOpen ? [woodsOpen] : [], plan.seed)}
${saltCoverWgsl(plan, woodsOpen ? [woodsOpen] : [])}

fn openCoast(p: vec3f) -> f32 {
  let coast = mistCoast(p);
  if (coast <= 0.0) {
    return 0.0;
  }
  return coast * (1.0 - saltOn(normalize(p)));
}

fn openTo(p: vec3f) -> f32 {
  return ${woodsOpen ? `${woodsOpen.called}(normalize(p))` : '1.0'};
}

@group(1) @binding(0) var sceneDepth: texture_depth_2d;

@fragment
fn mistFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let ndc = vec2f(at.x / frame.screen.x * 2.0 - 1.0, 1.0 - at.y / frame.screen.y * 2.0);
  let lens = frame.camera.xyz;
  let direction = normalize(unproject(ndc, 0.0001) - lens);
  let depth = textureLoad(sceneDepth, vec2i(at.xy), 0);
  let seen = select(${f(WOOD_MIST.reach)}, dot(unproject(ndc, depth) - lens, direction), depth > 0.0);
  let top = ${f(seaRadiusOf(plan))} + mistTop();
  let along = dot(lens, direction);
  let outside = dot(lens, lens) - top * top;
  let crossing = along * along - outside;
  if (crossing <= 0.0 || (outside > 0.0 && along > 0.0)) {
    return vec4f(0.0);
  }
  let start = max(max(entryMetres(lens, direction), 0.0), select(0.0, -along - sqrt(crossing), outside > 0.0));
  let gone = min(min(seen, sqrt(crossing) - along) - start, ${f(WOOD_MIST.reach)});
  if (gone <= 0.0) {
    return vec4f(0.0);
  }
  var coasts: array<f32, ${WOOD_MIST.knots}>;
  var most = 0.0;
  for (var knot = 0; knot < ${WOOD_MIST.knots}; knot++) {
    let p = lens + direction * (start + gone * f32(knot) / ${f(WOOD_MIST.knots - 1)});
    coasts[knot] = openCoast(p);
    most = max(most, coasts[knot] * openTo(p));
  }
  if (most <= 0.0) {
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(lens);
  let toward = dot(direction, sun);
  let phase = ${mistPhaseWgsl(WOOD_MIST, 'toward')};
  let sky = skyAmbient(up, sun) * ${f(WOOD_MIST.skyShare)} * frame.shadeTint.rgb;
  let sunLight = sunLightAt(lens, sun, frame.sun.w) * phase * frame.lightTint.rgb;
  let offset = interleaved(at.xy, frame.screen.z % 64.0);
  var light = vec3f(0.0);
  var passed = 1.0;
  var before = 0.0;
  for (var step = 0; step < ${WOOD_MIST.steps}; step++) {
    let share = (f32(step) + 1.0) / ${f(WOOD_MIST.steps)};
    let after = gone * share * share;
    let metres = start + mix(before, after, offset);
    let p = lens + direction * metres;
    let place = (metres - start) / gone * ${f(WOOD_MIST.knots - 1)};
    let knot = min(i32(place), ${WOOD_MIST.knots - 2});
    let density = mistLying(p, metres, openTo(p) * mix(coasts[knot], coasts[knot + 1], place - f32(knot)));
    let kept = exp(-density * (after - before));
    if (kept < 0.9999) {
      light += (sky + sunLight * treeShade(p) * cloudShade(p)) * passed * (1.0 - kept);
      passed *= kept;
    }
    before = after;
  }
  return vec4f(light, 1.0 - passed)${underCloudsWgsl(plan.recipe.shape.radius, plan.recipe.clouds)};
}
`;
}
