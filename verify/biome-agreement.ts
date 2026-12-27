import { riverRowsIfAny } from '../src/engine/gpu/line-rows.ts';
import { biomeWgsl } from '../src/engine/gpu/shaders/biome.wgsl.ts';
import { biomesOf, type Point } from '../src/engine/world/biome.ts';
import type { PlanetPlan } from '../src/engine/world/planet-recipe.ts';
import { worldWgsl } from '../src/engine/world/world.wgsl.ts';
import { type Compared, COMPARED } from './compared-planets.ts';
import { answeredOnCard, groundPoints, SAMPLES } from './points-on-card.ts';

const asRead = ({ recipe, seed }: PlanetPlan): string => `${worldWgsl(recipe)}
const SEED: u32 = ${seed >>> 0}u;
${biomeWgsl({ recipe, seed })}
fn weightsAt(p: vec3f) -> vec4f {
  let biome = biomeAt(p, normalize(p));
  return vec4f(biome.rock, biome.snow, biome.meadow, biome.sand);
}`;

export async function measureBiomeAgreement(seed: number, planet: Compared = 'first'): Promise<{ readonly samples: number; readonly weightError: number }> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const plan = { recipe: COMPARED[planet], seed };
  const { biomeAt } = biomesOf(plan.recipe);
  const points = groundPoints(plan);
  const gpu = await answeredOnCard(device, points, asRead(plan), 'weightsAt(p)', riverRowsIfAny(device, plan));
  let weightError = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const p: Point = [points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!];
    const radius = Math.hypot(...p);
    const cpu = biomeAt(p, [p[0] / radius, p[1] / radius, p[2] / radius], seed);
    [cpu.rock, cpu.snow, cpu.meadow, cpu.sand].forEach((weight, k) => (weightError = Math.max(weightError, Math.abs(weight - gpu[i * 4 + k]!))));
  }
  return { samples: SAMPLES, weightError };
}

declare global {
  interface Window {
    measureBiomeAgreement?: typeof measureBiomeAgreement;
  }
}

window.measureBiomeAgreement = measureBiomeAgreement;
