/** @central Compares the trails that keep the plants of the woods away with the trails that the card paints on the ground, and the country where the coast begins with the country that the card covers in mist: they must lie in the same place, or a tree would stand on a path and the mist over the forest. */
import { trailsWgsl } from '../src/engine/gpu/shaders/ground-map.wgsl.ts';
import { inlandWgsl } from '../src/engine/gpu/shaders/wood-mist.wgsl.ts';
import { GROUND_MAP } from '../src/engine/world/ground-map.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import { countryAt, trailMetresOf } from '../src/engine/world/woodland/index.ts';
import { normalize } from '../src/engine/math/vec3.ts';
import { COMPARED } from './compared-planets.ts';
import { answeredOnCard, groundPoints, SAMPLES } from './points-on-card.ts';

export async function measureTrailAgreement(seed: number): Promise<{ readonly near: number; readonly metresApart: number; readonly coastApart: number }> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const plan = { recipe: COMPARED.voluna, seed };
  const points = groundPoints(plan);
  const painted = await answeredOnCard(await adapter.requestDevice(), points, `${worldWgsl(plan.recipe)}
const SEED: u32 = ${seed >>> 0}u;
${trailsWgsl(plan)}
${inlandWgsl(seed)}`, 'vec4f(trailMetresAt(normalize(p)), metresInland(normalize(p) * PLANET_RADIUS), 0.0, 0.0)');
  const { radius } = plan.recipe.shape;
  const kept = trailMetresOf(radius, seed);
  const spots = Array.from({ length: SAMPLES }, (_, index) => normalize([points[index * 4]!, points[index * 4 + 1]!, points[index * 4 + 2]!]));
  const coastApart = spots.reduce((most, up, index) => {
    const { toForest, toValley } = countryAt(up, radius, seed);
    return Math.max(most, Math.abs(Math.max(toForest, toValley) - painted[index * 4 + 1]!));
  }, 0);
  const apart = spots.map((up, index) => {
    const isOpen = (plan.recipe.woodsOpen?.measure(up, seed) ?? 1) === 1;
    return { metres: kept(up), isOpen, painted: painted[index * 4]! };
  }).filter(({ metres, isOpen }) => isOpen && metres < GROUND_MAP.reach);
  return { near: apart.length, metresApart: apart.reduce((most, { metres, painted: seen }) => Math.max(most, Math.abs(metres - seen)), 0), coastApart };
}

declare global {
  interface Window {
    measureTrailAgreement?: typeof measureTrailAgreement;
  }
}

window.measureTrailAgreement = measureTrailAgreement;
