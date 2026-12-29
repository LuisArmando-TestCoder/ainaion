/** @central The frame of a ruin on the graphics card: where a place in its own metres lies in the world, and how far the ruin has risen from the sea. All that is drawn on a ruin stands by these. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { seaRadiusOf } from '../../world/planet.ts';
import { f } from './wgsl-values.ts';

export const sanctuaryFrameWgsl = (plan: PlanetPlan): string => `
const RUIN_SEA = ${f(seaRadiusOf(plan))};

struct Sanctuary {
  up: vec4f,
  east: vec4f,
  north: vec4f,
  moss: vec4f,
  tree: vec4f,
  petal: vec4f,
  gift: vec4f,
}

@group(1) @binding(0) var<uniform> sanctuary: Sanctuary;

fn lift() -> f32 {
  return sanctuary.up.w;
}

fn worldOf(local: vec3f) -> vec3f {
  let direction = normalize(sanctuary.up.xyz * RUIN_SEA + sanctuary.east.xyz * local.x + sanctuary.north.xyz * local.z);
  return direction * (RUIN_SEA + local.y);
}

fn worldDirection(local: vec3f) -> vec3f {
  return normalize(sanctuary.east.xyz * local.x + sanctuary.up.xyz * local.y + sanctuary.north.xyz * local.z);
}
`;
