/** @central The being's own body. Where the eye has a free way to it, it is painted and lit as every person is, by person-light.wgsl.ts, in its own colour. Where something hides it, `hiddenFragment` lays its black shape over what hides it, and the halo pass draws the golden line round that. On the paper of the white room it is ink, and `ownBody.y` says how much of the ink is left. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { PERSON_LIGHT_WGSL } from './person-light.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { HIDDEN_BODY_WGSL, VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export function figureWgsl(plan: PlanetPlan, boneCount: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${PERSON_LIGHT_WGSL}
${VOID_MARK_WGSL}
${INTERLEAVED_WGSL}
${figureSkinWgsl(boneCount)}

const JUST_BEFORE = 0.995;
const NEAREST = 0.06;

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) albedo: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let skin = skinned(in);
  return VertexOut(frame.viewProjection * vec4f(skin.world, 1.0), skin.world, skin.normal, albedoOf(in.color));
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
  let lit = personLit(in.world, normalize(in.normal), inOwnColour(in.albedo, frame.ownBody.z), interleaved(in.clip.xy, 0.0));
  let ink = frame.ownBody.y;
  return FigureOut(vec4f(lit * (1.0 - ink), select(BODY_MARK, VOID_MARK, ink > 0.5)), beforeTheBall(in.world, in.clip.z));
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
