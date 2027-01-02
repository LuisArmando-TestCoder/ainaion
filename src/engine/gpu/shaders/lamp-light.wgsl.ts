/** @central Light thrown by lamps and fires, drawn as one square for each light that covers its sphere. First, before the air is laid over the scene, every pixel finds its surface from the scene's depth and brightens it by distance and facing, unless something close on the screen stands between; brightening multiplies what is there, so colours keep their hue and the being stays black. Then the glow of the lit air is added over the finished view. */
import { LIGHT_BEATS } from '../../mappings/fire/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FLOATING_LANTERN_WGSL } from '../../world/floating-lanterns.ts';
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { LIT_WINDOWS_WGSL } from '../../techniques/index.ts';
import { SOLIDS, SOLIDS_EACH, type SolidSet } from '../../world/solid-set.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { SOLID_STRUCT_WGSL } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { THROWN_LIGHT_WGSL } from './thrown-light.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LAMP_LIGHT_VERTICES = 4;

const ofSolidsWgsl = (set: SolidSet): string => {
  const kinds = Object.values(set);
  const lights = kinds.map(({ light, motion }) =>
    light ? `Light(${vec3(light.colour.map((channel) => channel * light.strength))}, ${f(light.height)}, ${f(light.reach)}, ${f(light.wavers)}, ${motion === 'float'})` : 'Light(vec3f(0.0), 0.0, 0.0, 0.0, false)');
  return `
${SOLID_STRUCT_WGSL}
${FLOATING_LANTERN_WGSL}
struct Light {
  colour: vec3f,
  height: f32,
  reach: f32,
  wavers: f32,
  floats: bool,
}

const LIGHTS = array<Light, ${kinds.length}>(${lights.join(', ')});
@group(1) @binding(0) var<storage, read> solids: array<Solid, ${SOLIDS_EACH}>;
@vertex
fn lampLightVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> LightOut {
  let solid = solids[instance];
  let light = LIGHTS[u32(solid.root.w)];
  let up = solid.up.xyz;
  let own = solid.up.w;
  let sunHeight = dot(frame.sun.xyz, up);
  let basis = tangentBasis(up);
  var at = solid.root.xyz + up * light.height * solid.look.z;
  var lit = 1.0 - smoothstep(${f(SOLIDS.fullGlowBelowSun)}, ${f(SOLIDS.glowsBelowSun)}, sunHeight);
  if (light.floats) {
    let pose = floatingLanternPose(sunHeight, frame.camera.w, own);
    lit = pose.lit;
    at += basis[0] * pose.offset.x + up * pose.offset.y + basis[1] * pose.offset.z;
  } else if (light.wavers > 0.0) {
    lit = mix(${f(R.dayGlow)}, 1.0, lit) * (1.0 + light.wavers * (sin(frame.camera.w * ${f(LIGHT_BEATS.quick)} + own * 30.0) * 0.6 + sin(frame.camera.w * ${f(LIGHT_BEATS.slow)} + own * 50.0) * 0.4));
  }
  let metres = distance(at, frame.camera.xyz);
  let seen = 1.0 - smoothstep(${f(R.seenWithin * (1 - R.fadesOver))}, ${f(R.seenWithin)}, metres);
  var out: LightOut;
  out.clip = coveringCorner(at, light.reach, vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0);
  if (lit * seen < 0.004 || cutAway(at)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.at = at;
  out.reach = light.reach;
  out.colour = light.colour * lit * seen;
  return out;
}

`;
};

const STANDING_WGSL = `
${LIT_WINDOWS_WGSL}
struct StandingLight {
  at: vec4f,
  colour: vec4f,
}

@group(1) @binding(0) var<storage, read> lights: array<StandingLight>;

@vertex
fn lampLightVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> LightOut {
  let light = lights[instance];
  let lit = lampsKindled(dot(frame.sun.xyz, normalize(light.at.xyz)));
  var out: LightOut;
  out.clip = coveringCorner(light.at.xyz, light.at.w, vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0);
  if (lit < 0.004 || cutAway(light.at.xyz)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.at = light.at.xyz;
  out.reach = light.at.w;
  out.colour = light.colour.rgb * lit;
  out.down = light.colour.a;
  return out;
}

`;

const litByWgsl = (plan: PlanetPlan, source: string): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${VOID_MARK_WGSL}
@group(2) @binding(0) var sceneDepth: texture_depth_2d;
@group(2) @binding(1) var sceneColor: texture_2d<f32>;

struct LightOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) at: vec3f,
  @location(1) @interpolate(flat) reach: f32,
  @location(2) @interpolate(flat) colour: vec3f,
  @location(3) @interpolate(flat) down: f32,
}

${THROWN_LIGHT_WGSL}
${source}
@fragment
fn surfaceFragment(in: LightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  let p = frame.camera.xyz + seen.direction * seen.limit;
  let facet = cross(dpdx(p), dpdy(p));
  let around = dot(skyAmbient(normalize(p), frame.sun.xyz), vec3f(0.2126, 0.7152, 0.0722)) * ${f(R.surfaceShare)};
  let glass = smoothstep(${f(R.glassWithin * 0.6)}, ${f(R.glassWithin)}, distance(in.at, p));
  let cone = mix(1.0, smoothstep(0.15, 0.75, dot(normalize(in.at - p), normalize(in.at))), in.down);
  let lit = surfaceLit(seen, p, facet, in.at, in.reach, 0.0, interleaved(in.clip.xy, frame.screen.z));
  return vec4f(brightened(in.colour * glass * cone * lit, around), 0.0);
}

@fragment
fn airFragment(in: LightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  if (seen.limit < FAR && textureLoad(sceneColor, vec2i(in.clip.xy), 0).a < VOID_MARK_BELOW) {
    return vec4f(0.0);
  }
  let warmed = in.colour * mix(vec3f(1.0), ${vec3(R.emberTint)}, frame.ember.w);
  let kept = exp(-min(seen.limit, distance(in.at, frame.camera.xyz)) * ${f(R.fogPerMetre)});
  return vec4f(warmed * litAir(seen.direction, seen.limit, in.at, in.reach) * ${f(R.airShare)} * kept, 0.0);
}
`;

export const lampLightWgsl = (plan: PlanetPlan, set: SolidSet): string => litByWgsl(plan, ofSolidsWgsl(set));

export const standingLightWgsl = (plan: PlanetPlan): string => litByWgsl(plan, STANDING_WGSL);
