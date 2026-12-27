/** @central The sea mist of a planet that has a misty coast. It lies as one bank with a rolling top over that land and the water beside it, and comes and goes with mistOn: on a clear day only thin pools are left. The fog adds it to its own, so the sun, the clouds, the crowns and the hills shade it as they shade everything else, and whoever climbs over its top looks down on a white sea. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { seaRadiusOf } from '../../world/planet.ts';
import { HABITATS, MIST_BANK } from '../../world/woodland/index.ts';
import { f } from './wgsl-values.ts';

export const WOOD_MIST = { edge: [-30, 25], drawsBack: [3, 34], leastNear: 0.25, thicker: 2 } as const;

const NO_MIST = 'fn woodMistAt(p: vec3f, metres: f32) -> f32 { return 0.0; }';

const countryWgsl = (salt: number, seed: number): string => `gradientNoise3(p * ${f(1 / HABITATS.metres)}, ${seed + salt}u) * ${f(HABITATS.metres * HABITATS.steep)}`;

export const hasMist = ({ recipe: { biomes = {} } }: PlanetPlan): boolean => 'misty coast' in biomes;

export function woodMistWgsl(plan: PlanetPlan): string {
  if (!hasMist(plan)) return NO_MIST;
  const [forest, valley] = HABITATS.salts;
  return `
fn woodMistAt(p: vec3f, metres: f32) -> f32 {
  let height = length(p) - ${f(seaRadiusOf(plan))};
  let bank = frame.woodMist;
  if (bank.x <= 0.0 || height > bank.y + bank.z + bank.w) {
    return 0.0;
  }
  let inland = max(${countryWgsl(forest, plan.seed)} - ${f(HABITATS.forestFrom)}, ${countryWgsl(valley, plan.seed)});
  let coast = 1.0 - smoothstep(${WOOD_MIST.edge.map(f).join(', ')}, inland);
  let rolling = bank.y + bank.z * gradientNoise3(p * ${f(1 / MIST_BANK.across)} + frame.clouds.xyz * 3.0, 62u) + 0.4 * bank.z * gradientNoise3(p * ${f(3 / MIST_BANK.across)}, 63u);
  return ${f(WOOD_MIST.thicker)} * bank.x * coast * smoothstep(-bank.w, bank.w, rolling - height) * mix(${f(WOOD_MIST.leastNear)}, 1.0, smoothstep(${WOOD_MIST.drawsBack.map(f).join(', ')}, metres));
}
`;
}
