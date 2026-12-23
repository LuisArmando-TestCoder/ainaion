/** @central The light that reaches anything high above the air. Four lights fall there: the sun through the planet's air and shadow, sunlight thrown back by Saturn's day side, the fire around the black hole, and faint starlight from everywhere. */
import { TO_BLACK_HOLE } from '../../world/black-hole.ts';
import { TO_SATURN } from '../../world/saturn.ts';
import { NEBULA } from '../../world/space-whale.ts';
import { f, vec3 } from './wgsl-values.ts';

export function spaceLightWgsl(): string {
  return `
const SPACE_TO_SATURN = ${vec3(TO_SATURN)};
const SPACE_TO_HOLE = ${vec3(TO_BLACK_HOLE)};
const SATURN_LIGHT = vec3f(1.0, 0.82, 0.58);
const HOLE_LIGHT = vec3f(1.0, 0.5, 0.18);
const STARLIGHT = vec3f(0.05, 0.09, 0.15);

struct SpaceLight {
  sun: vec3f,
  saturn: vec3f,
  hole: vec3f,
}

fn spaceLightAt(world: vec3f) -> SpaceLight {
  let daySide = 0.5 - 0.5 * dot(SPACE_TO_SATURN, frame.sun.xyz);
  let planet = max(raySphere(world, SPACE_TO_SATURN, PLANET_RADIUS).x, 0.0);
  let saturnSeen = select(1.0, 0.0, planet > 0.0 && planet < 1e8);
  return SpaceLight(
    sunLightAt(world, frame.sun.xyz, frame.sun.w),
    SATURN_LIGHT * frame.sun.w * daySide * saturnSeen * ${f(NEBULA.saturnShine)},
    HOLE_LIGHT * ${f(NEBULA.holeShine)},
  );
}

fn towardLight(n: vec3f, light: vec3f) -> f32 {
  return clamp(0.8 * dot(n, light) + 0.2, 0.0, 1.0);
}
`;
}
