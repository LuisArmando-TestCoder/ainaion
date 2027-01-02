/** @central The lights a boat can lie in: under the sky of a planet, or in the rift and the halls under the plateau. Each one answers the same three questions, how a surface is lit, what a shiny one mirrors and how much sun reaches it, so rowboat.wgsl.ts paints a boat once for all of them. Each also names the two baked blocks that materials are cut from, `grit` and `lumps`: the halls hold them already, and under the sky they lie on the shelf of the boats. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const underSky = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
@group(1) @binding(1) var grit: texture_3d<f32>;
@group(1) @binding(2) var lumps: texture_3d<f32>;

fn boatLight(world: vec3f, n: vec3f, albedo: vec3f, open: f32, metal: f32) -> vec3f {
  return surfaceLight(world, n, albedo, open, metal);
}

fn boatMirrors(world: vec3f, way: vec3f) -> vec3f {
  return skyAmbient(way, frame.sun.xyz);
}

fn sunOnBoat(world: vec3f) -> f32 {
  return 1.0;
}
`;

export const UNDER_STONE = `
${ROOTS_COMMON_WGSL}
${GRADIENT_NOISE_WGSL}
${TURNED_BY_WGSL}

fn boatLight(world: vec3f, n: vec3f, albedo: vec3f, open: f32, metal: f32) -> vec3f {
  let local = rootsLocal(world);
  let way = rootsWay(n);
  let sun = roots.sunlight.rgb * sunAt(local) * max(dot(way, roots.sunWay.xyz), 0.0);
  return albedo * (mix(litByMist(way, open), deepLit(local, way, open, UNSHADED), deepShare(local)) + sun + roots.skyFill.rgb * skyOver(local) * open);
}

fn boatMirrors(world: vec3f, way: vec3f) -> vec3f {
  let local = rootsLocal(world);
  let toward = rootsWay(way);
  return mix(mistToward(toward), deepLit(local, toward, 1.0, UNSHADED), deepShare(local));
}

fn sunOnBoat(world: vec3f) -> f32 {
  return sunAt(rootsLocal(world));
}
`;
