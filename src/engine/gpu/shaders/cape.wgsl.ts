import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { COTTON_WGSL } from './cotton.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export function capeWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${COTTON_WGSL}

struct CapeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) cloth: vec2f,
}

@vertex
fn capeVertex(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) cloth: vec2f) -> CapeOut {
  return CapeOut(frame.viewProjection * vec4f(position, 1.0), position, normal, cloth);
}

@fragment
fn capeFragment(in: CapeOut) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let edge = min(min(in.cloth.x, 1.0 - in.cloth.x), 1.0 - in.cloth.y);
  return vec4f(cottonColor(in.world, in.normal, in.cloth, edge), 1.0);
}
`;
}
