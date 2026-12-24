import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { DARK_FRONT_WGSL } from './dark-front.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export function figureWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${VOID_MARK_WGSL}
${DARK_FRONT_WGSL}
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
  if (cutAway(in.world) || aboveDarkFront(in.world, frame.walker.xyz, frame.opening.z) > 0.0) {
    discard;
  }
  return vec4f(0.0, 0.0, 0.0, VOID_MARK);
}
`;
}
