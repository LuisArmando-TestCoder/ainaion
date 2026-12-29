/** @central What a chalet asks of the world it stands in, answered for a planet: where a point falls on the screen, where the sun is and how much of it reaches a wall past the mountains, the trees, the clouds and the house's own roof, how bright the open sky and the sunlit ground are, and what the sky looks like in a mirror. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import type { ChaletOutdoors } from './chalet.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

const OUTDOORS = { grass: 0.24 } as const;

export const chaletOutdoors = (plan: PlanetPlan): ChaletOutdoors => ({ group: 1, wgsl: `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}

fn eyeAt() -> vec3f {
  return frame.camera.xyz;
}

fn secondsNow() -> f32 {
  return frame.camera.w;
}

fn inkedNow() -> f32 {
  return frame.midnightDark.w;
}

fn isCut(world: vec3f) -> bool {
  return cutAway(world);
}

fn sunWay(world: vec3f) -> vec3f {
  return frame.sun.xyz;
}

fn sunlightOn(world: vec3f, face: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  if (dot(face, sun) <= -0.05) {
    return vec3f(0.0);
  }
  let shown = stoneShade(world, face);
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let origin = world + face * 0.05;
  return sunLightAt(world, sun, frame.sun.w) * shown * groundVisibility(origin, sun, SHADOW_STEPS_NEAR) * passingShade(origin, sun);
}

fn skyToward(world: vec3f, way: vec3f) -> vec3f {
  return skyAmbient(way, frame.sun.xyz);
}

fn openSky(world: vec3f) -> vec3f {
  let up = normalize(world);
  return skyFacing(up, up, frame.sun.xyz);
}

fn sunlitGround(world: vec3f) -> vec3f {
  let up = normalize(world);
  return groundLight(-up, up, frame.sun.xyz, sunLightAt(world, frame.sun.xyz, frame.sun.w)) + openSky(world) * ${f(OUTDOORS.grass)};
}
` });
