import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { COAT_PARTS, LEATHER_WGSL } from './leather.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { wornWgsl } from './worn.wgsl.ts';

const f = (value: number): string => value.toFixed(4);

export function coatShellWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LEATHER_WGSL}
${figureSkinWgsl(boneCount)}
${wornWgsl()}

const EDGE_METRES_PER_COVER = 0.2;
const NO_BELT = 1.0;

struct ShellOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) rest: vec3f,
  @location(3) cover: f32,
  @location(4) front: f32,
}

@vertex
fn shellVertex(in: VertexIn) -> ShellOut {
  let body = skinned(in);
  let cover = wornCover(in.joints, in.weights);
  let world = body.world;
  let front = smoothstep(${f(COAT_PARTS.frontFacing[0])}, ${f(COAT_PARTS.frontFacing[1])}, in.normal.z);
  return ShellOut(frame.viewProjection * vec4f(world, 1.0), world, body.normal, in.position, cover, front);
}

@fragment
fn shellFragment(in: ShellOut) -> @location(0) vec4f {
  if (in.cover < ROBE_EDGE || dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let edge = (in.cover - ROBE_EDGE) * EDGE_METRES_PER_COVER;
  let garment = Garment(in.rest.x, in.rest.y, in.front, edge, NO_BELT, 0.0, vec2f(in.rest.x + in.rest.z, in.rest.y));
  return vec4f(coatColor(in.world, in.normal, garment), 1.0);
}
`;
}
