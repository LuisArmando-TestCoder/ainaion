/** @central How the fitted coat is drawn: skinned by the body's own bones, shaded as leather, and with its skirt hung from the hips toward the planet's down and pushed clear of the leg capsules in the vertex stage so a striding leg tents the cloth instead of cutting through it. */
import { FIGURE_BONES, FIGURE_REST } from '../../body/figure-rig.ts';
import type { Joint } from '../../body/anatomy.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LEATHER_WGSL } from './leather.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const COAT_SKIRT = {
  hangs: 0.85,
  thighReach: 0.14,
  shinReach: 0.118,
  passes: 2,
} as const;

const f = (value: number): string => value.toFixed(4);
const SIDES = ['L', 'R'] as const;

function legCapsule(bone: Joint, from: Joint, to: Joint, reach: number): string {
  const rest = (joint: Joint): string => `vec3f(${FIGURE_REST[joint].map(f).join(', ')})`;
  return `    moved = clearOfLeg(moved, jointAt(${FIGURE_BONES.indexOf(bone)}u, ${rest(from)}), jointAt(${FIGURE_BONES.indexOf(bone)}u, ${rest(to)}), ${f(reach)});`;
}

const LEG_CAPSULES = SIDES.flatMap((side) => [
  legCapsule(`knee${side}`, `hip${side}`, `knee${side}`, COAT_SKIRT.thighReach),
  legCapsule(`ankle${side}`, `knee${side}`, `ankle${side}`, COAT_SKIRT.shinReach),
]).join('\n');

export function coatShellWgsl(seed: number, boneCount: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LEATHER_WGSL}
${figureSkinWgsl(boneCount)}

const NO_BELT = 1.0;
const HIP_BONE = ${FIGURE_BONES.indexOf('hipL')}u;
const PELVIS_AT_REST = vec3f(${FIGURE_REST.pelvis.map(f).join(', ')});
const SKIRT_HANGS = ${f(COAT_SKIRT.hangs)};
const PLAIN_LEATHER = 0.0;
const FAR_FROM_AN_EDGE = 1.0;
const LINED = 0.0;

struct ShellOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) rest: vec3f,
  @location(3) skirt: f32,
}

fn jointAt(bone: u32, rest: vec3f) -> vec3f {
  let frameOfBone = DualQuaternion(bones[bone * 2u], bones[bone * 2u + 1u]);
  return rotateBy(frameOfBone.real, rest) + translationOf(frameOfBone);
}

fn clearOfLeg(point: vec3f, top: vec3f, bottom: vec3f, reach: f32) -> vec3f {
  let along = bottom - top;
  let share = clamp(dot(point - top, along) / dot(along, along), 0.0, 1.0);
  let away = point - (top + along * share);
  let gap = length(away);
  if (gap >= reach || gap < 1e-5) {
    return point;
  }
  return point + away * (reach / gap - 1.0);
}

fn skirtHungFromTheHips(point: vec3f) -> vec3f {
  let hips = DualQuaternion(bones[HIP_BONE * 2u], bones[HIP_BONE * 2u + 1u]);
  let pivot = rotateBy(hips.real, PELVIS_AT_REST) + translationOf(hips);
  let tilted = rotateBy(hips.real, vec3f(0.0, 1.0, 0.0));
  let upright = normalize(pivot);
  let axis = cross(tilted, upright);
  let alike = dot(tilted, upright);
  if (alike < -0.99) {
    return point;
  }
  let offset = point - pivot;
  let hung = offset * alike + cross(axis, offset) + axis * (dot(axis, offset) / (1.0 + alike));
  return pivot + mix(offset, hung, SKIRT_HANGS);
}

fn skirtClearOfLegs(point: vec3f) -> vec3f {
  var moved = point;
  for (var sweep = 0; sweep < ${COAT_SKIRT.passes}; sweep++) {
${LEG_CAPSULES}
  }
  return moved;
}

@vertex
fn shellVertex(in: VertexIn) -> ShellOut {
  let body = skinned(in);
  let world = mix(body.world, skirtClearOfLegs(skirtHungFromTheHips(body.world)), in.color.r);
  return ShellOut(frame.viewProjection * vec4f(world, 1.0), world, body.normal, in.position, in.color.r);
}

@fragment
fn shellFragment(in: ShellOut) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  let garment = Garment(in.rest.x, in.rest.y, PLAIN_LEATHER, FAR_FROM_AN_EDGE, NO_BELT, LINED, vec2f(in.rest.x + in.rest.z, in.rest.y));
  return vec4f(coatColor(in.world, in.normal, garment), 1.0);
}
`;
}
