import { FIGURE_BONES } from '../../body/figure-rig.ts';
import type { Joint } from '../../body/anatomy.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { COTTON, COTTON_THREADS_PER_METRE, COTTON_WGSL } from './cotton.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const COAT_SHELL = {
  thickness: 0.022,
  clothed: ['belly', 'chest', 'neck', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR'] as readonly Joint[],
  edge: 0.5,
} as const;

const f = (value: number): string => value.toFixed(4);

export function coatShellWgsl(seed: number, boneCount: number): string {
  const worn = FIGURE_BONES.map((bone) => (COAT_SHELL.clothed.includes(bone) ? '1.0' : '0.0')).join(', ');
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${COTTON_WGSL}
${figureSkinWgsl(boneCount)}

const WORN = array<f32, ${FIGURE_BONES.length}>(${worn});
const CLOTH_PER_METRE = vec2f(${f(COTTON_THREADS_PER_METRE / COTTON.threadsAcross)}, ${f(COTTON_THREADS_PER_METRE / COTTON.threadsDown)});

struct ShellOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) cloth: vec2f,
  @location(3) cover: f32,
}

@vertex
fn shellVertex(in: VertexIn) -> ShellOut {
  let body = skinned(in);
  var cover = 0.0;
  for (var k = 0u; k < 4u; k++) {
    cover += WORN[in.joints[k]] * in.weights[k];
  }
  let world = body.world + body.normal * ${f(COAT_SHELL.thickness)};
  let cloth = vec2f(in.position.x + in.position.z, in.position.y) * CLOTH_PER_METRE;
  return ShellOut(frame.viewProjection * vec4f(world, 1.0), world, body.normal, cloth, cover);
}

@fragment
fn shellFragment(in: ShellOut) -> @location(0) vec4f {
  if (in.cover < ${f(COAT_SHELL.edge)} || dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let edge = (in.cover - ${f(COAT_SHELL.edge)}) * 0.2;
  return vec4f(cottonColor(in.world, in.normal, in.cloth, edge), 1.0);
}
`;
}
