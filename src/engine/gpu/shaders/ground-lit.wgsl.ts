/** @central How the sun and the sky of a planet light its ground. The pieces here are the ones the ground itself is drawn with, so `groundLitWgsl`, which hands the same light to any other shader, cannot drift away from it. It lights grassy ground of whatever colour, leaves out the air in front of it, and needs nothing around it but the frame. */
import { BROKEN_GROUND_WGSL } from '../../world/broken-colour.ts';
import { cubeSphereOf } from '../../world/cube-sphere.ts';
import { GROUND_PALETTE_WGSL } from '../../world/ground-palette.ts';
import { IMPRESSION_REACH } from '../../world/impressionism.ts';
import { FLORA_BIOMES } from '../../world/palettes.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { ballWgsl, GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { ATMOSPHERE_MEDIA_WGSL, SUN_LOOKUP_WGSL } from './atmosphere.wgsl.ts';
import { AMBIENT_WGSL, skyWgsl } from './common.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { LONG_SHADOWS, LOW_SUN_WGSL } from './terrain-field.wgsl.ts';
import { TURF_NIGHT, turfNightWgsl } from '../../world/silk.ts';
import { f, vec3 } from './wgsl-values.ts';

export const TURF_WARMTH_WGSL = 'const TURF_KEEPS_WARM = 0.6;';
export const GROUND_IMPRESSION_WGSL = `const GROUND_IMPRESSION = ${IMPRESSION_REACH.groundAwayFromSnow.toFixed(2)};`;
export const TURF_SHADED_WGSL = `mix(mix(ruledShadow(grassColor, ${FLORA_BIOMES.indexOf('meadow')}u, states), grassColor, TURF_KEEPS_WARM), grassColor * ${vec3(TURF_NIGHT.tint)} * ${f(TURF_NIGHT.onGround)}, turfNight)`;

export const GROUND_SUNNED_WGSL = `  let turfNight = ${turfNightWgsl('up')};
  let sunLight = sunLightAt(p, sun, frame.sun.w);
  let flattened = smoothNormal - up * dot(smoothNormal, up) * 0.4 * powder;
  let grain = dot(n - smoothNormal, sun);
  let sharpness = mix(mix(4.0, 1.6, farField), 1.3, rock + meadow * 0.6);
  let contrast = clamp(sharpness * (1.0 + ${LONG_SHADOWS.lifts} * lowSunOver(p, sun)) * (dot(flattened, sun) + 0.25 * meadow) + grain, 0.0, 1.0) * shadow;
`;

export const groundFinishedWgsl = ({ recipe: { cliffs } }: PlanetPlan): string => `  let tints = groundTints(p, viewDistance, (snow + (1.0 - snow) * GROUND_IMPRESSION) * (1.0 - tended.a) * (1.0 - salt) * (1.0 - meadow * turfNight));
  let ambient = mix(shaded, tended.rgb * 0.6, tended.a) * ${cliffs ? `(skyFacing(n, up, sun) * mix(${f(cliffs.daylight)}, 1.0, clamp(dot(n, up), 0.0, 1.0)) + groundLight(n, up, sun, sunLight))` : 'skyAmbient(n, sun)'} * hollow * tints.shade;
  let lit = albedo * sunLight * tints.light;
  var color = mix(ambient, lit + ambient, contrast);
`;

export interface SunLookupPlaces {
  readonly group: number;
  readonly transmittance: number;
  readonly sampler: number;
}

export function groundLitWgsl(plan: PlanetPlan, places?: SunLookupPlaces): string {
  const { shape } = plan.recipe;
  const quad = cubeSphereOf(shape).meanQuadWidth();
  return standaloneWgsl('groundLit', ['groundLit'], `
${places ? `@group(${places.group}) @binding(${places.transmittance}) var transmittanceLut: texture_2d<f32>;
@group(${places.group}) @binding(${places.sampler}) var lutSampler: sampler;` : ''}${ballWgsl(shape)}
${TURF_WARMTH_WGSL}
${GROUND_IMPRESSION_WGSL}
${GRADIENT_NOISE_WGSL}
${skyWgsl(plan)}
${AMBIENT_WGSL}
${ATMOSPHERE_MEDIA_WGSL}
${SUN_LOOKUP_WGSL}
${LOW_SUN_WGSL}
${GROUND_PALETTE_WGSL}
${BROKEN_GROUND_WGSL}
fn groundLit(p: vec3f, normal: vec3f, base: vec3f, shadow: f32, hollow: f32, metresPerPixel: f32) -> vec3f {
  let sun = frame.sun.xyz;
  let up = normalize(p);
  let viewDistance = distance(frame.camera.xyz, p);
  let farField = smoothstep(${f(quad / 4)}, ${f(quad / 1.5)}, metresPerPixel);
  let n = normal;
  let smoothNormal = normal;
  let powder = 0.0;
  let rock = 0.0;
  let snow = 0.0;
  let salt = 0.0;
  let meadow = 1.0;
  let tended = vec4f(0.0);
  let grassColor = base;
  let albedo = base;
${GROUND_SUNNED_WGSL}  let states = dayStateShares(sun, up);
  let shaded = ${TURF_SHADED_WGSL};
${groundFinishedWgsl(plan)}
  return color;
}
`);
}
