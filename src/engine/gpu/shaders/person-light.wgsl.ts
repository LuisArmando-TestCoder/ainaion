/** @central How everybody but the being is painted and lit; the being itself is whole black (figure.wgsl.ts). The paint is that of skin, hair and clothes; whoever has a colour of their own wears it over that paint, which keeps its lights and darks. A person is lit by the place they stand in, does not stand in the shadow of their own limbs, and carries a soft light so that nobody sinks into the dark. A colour is a whole number, as net/person-colour.ts gives it, and nought is none. */
import { PERSON_COLOURS } from '../../net/person-colour.ts';
import { BODY_LIGHT_WGSL } from './body-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const PERSON_LOOK = {
  lift: 1,
  ownShadowFrom: 0.22,
  carried: { light: [0.2, 0.18, 0.15], around: 0.45, fromAbove: 0.8 },
  worn: { share: 0.88, lifts: 1.5, paler: 0.22, tones: [1, 0.62, 0.82] },
} as const;

const { carried: C, worn: W } = PERSON_LOOK;

export const PERSON_LIGHT_WGSL = `
${BODY_LIGHT_WGSL}
const PERSON_TONES = array<f32, ${W.tones.length}>(${W.tones.map(f).join(', ')});

fn albedoOf(color: vec4f) -> vec3f {
  return pow(max(color.rgb, vec3f(0.0)), vec3f(2.2)) * ${f(PERSON_LOOK.lift)};
}

fn inOwnColour(albedo: vec3f, told: f32) -> vec3f {
  if (told < 0.5) {
    return albedo;
  }
  let turn = (told - 1.0) / ${f(PERSON_COLOURS)};
  let hue = clamp(abs(fract(turn + vec3f(0.0, 2.0, 1.0) / 3.0) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0));
  let tone = PERSON_TONES[u32(told) % ${W.tones.length}u];
  let dye = mix(hue * hue, vec3f(1.0), ${f(W.paler)}) * tone;
  let bright = sqrt(max(dot(albedo, vec3f(0.2126, 0.7152, 0.0722)), 0.0));
  return mix(albedo, dye * bright * ${f(W.lifts)}, ${f(W.share)});
}

fn personLit(world: vec3f, n: vec3f, albedo: vec3f, seed: f32) -> vec3f {
  smallShadowStartsAt = ${f(PERSON_LOOK.ownShadowFrom)};
  let key = normalize(normalize(world) * ${f(C.fromAbove)} + normalize(frame.camera.xyz - world));
  let carried = ${vec3(C.light)} * mix(${f(C.around)}, 1.0, max(dot(n, key), 0.0));
  return max(litWhereItStands(world, n, albedo, seed), albedo * carried);
}
`;
