import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export function figureWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${VOID_MARK_WGSL}
${INTERLEAVED_WGSL}
${figureSkinWgsl(boneCount)}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
}

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let world = skinned(in).world;
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  if (cutAway(in.world) || interleaved(in.clip.xy, frame.screen.z % 64.0) >= frame.ownBody.x) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}
`;
}
