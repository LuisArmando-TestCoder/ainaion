/** @central The look of the lines and lights a lesson draws in the world: the path of a stone, the stone itself and the light it is aimed at. They cover what is behind them, so they read over snow at noon as well as at night, and never get thinner than a few pixels, so a path around the whole planet is still a line from space. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { f } from './wgsl-values.ts';

export const TRACE_LOOK = { linePixels: 1.7, lightPixels: 6, light: 5, haloShare: 0.5, halo: 0.55 } as const;

export const TRACE_FLOATS = 12;
export const TRACE_VERTICES = 4;

export const traceWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${PIXEL_ANGLE_WGSL}
struct Trace {
  start: vec4f,
  end: vec4f,
  paint: vec4f,
}
@group(1) @binding(0) var<storage, read> traces: array<Trace>;

struct TraceOut {
  @builtin(position) clip: vec4f,
  @location(0) at: vec2f,
  @location(1) @interpolate(flat) paint: vec4f,
  @location(2) @interpolate(flat) isLight: u32,
}

@vertex
fn traceVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> TraceOut {
  let trace = traces[index];
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) * 2.0 - 1.0;
  let along = trace.end.xyz - trace.start.xyz;
  let isLight = dot(along, along) < 1e-8;
  let place = select(trace.start.xyz, trace.end.xyz, corner.y > 0.0);
  let toEye = frame.camera.xyz - place;
  let far = length(toEye);
  let facing = toEye / max(far, 1e-4);
  let least = far * pixelAngle() * select(${f(TRACE_LOOK.linePixels)}, ${f(TRACE_LOOK.lightPixels)}, isLight);
  let wide = max(trace.start.w, least);
  let across = normalize(cross(select(along, normalize(place), isLight), facing) + vec3f(1e-7, 0.0, 0.0));
  let over = select(vec3f(0.0), cross(facing, across) * corner.y * wide, isLight);
  var out: TraceOut;
  out.clip = frame.viewProjection * vec4f(place + across * corner.x * wide + over, 1.0);
  if (cutAway(trace.start.xyz)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.at = corner;
  out.paint = vec4f(trace.paint.rgb, trace.end.w);
  out.isLight = select(0u, 1u, isLight);
  return out;
}

@fragment
fn traceFragment(in: TraceOut) -> @location(0) vec4f {
  let light = in.paint.rgb * ${f(TRACE_LOOK.light)};
  if (in.isLight == 0u) {
    let cover = (1.0 - smoothstep(0.55, 1.0, abs(in.at.x))) * in.paint.a;
    return vec4f(light * cover, cover);
  }
  let away = length(in.at);
  let core = 1.0 - smoothstep(${f(TRACE_LOOK.haloShare - 0.1)}, ${f(TRACE_LOOK.haloShare)}, away);
  let halo = pow(max(1.0 - away, 0.0), 2.0) * ${f(TRACE_LOOK.halo)};
  let cover = max(core, halo) * in.paint.a;
  return vec4f(mix(light, vec3f(${f(TRACE_LOOK.light)}), core * 0.6) * cover, cover);
}
`;
