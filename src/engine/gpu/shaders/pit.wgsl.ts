/** @central How the walls and floor of a dug pit are shaded: damp sand that darkens and shows strata with depth and breaks into the clods and grains of ground-layers.wgsl.ts, or packed blue-white snow, on a sheet that lies a hair under the terrain so the two never fight at the rim. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { PLACE_WGSL } from '../../mappings/places/index.ts';
import { groundLayersWgsl, PACKED } from './ground-layers.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

export const PIT = {
  drySand: [0.93, 0.87, 0.76],
  dampSand: [0.72, 0.6, 0.44],
  snow: [0.9, 0.94, 1.0],
  packedSnow: [0.62, 0.74, 0.9],
  dampBy: 0.8,
  strataEvery: 0.18,
  strataDepth: 0.12,
  shadeBy: 1.6,
  darkest: 0.45,
  sunReaches: 0.4,
  rich: -0.5,
  evens: 1.5,
} as const;

const rgb = (colour: readonly number[]): string => `vec3f(${colour.join(', ')})`;

export function pitWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${PLACE_WGSL}${groundLayersWgsl()}
struct PitVertex {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) earth: vec3f,
  @location(3) fromLens: vec3f,
}

@vertex
fn pitVertex(@location(0) world: vec3f, @location(1) normal: vec3f, @location(2) earth: vec3f) -> PitVertex {
  return PitVertex(frame.viewProjection * vec4f(world, 1.0), world, normal, earth, world - frame.camera.xyz);
}

@fragment
fn pitFragment(in: PitVertex) -> @location(0) vec4f {
  let up = normalize(in.world);
  let depth = max(in.earth.y, 0.0);
  let lying = groundSpot(in.fromLens, dpdx(in.fromLens), dpdy(in.fromLens));
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let damp = smoothstep(0.0, ${PIT.dampBy}, depth);
  let strata = 1.0 - ${PIT.strataDepth} * smoothstep(0.35, 0.5, abs(fract(depth / ${PIT.strataEvery}) - 0.5));
  let sand = mix(${rgb(PIT.drySand)}, ${rgb(PIT.dampSand)}, damp) * strata;
  let earthy = 1.0 - clamp(in.earth.x, 0.0, 1.0);
  let snow = mix(${rgb(PIT.snow)}, ${rgb(PIT.packedSnow)}, damp);
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let earth = earthAt(lying, normalize(in.normal), view, sun, Place(damp, 0.0, 0.0, ${f(PIT.rich)}, 0.0, 0.0), ${f(PACKED.dug)});
  let albedo = pow(max(mix(snow, sand, earthy), vec3f(0.0)), vec3f(2.2)) * mix(vec3f(1.0), earth.paint * ${f(PIT.evens)}, earthy);
  let occlusion = mix(1.0, ${PIT.darkest}, smoothstep(0.0, ${PIT.shadeBy}, depth));
  let rim = up * (length(in.world) + depth + 0.05);
  let normal = normalize(mix(normalize(in.normal), earth.n, earthy));
  let sunLight = sunLightAt(rim, sun, frame.sun.w) * terrainShadow(rim, sun, SHADOW_STEPS_NEAR) * mix(1.0, ${PIT.sunReaches}, smoothstep(0.0, ${PIT.shadeBy}, depth));
  let wrap = clamp((dot(normal, sun) + 0.25) / 1.25, 0.0, 1.0);
  let sky = skyAmbient(up, sun) * (0.6 + 0.4 * dot(normal, up)) * occlusion;
  return vec4f(albedo * (sunLight * wrap * mix(1.0, earth.lit, earthy) + sky), 1.0);
}
`;
}
