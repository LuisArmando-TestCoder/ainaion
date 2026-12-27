/** @central Compares the trails that keep the plants of the woods away with the trails that the card paints on the ground, and the country where the coast begins with the country that the card covers in mist: they must lie in the same place, or a tree would stand on a path and the mist over the forest. */
import { trailsWgsl } from '../src/engine/gpu/shaders/ground-map.wgsl.ts';
import { trailRows } from '../src/engine/gpu/line-rows.ts';
import { inlandWgsl } from '../src/engine/gpu/shaders/wood-mist.wgsl.ts';
import { GROUND_MAP } from '../src/engine/world/ground-map.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import { countryAt, trailMetresOf } from '../src/engine/world/woodland/index.ts';
import { normalize, scale, type Vec3 } from '../src/engine/math/vec3.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import type { PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { directionIn } from '../src/engine/world/rivers/index.ts';
import { COMPARED } from './compared-planets.ts';
import { answeredOnCard, groundPoints, SAMPLES } from './points-on-card.ts';

const BESIDE_LOOPS = { share: 0.25, within: 5 } as const;

function besideTheLoops({ recipe: { trails, rivers, shape }, seed }: PlanetPlan): readonly Vec3[] {
  if (!trails || !rivers) return [];
  const dice = createRng(seed + 7);
  const steps = trails.webOf(seed).loops.flatMap(({ line }) => line);
  const aside = (): number => (dice() * 2 - 1) * BESIDE_LOOPS.within;
  return Array.from({ length: SAMPLES * BESIDE_LOOPS.share }, () => {
    const [x, z] = steps[Math.floor(dice() * steps.length)]!;
    return scale(directionIn(rivers.country, [x + aside(), z + aside()]), shape.radius);
  });
}

export async function measureTrailAgreement(seed: number): Promise<{ readonly near: number; readonly metresApart: number; readonly coastApart: number }> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const plan = { recipe: COMPARED.voluna, seed };
  const points = groundPoints(plan);
  besideTheLoops(plan).forEach((place, index) => points.set(place, index * 4));
  const device = await adapter.requestDevice();
  const painted = await answeredOnCard(device, points, `${worldWgsl(plan.recipe)}
const SEED: u32 = ${seed >>> 0}u;
${trailsWgsl(plan)}
${inlandWgsl(seed)}`, 'vec4f(trailMetresAt(normalize(p)), metresInland(normalize(p) * PLANET_RADIUS), 0.0, 0.0)', [trailRows(device, plan)]);
  const { radius } = plan.recipe.shape;
  const kept = trailMetresOf(plan);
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
