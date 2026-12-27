/** @central Light thrown by lamps and fires, drawn as one square for each light that covers its sphere. First, before the air is laid over the scene, every pixel finds its surface from the scene's depth and brightens it by distance and facing, unless something close on the screen stands between; brightening multiplies what is there, so colours keep their hue and the being stays black. Then the glow of the lit air is added over the finished view. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FLOATING_LANTERN_WGSL } from '../../world/floating-lanterns.ts';
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { SOLIDS, SOLIDS_EACH, type SolidSet } from '../../world/solid-set.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { SOLID_STRUCT_WGSL } from './solid-scatter.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LAMP_LIGHT_VERTICES = 4;

export function lampLightWgsl(plan: PlanetPlan, set: SolidSet): string {
  const kinds = Object.values(set);
  const lights = kinds.map(({ light, motion }) =>
    light ? `Light(${vec3(light.colour.map((channel) => channel * light.strength))}, ${f(light.height)}, ${f(light.reach)}, ${f(light.wavers)}, ${motion === 'float'})` : 'Light(vec3f(0.0), 0.0, 0.0, 0.0, false)');
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${SOLID_STRUCT_WGSL}
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${VOID_MARK_WGSL}
${FLOATING_LANTERN_WGSL}
struct Light {
  colour: vec3f,
  height: f32,
  reach: f32,
  wavers: f32,
  floats: bool,
}

const LIGHTS = array<Light, ${kinds.length}>(${lights.join(', ')});
const FAR = 1e4;

@group(1) @binding(0) var<storage, read> solids: array<Solid, ${SOLIDS_EACH}>;
@group(2) @binding(0) var sceneDepth: texture_depth_2d;
@group(2) @binding(1) var sceneColor: texture_2d<f32>;

struct LightOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) at: vec3f,
  @location(1) @interpolate(flat) reach: f32,
  @location(2) @interpolate(flat) colour: vec3f,
}

fn coveringCorner(at: vec3f, reach: f32, corner: vec2f) -> vec4f {
  let toward = at - frame.camera.xyz;
  let metres = length(toward);
  if (metres < reach * 1.15) {
    return vec4f(corner, 0.5, 1.0);
  }
  let ahead = toward / metres;
  let basis = tangentBasis(ahead);
  let half = reach * metres / sqrt(metres * metres - reach * reach);
  let clip = frame.viewProjection * vec4f(at + (basis[0] * corner.x + basis[1] * corner.y) * half * 1.02, 1.0);
  return vec4f(clip.xy, clip.w * 0.5, clip.w);
}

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
    lit = mix(${f(R.dayGlow)}, 1.0, lit) * (1.0 + light.wavers * (sin(frame.camera.w * 11.0 + own * 30.0) * 0.6 + sin(frame.camera.w * 17.3 + own * 50.0) * 0.4));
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
  let paleness = frame.midnightDark.w * ${f(R.palesAtMidnight)};
  out.colour = mix(light.colour, vec3f(dot(light.colour, vec3f(0.2126, 0.7152, 0.0722))), paleness) * lit * seen;
  return out;
}

fn metresTo(pixel: vec2i, ndc: vec2f) -> f32 {
  let depth = textureLoad(sceneDepth, pixel, 0);
  return select(FAR, distance(unproject(ndc, max(depth, 1e-9)), frame.camera.xyz), depth > 0.0);
}

fn unshaded(p: vec3f, toLight: vec3f, metres: f32, jitter: f32) -> f32 {
  let reach = min(metres * 0.8, ${f(R.shadeMetres)});
  for (var i = 0; i < ${R.shadeSteps}; i++) {
    let probe = p + toLight * reach * (f32(i) + 0.4 + 0.6 * jitter) / ${f(R.shadeSteps)};
    let clip = frame.viewProjection * vec4f(probe, 1.0);
    let ndc = clip.xy / max(clip.w, 1e-6);
    if (clip.w <= 0.0 || any(abs(ndc) >= vec2f(1.0))) {
      return 1.0;
    }
    let pixel = vec2i((ndc * vec2f(0.5, -0.5) + 0.5) * frame.screen.xy);
    let behind = distance(probe, frame.camera.xyz) - metresTo(pixel, ndc);
    if (behind > 0.03 && behind < ${f(R.shadeThickness)}) {
      return mix(${f(R.shadeDarkest)}, 1.0, f32(i) / ${f(R.shadeSteps)});
    }
  }
  return 1.0;
}

fn fading(metres: f32, reach: f32) -> f32 {
  let share = clamp(metres / reach, 0.0, 1.0);
  let edge = 1.0 - share * share * share * share;
  return edge * edge;
}

fn litAir(direction: vec3f, limit: f32, at: vec3f, reach: f32) -> f32 {
  let along = dot(at - frame.camera.xyz, direction);
  let across = distance(at, frame.camera.xyz + direction * along);
  let softened = sqrt(across * across + 0.09);
  return (atan((limit - along) / softened) + atan(along / softened)) / softened * fading(across, reach);
}

struct Seen {
  direction: vec3f,
  limit: f32,
}

fn seenThrough(clip: vec4f) -> Seen {
  let ndc = vec2f(clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - clip.y / frame.screen.y * 2.0);
  return Seen(normalize(unproject(ndc, 0.0001) - frame.camera.xyz), metresTo(vec2i(clip.xy), ndc));
}

@fragment
fn surfaceFragment(in: LightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  let p = frame.camera.xyz + seen.direction * seen.limit;
  let facet = cross(dpdx(p), dpdy(p));
  let away = in.at - p;
  let metres = length(away);
  if (metres >= in.reach) {
    return vec4f(0.0);
  }
  let toLight = away / max(metres, 1e-3);
  let n = normalize(facet - seen.direction * 1e-9);
  let facing = max(dot(n * sign(dot(n, -seen.direction)), toLight), 0.0);
  let near = metres / ${f(R.softenedMetres)};
  let reached = fading(metres, in.reach) / (1.0 + near * near) * mix(1.0, facing, ${f(R.faces)}) * smoothstep(${f(R.glassWithin * 0.6)}, ${f(R.glassWithin)}, metres);
  let around = max(dot(skyAmbient(normalize(p), frame.sun.xyz), vec3f(0.2126, 0.7152, 0.0722)) * ${f(R.surfaceShare)}, ${f(R.leastAmbient)});
  return vec4f(min(in.colour * reached / around, vec3f(${f(R.brightest)})) * unshaded(p, toLight, metres, interleaved(in.clip.xy, frame.screen.z)), 0.0);
}

@fragment
fn airFragment(in: LightOut) -> @location(0) vec4f {
  let seen = seenThrough(in.clip);
  if (seen.limit < FAR && textureLoad(sceneColor, vec2i(in.clip.xy), 0).a < VOID_MARK_BELOW) {
    return vec4f(0.0);
  }
  let warmed = in.colour * mix(vec3f(1.0), ${vec3(R.emberTint)}, frame.ember.w);
  let kept = exp(-min(seen.limit, distance(in.at, frame.camera.xyz)) * ${f(R.fogPerMetre)});
  return vec4f(warmed * litAir(seen.direction, seen.limit, in.at, in.reach) * ${f(R.airShare)} * kept * (1.0 - ${f(R.clearsAtMidnight)} * frame.midnightDark.w), 0.0);
}
`;
}
