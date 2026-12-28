/** @central Fog with depth. The space in front of the lens is cut into columns and slices; each piece is lit by the sunlight that trees, stone, hills, clouds and bodies let through, so gaps become beams. A column is summed from the lens outward, and FOG_LOOKUP_WGSL reads what lies between the lens and any distance. FOG in fog-look.ts holds the measures. */
import { mistPhaseWgsl } from '../../techniques/index.ts';
import { IMPRESSION_REACH } from '../../world/impressionism.ts';
import { eveningSkyOn } from '../../world/evening-sky.ts';
import { VALLEY_LID_WGSL } from '../valley-mist.ts';
import { VALLEY_MIST } from './valley-mist-look.ts';
import { woodMistWgsl } from './wood-mist.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { FOG } from './fog-look.ts';
import { STANDING_SHADOW_WGSL } from './casters.wgsl.ts';
import { CLOUD_SHADE_WGSL } from './passing-shade.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';

export const FOG_LOOKUP_WGSL = `
struct Fog {
  light: vec3f,
  transmittance: f32,
}

fn fogWithin(uv: vec2f, metres: f32) -> Fog {
  let slice = sqrt(clamp(metres / ${f(FOG.reach)}, 0.0, 1.0)) * ${f(FOG.slices)};
  let deep = (slice - 0.5) / ${f(FOG.slices)};
  let aside = vec2f(${f(FOG.smoothsTexels / FOG.across)}, ${f(FOG.smoothsTexels / FOG.high)});
  let found = 0.25 * (textureSampleLevel(fogVolume, lutSampler, vec3f(uv + aside, deep), 0.0)
    + textureSampleLevel(fogVolume, lutSampler, vec3f(uv - aside, deep), 0.0)
    + textureSampleLevel(fogVolume, lutSampler, vec3f(uv + vec2f(aside.x, -aside.y), deep), 0.0)
    + textureSampleLevel(fogVolume, lutSampler, vec3f(uv + vec2f(-aside.x, aside.y), deep), 0.0));
  let fog = mix(vec4f(0.0, 0.0, 0.0, 1.0), found, clamp(slice, 0.0, 1.0));
  return Fog(fog.rgb, fog.a);
}
`;

const groveHazeWgsl = ({ recipe: { tallGroves }, seed }: PlanetPlan): string => (tallGroves ? `${declaredWgsl([tallGroves], seed)}
fn groveHaze(p: vec3f, height: f32, wooded: f32, elevation: f32) -> f32 {
  let low = smoothstep(${f(FOG.inGroves.highestSun)}, ${f(FOG.inGroves.fullBelow)}, elevation) * smoothstep(${f(FOG.lowestSun)}, 0.0, elevation);
  if (low * wooded <= 0.0) {
    return 0.0;
  }
  return ${f(FOG.inGroves.density)} * low * wooded * ${tallGroves.called}(normalize(p)) * exp(-height / ${f(FOG.inGroves.settlesWithin)});
}` : '');

export function fogWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
@group(1) @binding(0) var fogColumns: texture_storage_3d<rgba16float, write>;
@group(1) @binding(1) var valleyLids: texture_2d_array<f32>;
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${terrainFieldWgsl(plan)}
${STANDING_SHADOW_WGSL}
${CLOUD_SHADE_WGSL}
${eveningSkyOn(plan.recipe.shape.radius)}
${VALLEY_LID_WGSL}
${woodMistWgsl(plan)}
${groveHazeWgsl(plan)}
const FOG_SLICES = ${FOG.slices};

fn sliceMetres(slice: f32) -> f32 {
  let share = slice / ${f(FOG.slices)};
  return ${f(FOG.reach)} * share * share;
}

fn leavesPassed(origin: vec3f, direction: vec3f, near: f32, far: f32, offset: f32) -> f32 {
  var passed = 0.0;
  for (var tap = 0; tap < ${FOG.shadeTaps}; tap++) {
    passed += treeShade(origin + direction * mix(near, far, (f32(tap) + offset) / ${f(FOG.shadeTaps)}));
  }
  return passed / ${f(FOG.shadeTaps)};
}

fn woodedAt(p: vec3f, metres: f32) -> f32 {
  let near = 1.0 - smoothstep(${f(FOG.woodWithin * 0.5)}, ${f(FOG.woodWithin)}, metres);
  if (near <= 0.0) {
    return 0.0;
  }
  return near * (1.0 - openAround(p, ${f(FOG.woodSpread)}));
}

fn pooledAt(p: vec3f, metres: f32, billow: f32) -> f32 {
  let under = valleyLid(normalize(p)) - length(p) + PLANET_RADIUS + (billow - 1.0) * 3.0;
  return smoothstep(0.0, ${f(VALLEY_MIST.thickensOver)}, under) * mix(${f(VALLEY_MIST.leastNear)}, 1.0, smoothstep(${VALLEY_MIST.drawsBack.map(f).join(', ')}, metres));
}

@compute @workgroup_size(8, 8)
fn fillColumns(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(${f(FOG.across)}, ${f(FOG.high)});
  let lens = frame.camera.xyz;
  let direction = normalize(unproject(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0001) - lens);
  let entered = entryMetres(lens, direction);
  let origin = entryPoint(lens, direction);
  let sun = frame.sun.xyz;
  let up = normalize(origin);
  let elevation = dot(up, sun);
  let below = 1.0 - smoothstep(${f(FOG.thinsFrom)}, ${f(FOG.goneBy)}, length(origin) - PLANET_RADIUS);
  let lowSun = smoothstep(${f(FOG.highestSun)}, ${f(FOG.fullBelow)}, elevation) * smoothstep(${f(FOG.lowestSun)}, 0.0, elevation);
  let evening = eveningShare(lens, sun);
  let pooling = ${f(VALLEY_MIST.density)} * lowSun * (1.0 - smoothstep(${f(VALLEY_MIST.thinsFrom)}, ${f(VALLEY_MIST.goneBy)}, length(origin) - PLANET_RADIUS));
  let strength = (${f(FOG.density)} * lowSun * mix(1.0, ${f(VALLEY_MIST.evenShare)}, evening) + ${f(FOG.dayDensity)}) * below;
  let veil = frame.lightTint.w * below;
  let toward = dot(direction, sun);
  let phase = ${mistPhaseWgsl({ ...FOG, evenly: FOG.scatteredEvenly }, 'toward')};
  let skyward = normalize(direction - up * (dot(direction, up) - 0.12));
  let sky = mix(skyAmbient(up, sun) * ${f(FOG.skyShare)}, eveningSky(skyward, up, sun) * ${f(VALLEY_MIST.glow)}, evening);
  let offset = interleaved(vec2f(id.xy), 0.0);
  var light = vec3f(0.0);
  var transmittance = 1.0;
  for (var slice = 0; slice < FOG_SLICES; slice++) {
    let near = sliceMetres(f32(slice));
    let far = sliceMetres(f32(slice) + 1.0);
    let p = origin + direction * mix(near, far, offset);
    let height = max(length(p) - SEA_RADIUS, 0.0);
    let billow = 0.65 + 0.7 * gradientNoise3(p * 0.045 + frame.clouds.xyz * 6.0, 61u);
    let wooded = below * woodedAt(p, near);
    let pooled = select(0.0, pooling * pooledAt(origin + direction * 0.5 * (near + far), entered + near, billow), pooling > 0.0);
    let density = pooled * max(billow, 0.0) + (strength + ${f(FOG.woodDensity)} * wooded) * exp(-height / ${f(FOG.settlesWithin)}) * max(billow, 0.0)${plan.recipe.tallGroves ? ' + groveHaze(p, height, wooded, elevation) * max(billow, 0.0)' : ''} + woodMistAt(p, entered + near) + veil * exp(-height / ${f(IMPRESSION_REACH.settlesWithin)});
    let kept = exp(-density * (far - near));
    if (transmittance * (1.0 - kept) > 0.0002) {
      let leaves = leavesPassed(origin, direction, near, far, offset);
      let reached = select(0.0, leaves * cloudShade(p) * groundVisibility(p, sun, ${FOG.groundSteps}), elevation > ${f(FOG.lowestSun)} && leaves > 0.0);
      let tint = mix(frame.shadeTint.rgb, frame.lightTint.rgb, clamp(0.5 * reached + 0.5 * toward + (billow - 0.65) * ${f(IMPRESSION_REACH.airDab)}, 0.0, 1.0));
      let lit = (sunLightAt(p, sun, frame.sun.w) * (phase + ${f(FOG.woodSunShare)} * wooded) * reached + sky * mix(${f(FOG.skyUnderLeaves)}, 1.0, leaves)) * tint;
      light += lit * transmittance * (1.0 - kept);
      transmittance *= kept;
    }
    textureStore(fogColumns, vec3i(vec2i(id.xy), slice), vec4f(light, transmittance));
  }
}
`;
}
