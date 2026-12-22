import { REST_POSE } from '../../body/anatomy.ts';
import { CAPE, COAT_HEM_LENGTH, COAT_WAIST_LENGTH } from '../../body/cape-cloth.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { COAT_PARTS, LEATHER_WGSL } from './leather.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const WAIST_HEIGHT = REST_POSE.pelvis[1] + (REST_POSE.belly[1] - REST_POSE.pelvis[1]) * CAPE.waistShare;
const FRONT_SHARE = (COAT_PARTS.buttons.across + COAT_PARTS.buttons.radius) / COAT_WAIST_LENGTH;

export function capeWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LEATHER_WGSL}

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

fn tailGarment(cloth: vec2f) -> Garment {
  let around = cloth.x - step(0.5, cloth.x);
  let girth = mix(${f(COAT_WAIST_LENGTH)}, ${f(COAT_HEM_LENGTH)}, cloth.y);
  let front = 1.0 - smoothstep(${f(FRONT_SHARE * 2)}, ${f(FRONT_SHARE * 3)}, abs(around));
  let down = cloth.y * ${f(CAPE.length)};
  return Garment(around * girth, ${f(WAIST_HEIGHT)} - down, front, ${f(CAPE.length)} - down, down, step(${f(COAT_PARTS.belt.width * 2)}, down), vec2f(around * girth, down));
}

@fragment
fn capeFragment(in: CapeOut) -> @location(0) vec4f {
  if (dot(in.world, frame.clip.xyz) + frame.clip.w < 0.0) {
    discard;
  }
  return vec4f(coatColor(in.world, -in.normal, tailGarment(in.cloth)), 1.0);
}
`;
}
