/** @central A portal's arch: its outline, of light or of ink, and the window onto the view beyond. The hole and the room around it come measured from world/portal-opening.ts, and every outline has faded to nothing where that room ends, so it is never cut off. The window brings the mark of the being's blackness with it, so the golden outline follows the being through. Ink marks itself like the white room's paper, and over the window with a mark that never becomes paper, or the view's last light at the ink's edge would turn white in the room: no glow falls on it, and no gold is drawn around it or over it. An open hole is cut into the picture before the land is drawn, so what stands behind the portal is never painted, and is then given the depth of the view beyond, so whatever reads depth sees one unbroken world. */
import { PORTAL } from '../../world/portal.ts';
import { PORTAL_OPENING } from '../../world/portal-opening.ts';
import { WORLD_WGSL } from '../../world/world.wgsl.ts';
import { WORMHOLE } from '../../world/wormhole.ts';
import { FRAME } from '../frame-layout.ts';
import { INK_WGSL } from './ink.wgsl.ts';
import { WHITE_SIDE } from './white-side.wgsl.ts';

export const PORTAL_SLOTS = 16;
export const PORTAL_FLOATS = 20;

const f = (value: number): string => value.toFixed(3);
const ofRoom = (metres: number): string => f(metres / PORTAL_OPENING.lightReach);

export const PORTAL_WGSL = `
${FRAME.wgsl}
${WORLD_WGSL}
${INK_WGSL}

struct PortalFrame {
  middle: vec3f,
  shows: f32,
  right: vec3f,
  halfWidth: f32,
  up: vec3f,
  halfHeight: f32,
  normal: vec3f,
  room: f32,
  isInk: f32,
  isRound: f32,
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> portals: array<PortalFrame, ${PORTAL_SLOTS}>;
@group(0) @binding(2) var beyond: texture_2d<f32>;
@group(0) @binding(3) var beyondSampler: sampler;
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var beyondDepth: texture_depth_2d;

const PIXELS_BESIDE = 3.0;
const HOLE_MARK = vec4f(-0.0009765625, 0.0, 0.0, 1.0);
const JUST_BEHIND = 0.9999;
const LINE_CORE = vec3f(0.7, 3.4, 11.0);
const LINE_GLOW = vec3f(0.05, 0.32, 1.0);
const RING_LINE = vec3f(${WORMHOLE.ringLine.map(f).join(', ')});
const RING_GLOW = vec3f(${WORMHOLE.ringGlow.map(f).join(', ')});

struct PortalOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) which: u32,
  @location(2) margin: f32,
}

struct Outline {
  light: vec3f,
  ink: f32,
  isWindow: bool,
}

fn pixelMetresAt(world: vec3f) -> f32 {
  let rows = transpose(frame.viewProjection);
  return 2.0 * abs(dot(rows[3], vec4f(world, 1.0))) / (frame.screen.y * length(rows[1].xyz));
}

@vertex
fn portalVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> PortalOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let portal = portals[which];
  let margin = select(0.0, portal.room + PIXELS_BESIDE * pixelMetresAt(portal.middle), portal.room > 0.0);
  let local = corners[vertex] * (vec2f(portal.halfWidth, portal.halfHeight) + vec2f(margin));
  let world = portal.middle + portal.right * local.x + portal.up * local.y;
  return PortalOut(frame.viewProjection * vec4f(world, 1.0), local, which, margin);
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

fn lightAt(local: vec2f, away: f32, room: f32, margin: f32, isRound: bool) -> vec3f {
  let pixel = length(fwidth(local));
  let shimmer = 0.88 + 0.12 * sin(frame.camera.w * 2.3 + local.y * 5.0 + local.x * 3.0);
  let core = lightLine(away, 0.0, ${ofRoom(PORTAL.line)} * room, pixel) + 0.45 * lightLine(away, ${ofRoom(PORTAL.outerLineAt)} * room, ${ofRoom(PORTAL.outerLine)} * room, pixel);
  let faded = max(1.0 - abs(away) / room, 0.0);
  return (select(LINE_CORE, RING_LINE, isRound) * core * smoothstep(0.0, 0.4, 1.0 - abs(away) / margin) + select(LINE_GLOW, RING_GLOW, isRound) * faded * faded * faded * 0.55) * shimmer;
}

fn outlineOf(in: PortalOut) -> Outline {
  let portal = portals[in.which];
  let isRound = portal.isRound > 0.5;
  let away = select(archDistance(in.local, vec2f(portal.halfWidth, portal.halfHeight)), length(in.local) - portal.halfWidth, isRound);
  let isInk = portal.isInk > 0.5;
  let isLit = portal.shows < 1.5 && !isInk;
  let light = lightAt(in.local, away, portal.room, in.margin, isRound);
  let out = inkReach(away, in.margin);
  var depth = 0.0;
  if (isInk) {
    depth = inkDepth(in.local, out, frame.camera.w);
  }
  let ink = inkCover(depth, out);
  return Outline(select(vec3f(0.0), light, isLit), select(0.0, ink, isInk), away < 0.0 && portal.shows > 0.5);
}

@fragment
fn lineFragment(in: PortalOut) -> @location(0) vec4f {
  let outline = outlineOf(in);
  if (outline.isWindow) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(outline.light, outline.ink);
}

@fragment
fn inkMarkFragment(in: PortalOut) -> @location(0) vec4f {
  let outline = outlineOf(in);
  if (outline.ink < 0.5) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(select(${f(WHITE_SIDE.mark)}, ${f(WHITE_SIDE.inkMark)}, outline.isWindow));
}

@fragment
fn holeFragment(in: PortalOut) -> @location(0) vec4f {
  if (!outlineOf(in).isWindow) {
    discard;
    return vec4f(0.0);
  }
  return HOLE_MARK;
}

@fragment
fn depthBeyondFragment(in: PortalOut) -> @builtin(frag_depth) f32 {
  let isWindow = outlineOf(in).isWindow;
  let pixel = vec2i(in.clip.xy);
  if (!isWindow || textureLoad(sceneColor, pixel, 0).r >= 0.0) {
    discard;
    return 0.0;
  }
  return min(textureLoad(beyondDepth, pixel, 0), in.clip.z * JUST_BEHIND);
}

@fragment
fn windowFragment(in: PortalOut) -> @location(0) vec4f {
  let outline = outlineOf(in);
  if (!outline.isWindow) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let seen = textureSampleLevel(beyond, beyondSampler, in.clip.xy / frame.screen.xy, 0.0);
  return vec4f((seen.rgb + outline.light) * (1.0 - outline.ink), seen.a);
}
`;
