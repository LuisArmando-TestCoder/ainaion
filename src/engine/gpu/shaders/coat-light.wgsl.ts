/** @central The light on the coat of a being wherever it stands: `furWhereItStands` for anything grown of strands and `hornWhereItStands` for beaks, claws and horns. It is the sun, the sky and the ground of lit-surface.wgsl.ts with what a strand and polished horn do with them: fur shines in rings, glows at its tips when the sun stands behind it and is dark at its roots; horn mirrors the sky at its edges and lets a little light in. Needs BODY_LIGHT_WGSL. */
import { MATERIALS, MATERIALS_WGSL, materialWgsl, STRAND_LIGHT_WGSL, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const COAT_LIGHT = {
  glows: { narrow: 5, by: 0.55 },
  horn: { lets: [0.16, 0.075, 0.02], mirrors: 1.6, gleams: 0.6, wraps: 0.3, dull: 0.72 },
} as const;

const C = COAT_LIGHT;

export const COAT_LIGHT_WGSL = `
${MATERIALS_WGSL}
${STRAND_LIGHT_WGSL}
${THROUGH_LIGHT_WGSL}
struct Strand {
  along: vec3f,
  chance: f32,
  open: f32,
  sunned: f32,
}

fn sunOn(world: vec3f, n: vec3f) -> vec3f {
  return sunLightAt(world, frame.sun.xyz, frame.sun.w) * sunVisibility(world + n * 0.02, frame.sun.xyz, SHADOW_STEPS_NEAR);
}

fn openLightOn(world: vec3f, n: vec3f) -> vec3f {
  let up = normalize(world);
  let sun = frame.sun.xyz;
  return skyFacing(n, up, sun) * (0.6 + 0.4 * dot(n, up)) + groundLight(n, up, sun, sunLightAt(world, sun, frame.sun.w));
}

fn furUnderSky(world: vec3f, n: vec3f, strand: Strand, albedo: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  let toLens = normalize(frame.camera.xyz - world);
  let sunLight = sunOn(world, n) * strand.sunned;
  let glow = ${f(C.glows.by)} * shinesThrough(-dot(toLens, sun), ${f(C.glows.narrow)}) * strand.open;
  return albedo * (sunLight * (strandLit(n, strand.along, sun) + glow) + openLightOn(world, n) * strand.open)
    + sunLight * strandShine(n, strand.along, sun, toLens, albedo, strand.chance) * strand.open;
}

fn hornUnderSky(world: vec3f, n: vec3f, albedo: vec3f, polish: f32) -> vec3f {
  let sun = frame.sun.xyz;
  let toLens = normalize(frame.camera.xyz - world);
  var horn = ${materialWgsl(MATERIALS.horn)};
  horn.rough = mix(${f(C.horn.dull)}, horn.rough, polish);
  let sunLight = sunOn(world, n);
  let facing = dot(n, sun);
  let wrapped = clamp((facing + ${f(C.horn.wraps)}) / ${f(1 + C.horn.wraps)}, 0.0, 1.0);
  let lets = ${vec3(C.horn.lets)} * clamp(1.0 - abs(facing), 0.0, 1.0);
  let mirrored = skyAmbient(reflect(-toLens, n), sun) * glazed(horn, n, toLens) * ${f(C.horn.mirrors)};
  return albedo * (sunLight * (wrapped + lets) + openLightOn(world, n)) + sunLight * gleamOf(horn, n, toLens, sun) * ${f(C.horn.gleams)} + mirrored;
}

fn furWhereItStands(world: vec3f, n: vec3f, strand: Strand, albedo: vec3f, seed: f32) -> vec3f {
  let indoors = shareIndoors(hallPointOf(world));
  if (indoors > 0.0) {
    return mix(furUnderSky(world, n, strand, albedo), bodyInRoom(world, n, albedo, seed), indoors);
  }
  return furUnderSky(world, n, strand, albedo);
}

fn hornWhereItStands(world: vec3f, n: vec3f, albedo: vec3f, polish: f32, seed: f32) -> vec3f {
  let indoors = shareIndoors(hallPointOf(world));
  if (indoors > 0.0) {
    return mix(hornUnderSky(world, n, albedo, polish), bodyInRoom(world, n, albedo, seed), indoors);
  }
  return hornUnderSky(world, n, albedo, polish);
}
`;
