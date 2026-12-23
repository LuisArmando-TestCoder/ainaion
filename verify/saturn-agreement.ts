/** @central Holds the GPU's rings and bent light to the CPU's: optical depth, layer brightness, ring drift and the way a ray leaves the black hole. */
import { BENT_RAY_WGSL, bentRay, BLACK_HOLE } from '../src/engine/world/black-hole.ts';
import { driftSpeed, ringLight, ringOpticalDepth, SATURN_WGSL } from '../src/engine/world/saturn.ts';
import { alongAt, METEORITES, strandPlace, STRAND_WGSL } from '../src/engine/world/meteorites.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 2048;

export interface SaturnAgreement {
  readonly samples: number;
  readonly ringsApart: number;
  readonly raysApart: number;
  readonly rocksMetresApart: number;
}

const spread = (index: number, step: number): number => (index * step) % 1;

export async function measureSaturnAgreement(): Promise<SaturnAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) points.set([70000 + 75000 * (i / SAMPLES), 0.05 + 3 * spread(i, 0.7548777), 0.02 + 0.9 * spread(i, 0.5698403), 1.2 + 14 * spread(i, 0.618034)], i * 4);
  const rings = await runOverPoints(device, SATURN_WGSL, 'vec4f(ringOpticalDepth(point.x, 40.0), ringLight(point.y, 0.45, point.z, true), ringLight(point.y, 0.45, point.z, false), driftSpeed((point.x - 105000.0) * 0.5) / 100.0)', points);
  const rays = await runOverPoints(device, BENT_RAY_WGSL, `bentRay(vec3f(-${BLACK_HOLE.reach}.0, point.w, 0.0), vec3f(1.0, 0.0, 0.0))`, points);
  let ringsApart = 0;
  let raysApart = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const [radius, depth, slope, impact] = points.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number];
    const cpu = [ringOpticalDepth(radius, 40), ringLight(depth, 0.45, slope, true), ringLight(depth, 0.45, slope, false), driftSpeed((radius - 105000) * 0.5) / 100];
    cpu.forEach((value, axis) => (ringsApart = Math.max(ringsApart, Math.abs(value - rings[i * 4 + axis]!))));
    const ray = bentRay([-BLACK_HOLE.reach, impact, 0], [1, 0, 0]);
    const nearCritical = Math.abs(impact - 2.6) < 0.3;
    if (nearCritical) continue;
    if (ray.captured !== rays[i * 4 + 3]! > 0.5) raysApart = Infinity;
    if (!ray.captured) ray.direction.forEach((value, axis) => (raysApart = Math.max(raysApart, Math.abs(value - rays[i * 4 + axis]!))));
  }
  const strand = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) strand.set([(2 * spread(i, 0.7548777) - 1) * METEORITES.halfWidthMetres, (2 * spread(i, 0.5698403) - 1) * METEORITES.reachMetres, 60 * spread(i, 0.618034) - 30, 300 * spread(i, 0.4142135)], i * 4);
  const rocks = await runOverPoints(device, `${SATURN_WGSL}${STRAND_WGSL}`, 'vec4f(strandPlace(point.x, alongAt(point.x, point.y, point.w), point.z), 0.0)', strand);
  let rocksMetresApart = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const [offset, start, height, seconds] = strand.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number];
    strandPlace(offset, alongAt(offset, start, seconds), height).forEach((value, axis) => (rocksMetresApart = Math.max(rocksMetresApart, Math.abs(value - rocks[i * 4 + axis]!))));
  }
  return { samples: SAMPLES, ringsApart, raysApart, rocksMetresApart };
}

declare global {
  interface Window {
    measureSaturnAgreement?: typeof measureSaturnAgreement;
  }
}

window.measureSaturnAgreement = measureSaturnAgreement;
