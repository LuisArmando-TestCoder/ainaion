/** @central The colour the land of a planet has at a spot away from its rivers, for a shader that does not draw that land. It is mixed from the same biomes and lit by the same light as the land itself, so another picture can fade into it with no seam. Whoever holds it brings the frame, `transmittanceLut` and `lutSampler`. */
import { growthLightWgsl, SEEN_FROM_AFAR_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { worldWgsl } from '../../world/world.wgsl.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { groundLitWgsl } from './ground-lit.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { TURF_SHADE } from './turf-ground.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const withoutRivers = (plan: PlanetPlan): PlanetPlan => ({ ...plan, recipe: { ...plan.recipe, cover: { ...plan.recipe.cover, bare: [], mossed: [], shore: undefined } } });

export const bareLandWgsl = (plan: PlanetPlan, salt: readonly [number, number, number]): string => `
${groundLitWgsl(plan)}
${standaloneWgsl('bareLand', ['bareLand'], `
${worldWgsl(plan.recipe)}
const SEED: u32 = ${plan.seed >>> 0}u;
${biomeWgsl(withoutRivers(plan))}
${SEEN_FROM_AFAR_WGSL}
${growthLightWgsl(plan.recipe.meadow.grows)}
fn bareLand(place: vec3f, salted: f32, metresPerPixel: f32) -> vec3f {
  let up = normalize(place);
  let turf = meadowGrown(place, biomeAt(place, up), growthOn(place, growthShown(metresPerPixel), 1.0)) * ${f(TURF_SHADE.far)};
  return groundLit(place, up, mix(turf, ${vec3(salt)}, salted), 1.0, 1.0, metresPerPixel);
}
`)}
`;
