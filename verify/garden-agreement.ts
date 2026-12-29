import { createRng } from '../src/engine/rng/rng.ts';
import { EAST_OF_WGSL } from '../src/engine/techniques/index.ts';
import { GARDENS, gardenSites } from '../src/engine/world/garden-sites.ts';
import { GARDEN_GROUNDS, gardenAt } from '../src/engine/world/garden.ts';
import { FIRST_PLANET } from '../src/engine/world/planets/first-planet.ts';
import { gardenWgsl } from '../src/engine/world/garden.wgsl.ts';
import { PLANET } from '../src/engine/world/terrain-params.ts';
import { WORLD_WGSL } from '../src/engine/world/world.wgsl.ts';
import { runOverPoints } from './run-points.ts';

const PER_GARDEN = 256;
const AROUND = 1.3;

function pointsInGardens(seed: number): Float32Array {
  const random = createRng(seed + 199);
  const sites = gardenSites(seed);
  const points = new Float32Array(sites.length * PER_GARDEN * 4);
  sites.forEach((site, index) => {
    for (let sample = 0; sample < PER_GARDEN; sample++) {
      const x = (random() * 2 - 1) * GARDENS.radius * AROUND;
      const y = (random() * 2 - 1) * GARDENS.radius * AROUND;
      const raw = [0, 1, 2].map((axis) => site.centre[axis]! + site.east[axis]! * x + site.north[axis]! * y);
      const scale = PLANET.radius / Math.hypot(raw[0]!, raw[1]!, raw[2]!);
      points.set([Math.fround(raw[0]! * scale), Math.fround(raw[1]! * scale), Math.fround(raw[2]! * scale), 0], (index * PER_GARDEN + sample) * 4);
    }
  });
  return points;
}

export interface GardenAgreement {
  readonly samples: number;
  readonly inGardens: number;
  readonly disagreeing: number;
}

export async function measureGardenAgreement(seed: number): Promise<GardenAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = pointsInGardens(seed);
  const gpu = await runOverPoints(device, `${WORLD_WGSL}\n${EAST_OF_WGSL}\nconst SEED: u32 = ${seed >>> 0}u;\n${gardenWgsl(FIRST_PLANET)}`, 'vec4f(gardenAt(point.xyz), 0.0, 0.0)', points);
  const samples = points.length / 4;
  let disagreeing = 0;
  let inGardens = 0;
  for (let i = 0; i < samples; i++) {
    const cpu = gardenAt([points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!], seed);
    const sameGround = GARDEN_GROUNDS.indexOf(cpu.ground) === gpu[i * 4];
    const sameSpecies = cpu.ground !== 'bed' || Math.abs(cpu.species - gpu[i * 4 + 1]!) < 0.01;
    if (cpu.ground !== 'outside') inGardens++;
    if (!sameGround || !sameSpecies) disagreeing++;
  }
  return { samples, inGardens, disagreeing };
}

declare global {
  interface Window {
    measureGardenAgreement?: typeof measureGardenAgreement;
  }
}

window.measureGardenAgreement = measureGardenAgreement;
