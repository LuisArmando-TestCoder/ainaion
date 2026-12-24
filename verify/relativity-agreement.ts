/** @central Holds what the GPU makes of near light speed to the CPU's: where light comes from, how its waves arrive and the colour it is shown in. */
import { dopplerAt, RELATIVITY_WGSL, restOf, shownLight } from '../src/engine/world/relativity.ts';
import type { Vec3 } from '../src/engine/math/vec3.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 2048;
const TOWARD: Vec3 = [0, 0, 1];

export interface RelativityAgreement {
  readonly samples: number;
  readonly waysApart: number;
  readonly lightApart: number;
}

export async function measureRelativityAgreement(): Promise<RelativityAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) {
    const deep = 2 * ((i * 0.7548777) % 1) - 1;
    points.set([Math.sqrt(1 - deep * deep), 0, deep, 0.85 * ((i * 0.5698403) % 1)], i * 4);
  }
  const toward = `vec3f(${TOWARD.map((value) => value.toFixed(1)).join(', ')})`;
  const ways = await runOverPoints(device, RELATIVITY_WGSL, `vec4f(restOf(point.xyz, ${toward}, point.w), dopplerAt(point.xyz, ${toward}, point.w))`, points);
  const lights = await runOverPoints(device, RELATIVITY_WGSL, `vec4f(shownLight(dopplerAt(point.xyz, ${toward}, point.w)), 1.0)`, points);
  let [waysApart, lightApart] = [0, 0];
  for (let i = 0; i < SAMPLES; i++) {
    const [x, y, z, beta] = points.subarray(i * 4, i * 4 + 4) as unknown as [number, number, number, number];
    const doppler = dopplerAt([x, y, z], TOWARD, beta);
    [...restOf([x, y, z], TOWARD, beta), doppler].forEach((value, axis) => (waysApart = Math.max(waysApart, Math.abs(value - ways[i * 4 + axis]!))));
    shownLight(doppler).forEach((value, axis) => (lightApart = Math.max(lightApart, Math.abs(value - lights[i * 4 + axis]!) / Math.max(value, 1))));
  }
  return { samples: SAMPLES, waysApart, lightApart };
}

declare global {
  interface Window {
    measureRelativityAgreement?: typeof measureRelativityAgreement;
  }
}

window.measureRelativityAgreement = measureRelativityAgreement;
