/** @central Holds the fog that the picture draws to the fog that the tests measure: at places in and round the great pit and over the land, how far apart are the two shares, and in how many of them does the fog end softly? */
import { LAND_FOG_WGSL } from '../src/engine/gpu/shaders/land-fog.wgsl.ts';
import { createRng } from '../src/engine/rng/rng.ts';
import { DOLINE } from '../src/engine/world/roots/far-cave.ts';
import { landFogShare } from '../src/engine/world/roots/land-fog.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 4096;
const SPREADS = [340, 330, 300] as const;
const FROM = [DOLINE.at[0] - 120, -130, DOLINE.at[1] - 150] as const;
const STANDS_IN = `
struct Frame { camera: vec4f }
struct Roots { across: vec4f, skyFill: vec4f, sunlight: vec4f, sunWay: vec4f }
const frame = Frame(vec4f(0.0));
const roots = Roots(vec4f(0.0), vec4f(0.0), vec4f(0.0), vec4f(0.0));
fn grainAt(p: vec3f) -> f32 { return 0.5; }
fn saltAt(spot: vec2f) -> f32 { return 0.0; }
`;

export interface LandFogAgreement {
  readonly samples: number;
  readonly partly: number;
  readonly sharesApart: number;
}

export async function measureLandFogAgreement(): Promise<LandFogAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const random = createRng(41);
  const points = Float32Array.from({ length: SAMPLES * 4 }, (_, index) => (index % 4 === 3 ? random() : FROM[index % 4]! + random() * SPREADS[index % 4]!));
  const drawn = await runOverPoints(device, `${STANDS_IN}${LAND_FOG_WGSL}`, 'vec4f(fogEatenBy(point.xyz, fogPlaceOf(point.xyz), point.w), 0.0, 0.0, 0.0)', points);
  let [partly, sharesApart] = [0, 0];
  for (let index = 0; index < SAMPLES; index++) {
    const [x, y, z, billow] = points.subarray(index * 4, index * 4 + 4) as unknown as readonly [number, number, number, number];
    const share = landFogShare([x, y, z], billow);
    if (share > 0.02 && share < 0.45) partly += 1;
    sharesApart = Math.max(sharesApart, Math.abs(share - drawn[index * 4]!));
  }
  return { samples: SAMPLES, partly, sharesApart };
}

declare global {
  interface Window {
    measureLandFogAgreement?: typeof measureLandFogAgreement;
  }
}

window.measureLandFogAgreement = measureLandFogAgreement;
