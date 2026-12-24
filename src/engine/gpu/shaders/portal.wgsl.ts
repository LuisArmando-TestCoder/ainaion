/** @central A portal's arch: its lines of light, and the window onto the view beyond. The window brings the mark of the being's blackness with it, so the golden outline follows the being through. */
import { PORTAL } from '../../world/portal.ts';
import { FRAME } from '../frame-layout.ts';

export const PORTAL_SLOTS = 16;
export const PORTAL_FLOATS = 16;

const f = (value: number): string => value.toFixed(3);

export const PORTAL_WGSL = `
${FRAME.wgsl}

struct PortalFrame {
  origin: vec4f,
  right: vec4f,
  up: vec4f,
  normal: vec4f,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> portals: array<PortalFrame, ${PORTAL_SLOTS}>;
@group(0) @binding(2) var beyond: texture_2d<f32>;
@group(0) @binding(3) var beyondSampler: sampler;

const RIM = ${f(PORTAL.rim)};
const LINE_CORE = vec3f(0.7, 3.4, 11.0);
const LINE_GLOW = vec3f(0.05, 0.32, 1.0);

struct PortalOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) which: u32,
}

struct ArchLight {
  light: vec3f,
  isWindow: bool,
}

@vertex
fn portalVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> PortalOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let portal = portals[which];
  let local = corners[vertex] * (halfOf(portal) + vec2f(RIM * 1.5 * grandnessOf(portal))) * (1.5 - 0.5 * portal.right.w);
  let world = portal.origin.xyz + portal.right.xyz * local.x + portal.up.xyz * local.y;
  return PortalOut(frame.viewProjection * vec4f(world, 1.0), local, which);
}

fn halfOf(portal: PortalFrame) -> vec2f {
  return vec2f(portal.normal.w, portal.up.w);
}

fn grandnessOf(portal: PortalFrame) -> f32 {
  return sqrt(portal.up.w / ${f(PORTAL.height / 2)});
}

fn archDistance(p: vec2f, half: vec2f) -> f32 {
  let shoulder = half.y - half.x;
  if (p.y > shoulder) {
    return length(p - vec2f(0.0, shoulder)) - half.x;
  }
  return max(abs(p.x) - half.x, -half.y - p.y);
}

fn lightLine(away: f32, at: f32, width: f32, pixel: f32) -> f32 {
  let drawn = max(width, pixel);
  return (1.0 - smoothstep(drawn * 0.5, drawn * 0.5 + pixel, abs(away - at))) * sqrt(width / drawn);
}

fn archLight(in: PortalOut) -> ArchLight {
  let portal = portals[in.which];
  let openness = portal.right.w;
  let spread = vec2f(smoothstep(0.15, 1.0, openness), smoothstep(0.0, 0.6, openness)) + vec2f(0.004);
  let away = archDistance(in.local / spread, halfOf(portal)) * min(spread.x, spread.y);
  let pixel = length(fwidth(in.local));
  let grandness = grandnessOf(portal);
  let reach = RIM * 1.5 * grandness;
  let shimmer = (0.88 + 0.12 * sin(frame.camera.w * 2.3 + in.local.y * 5.0 + in.local.x * 3.0)) * smoothstep(0.0, 0.2, openness);
  let core = lightLine(away, 0.0, ${f(PORTAL.line)} * grandness, pixel) + 0.45 * lightLine(away, ${f(PORTAL.outerLineAt)} * grandness, ${f(PORTAL.outerLine)} * grandness, pixel);
  let faded = max(1.0 - abs(away) / reach, 0.0);
  let light = (LINE_CORE * core + LINE_GLOW * faded * faded * faded * 0.55) * shimmer * step(portal.origin.w, 1.5);
  return ArchLight(light, away < 0.0 && portal.origin.w > 0.5);
}

@fragment
fn lineFragment(in: PortalOut) -> @location(0) vec4f {
  let arch = archLight(in);
  if (arch.isWindow) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(arch.light, 0.0);
}

@fragment
fn windowFragment(in: PortalOut) -> @location(0) vec4f {
  let arch = archLight(in);
  if (!arch.isWindow) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let seen = textureSampleLevel(beyond, beyondSampler, in.clip.xy / frame.screen.xy, 0.0);
  return vec4f(seen.rgb + arch.light, seen.a);
}
`;
