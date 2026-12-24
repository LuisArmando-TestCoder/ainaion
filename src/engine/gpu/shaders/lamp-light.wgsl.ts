/** @central Light thrown by lamps and fires, added over the finished view. Each light is a square that covers its sphere; every pixel in it finds the surface behind it from the scene's depth, lights it by distance and facing, looks a short way across the screen for whatever stands between the two, and adds the glow of the lit air. The being stays black. */
import { FLOATING_LANTERN_WGSL } from '../../world/floating-lanterns.ts';
import { LAMP_LIGHT_REACH as R } from '../../world/lamp-lights.ts';
import { SOLIDS, SOLIDS_EACH, type SolidSet } from '../../world/solid-set.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { SOLID_STRUCT_WGSL } from './solid-scatter.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LAMP_LIGHT_VERTICES = 4;

export function lampLightWgsl(seed: number, set: SolidSet): string {
  const kinds = Object.values(set);
  const lights = kinds.map(({ light, motion }) =>
    light ? `Light(${vec3(light.colour.map((channel) => channel * light.strength))}, ${f(light.height)}, ${f(light.reach)}, ${f(light.wavers)}, ${motion === 'float'})` : 'Light(vec3f(0.0), 0.0, 0.0, 0.0, false)');
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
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
  out.colour = light.colour * lit * seen;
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

@fragment
fn lampLightFragment(in: LightOut) -> @location(0) vec4f {
  let pixel = vec2i(in.clip.xy);
  let ndc = vec2f(in.clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - in.clip.y / frame.screen.y * 2.0);
  let direction = normalize(unproject(ndc, 0.0001) - frame.camera.xyz);
  let limit = metresTo(pixel, ndc);
  let p = frame.camera.xyz + direction * limit;
  let facet = cross(dpdx(p), dpdy(p));
  let scene = textureLoad(sceneColor, pixel, 0);
  if (limit < FAR && scene.a < VOID_MARK_BELOW) {
    return vec4f(0.0);
  }
  var light = in.colour * litAir(direction, limit, in.at, in.reach) * ${f(R.airShare)};
  let away = in.at - p;
  let metres = length(away);
  if (metres < in.reach) {
    let toLight = away / metres;
    let n = normalize(facet + direction * -1e-9);
    let facing = abs(dot(n, toLight)) * step(0.0, dot(n * sign(dot(n, -direction)), toLight));
    let near = metres / ${f(R.softenedMetres)};
    let reached = fading(metres, in.reach) / (1.0 + near * near) * mix(1.0, facing, ${f(R.faces)});
    let around = max(dot(skyAmbient(normalize(p), frame.sun.xyz), vec3f(0.2126, 0.7152, 0.0722)) * ${f(R.surfaceShare)}, ${f(R.leastAmbient)});
    let albedo = min(scene.rgb / around, vec3f(${f(R.palest)}));
    light += in.colour * albedo * reached * unshaded(p, toLight, metres, interleaved(in.clip.xy, frame.screen.z));
  }
  return vec4f(light * exp(-min(limit, distance(in.at, frame.camera.xyz)) * ${f(R.fogPerMetre)}), 0.0);
}
`;
}
