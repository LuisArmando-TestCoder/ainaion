/** @central The ground under and beyond the blades, painted as the turf they grow from. `turfWornWgsl` is what turf wears on any planet: the shade of its tresses, the matted old grass between the blades, and from afar the tufts and gusts of the far sward; `turfShade` is how dark it lies, darkest close by where blades stand over it. The land is painted with these pieces directly. `turfGroundWgsl` hands the whole paint to any other shader as `turfGround`, so rock, stone or a floor that bears grass has the very colour of the meadow round it and no gap between blades shows. */
import { growthLightWgsl, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import type { MeadowPaint } from '../../world/meadow-paint.ts';
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { SILK_LAND, SILK_WGSL, THATCH } from '../../world/silk.ts';
import { ballWgsl, GRADIENT_NOISE_DERIVATIVE_WGSL, GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { BIOME_WGSL, meadowColorWgsl } from './biome.wgsl.ts';
import { FAR_SWARD, farSwardWgsl } from './far-sward.wgsl.ts';
import { smoothedWgsl } from './sward-smooths.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { f } from './wgsl-values.ts';

export const TURF_SHADE = { near: 0.6, far: 0.8 } as const;
export const STONE_TURF = { swardSooner: 2 } as const;

export const turfWornWgsl = (meadow: Pick<MeadowPaint, 'smooths'>): string => `
struct TurfWorn {
  tint: vec3f,
  gusts: f32,
}

fn turfWorn(p: vec3f, tuftsAlong: vec3f, up: vec3f, blows: vec3f, metresPerPixel: f32, sward: f32) -> TurfWorn {
  let flat = up * PLANET_RADIUS;
  let smoothed = ${smoothedWgsl(meadow, 'p')};
  var tufts = 0.0;
  var gusts = 0.0;
  if (sward > 0.0) {
    tufts = tuftsAt(tuftsAlong, metresPerPixel) * sward * mix(1.0, ${f(meadow.smooths?.tuftsLeft ?? 1)}, smoothed);
    gusts = gustsOver(p, metresPerPixel);
  }
  var silkShade = 0.0;
  let seenSilk = 1.0 - smoothstep(${f(SILK_LAND.finest)}, ${f(SILK_LAND.coarsest)}, metresPerPixel);
  if (seenSilk > 0.0) {
    silkShade = silkLie(flat + blows * (tufts * ${f(FAR_SWARD.ragged)}), up, up).shade;
  }
  let bareTint = mix(1.0, mix(${f(SILK_LAND.crest)}, ${f(SILK_LAND.hollow)}, silkShade), seenSilk);
  var tint = mix(vec3f(bareTint), swardTint(tufts, mix(${f(FAR_SWARD.meanShade)}, silkShade, (1.0 - smoothstep(${f(FAR_SWARD.silkSeenUntil[0])}, ${f(FAR_SWARD.silkSeenUntil[1])}, metresPerPixel)) * (1.0 - smoothed)), gusts), sward);
  let seenThatch = 1.0 - smoothstep(${f(THATCH.finest)}, ${f(THATCH.coarsest)}, metresPerPixel);
  if (seenThatch > 0.0) {
    tint *= mix(1.0, thatchAt(flat), seenThatch);
  }
  return TurfWorn(tint, gusts);
}

fn turfShade(sward: f32) -> f32 {
  return mix(${f(TURF_SHADE.near)}, ${f(TURF_SHADE.far)}, sward);
}
`;

export const turfGroundWgsl = ({ recipe: { meadow, shape, grounds = [] }, seed }: PlanetPlan): string => standaloneWgsl('turfGround', ['turfGround'], `
${GRADIENT_NOISE_WGSL}
${ballWgsl(shape)}
const SEED: u32 = ${seed >>> 0}u;
${THROUGH_LIGHT_WGSL}
${SILK_WGSL}
${farSwardWgsl(meadow.blades)}
${declaredWgsl(grounds.map(({ where }) => where), seed)}
${GRADIENT_NOISE_DERIVATIVE_WGSL}
${BIOME_WGSL}
${meadowColorWgsl({ meadow, grounds })}
${turfWornWgsl(meadow)}
${growthLightWgsl(meadow.grows)}
fn turfGround(p: vec3f, viewDistance: f32, metresPerPixel: f32) -> vec3f {
  let up = normalize(p);
  let sward = swardShown(viewDistance * ${f(STONE_TURF.swardSooner)});
  let clumps = growthOn(p, growthShown(metresPerPixel), ${smoothedWgsl(meadow, 'p')});
  let lit = mix(1.0, growthLight(clumps, up, frame.sun.xyz), sward * clumps.afar);
  return meadowGrown(p, Biome(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0), clumps) * lit * turfWorn(p, p, up, COMBED, metresPerPixel, sward).tint * turfShade(sward);
}
`);
