/** @central The being's own body. It is whole black, in every light and place and whichever body is worn: it asks for no paint, no texture and no light. Where something hides it, `hiddenFigureWgsl` lays the same black over what hides it, and the halo pass draws the golden line round that part alone. On the paper of the white room, told by `ownBody.y`, it is marked for the line too, because the room paints its ink from that mark. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { HIDDEN_BODY_WGSL, VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export function figureWgsl(plan: PlanetPlan, boneCount: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${VOID_MARK_WGSL}
${INTERLEAVED_WGSL}
${TURNED_BY_WGSL}
${figureSkinWgsl(boneCount)}

const JUST_BEFORE = 0.995;
const NEAREST = 0.06;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let world = skinned(in).world;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world);
}

fn besideTheBall(at: vec3f) -> bool {
  let toward = normalize(at - frame.camera.xyz);
  let offset = frame.ball.xyz - frame.camera.xyz;
  let middle = dot(offset, toward);
  return frame.ball.w > 0.0 && (middle <= 0.0 || dot(offset, offset) - middle * middle >= frame.ball.w * frame.ball.w);
}

fn beforeTheBall(at: vec3f, plain: f32) -> f32 {
  let away = distance(at, frame.camera.xyz);
  let toward = (at - frame.camera.xyz) / away;
  let offset = frame.ball.xyz - frame.camera.xyz;
  let middle = dot(offset, toward);
  let deep = frame.ball.w * frame.ball.w - (dot(offset, offset) - middle * middle);
  let half = sqrt(max(deep, 0.0));
  let surface = middle - half;
  let deepest = min(middle + half, dot(offset, offset) / max(middle, 1e-4));
  if (frame.ball.w <= 0.0 || deep <= 0.0 || away <= surface || middle <= 0.0 || away >= deepest) {
    return plain;
  }
  let shown = frame.viewProjection * vec4f(frame.camera.xyz + toward * max(surface * JUST_BEFORE, NEAREST), 1.0);
  return max(plain, shown.z / shown.w);
}

struct FigureOut {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

fn isFaded(pixel: vec2f) -> bool {
  return interleaved(pixel, frame.screen.z % 64.0) >= frame.ownBody.x;
}

@fragment
fn fragmentMain(in: VertexOut) -> FigureOut {
  if ((cutAway(in.world) && !besideTheBall(in.world)) || isFaded(in.clip.xy)) {
    discard;
    return FigureOut(vec4f(0.0, 0.0, 0.0, 1.0), 0.0);
  }
  return FigureOut(vec4f(0.0, 0.0, 0.0, select(BODY_MARK, VOID_MARK, frame.ownBody.y > 0.5)), beforeTheBall(in.world, in.clip.z));
}
`;
}

export function hiddenFigureWgsl(plan: PlanetPlan, boneCount: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${VOID_MARK_WGSL}
${INTERLEAVED_WGSL}
${TURNED_BY_WGSL}
${figureSkinWgsl(boneCount)}
@group(2) @binding(0) var sceneDepth: texture_depth_2d;
${HIDDEN_BODY_WGSL}
struct HiddenOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> HiddenOut {
  let world = skinned(in).world;
  return HiddenOut(frame.viewProjection * vec4f(beforeTheBody(world), 1.0), world);
}

@fragment
fn fragmentMain(in: HiddenOut) -> @location(0) vec4f {
  if (cutAway(in.world) || interleaved(in.clip.xy, frame.screen.z % 64.0) >= frame.ownBody.x || !isCoveredAt(in.clip.xy, in.clip.z)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}
`;
}
