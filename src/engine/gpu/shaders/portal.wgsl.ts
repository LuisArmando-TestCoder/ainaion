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

const HALF = vec2f(${f(PORTAL.width / 2)}, ${f(PORTAL.height / 2)});
const RIM = ${f(PORTAL.rim)};
const RIM_HOT = vec3f(6.0, 4.6, 2.1);
const RIM_WARM = vec3f(3.0, 1.0, 0.09);

struct PortalOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) which: u32,
}

@vertex
fn portalVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> PortalOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let portal = portals[which];
  let local = corners[vertex] * (HALF + vec2f(RIM * 1.5)) * (1.5 - 0.5 * portal.right.w);
  let world = portal.origin.xyz + portal.right.xyz * local.x + portal.up.xyz * local.y;
  return PortalOut(frame.viewProjection * vec4f(world, 1.0), local, which);
}

fn archDistance(p: vec2f) -> f32 {
  let shoulder = HALF.y - HALF.x;
  if (p.y > shoulder) {
    return length(p - vec2f(0.0, shoulder)) - HALF.x;
  }
  return max(abs(p.x) - HALF.x, -HALF.y - p.y);
}

@fragment
fn portalFragment(in: PortalOut) -> @location(0) vec4f {
  let portal = portals[in.which];
  let openness = portal.right.w;
  let spread = vec2f(smoothstep(0.15, 1.0, openness), smoothstep(0.0, 0.6, openness)) + vec2f(0.004);
  let rim = RIM * (0.02 + 0.98 * smoothstep(0.0, 0.3, openness));
  let away = archDistance(in.local / spread) * min(spread.x, spread.y);
  if (away > rim * 1.5) {
    discard;
  }
  let seen = textureSampleLevel(beyond, beyondSampler, in.clip.xy / frame.screen.xy, 0.0).rgb;
  let shimmer = 0.85 + 0.15 * sin(frame.camera.w * 2.3 + in.local.y * 5.0 + in.local.x * 3.0);
  if (away < 0.0) {
    if (portal.origin.w < 0.5) {
      discard;
    }
    let edge = smoothstep(-0.22, 0.0, away);
    return vec4f(mix(seen, RIM_WARM, edge * edge * 0.75), 1.0);
  }
  let band = 1.0 - smoothstep(0.0, rim * 1.5, away);
  if (band < 0.08) {
    discard;
  }
  return vec4f(mix(RIM_WARM * 0.8, RIM_HOT, band * band) * shimmer, 1.0);
}
`;
