/** @central The being's own body. It is whole black, in every light and place and whichever body is worn: it asks for no paint, no texture and no light. Where something hides it, `hiddenFigureWgsl` lays the same black over what hides it, and the halo pass draws the golden line round that part alone. On the paper of the white room, told by `ownBody.y`, it is marked for the line too, because the room paints its ink from that mark. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { OWN_BODY_WGSL } from './own-body.wgsl.ts';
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
${OWN_BODY_WGSL}
struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let world = skinned(in).world;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world);
}

struct FigureOut {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@fragment
fn fragmentMain(in: VertexOut) -> FigureOut {
  if (isOwnGone(in.world, in.clip.xy)) {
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
  if (cutAway(in.world) || interleaved(in.clip.xy, frame.screen.z % 64.0) >= min(frame.ownBody.x, frame.ownBody.z) || !isCoveredAt(in.clip.xy, in.clip.z)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}
`;
}
