import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';
import { wornWgsl } from './worn.wgsl.ts';

export function figureWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${VOID_MARK_WGSL}
${figureSkinWgsl(boneCount)}
${wornWgsl()}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) cover: f32,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let world = skinned(in).world;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, wornCover(in.joints, in.weights));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  if (in.cover > SKIN_TUCKED_UNDER || dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}

@fragment
fn bareFragment(in: VertexOut) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}
`;
}
