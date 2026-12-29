import { type Vec3 } from '../src/engine/math/vec3.ts';
import { GIANT_PRINT_WGSL, type GiantPrint, pressedBy, SOLE_NAMES } from '../src/engine/world/giant-print.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 4096;
const HEIGHT = 80;
const RADIUS = 430;
const REACH = 7;
const DEPTH = 0.76;
const RIM = 0.8;
const LEVELS = [0.3, -0.2] as const;

export interface GiantPrintAgreement {
  readonly samples: number;
  readonly pressed: number;
  readonly metresApart: number;
}

export async function measureGiantPrintAgreement(): Promise<GiantPrintAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) points.set([(((i * 0.7548777) % 1) * 2 - 1) * REACH, RADIUS, (((i * 0.5698403) % 1) * 2 - 1) * REACH, i % SOLE_NAMES.length], i * 4);
  const print = `GiantPrint(vec4f(0.0, ${RADIUS}.0, 0.0, ${DEPTH}), vec4f(1.0, 0.0, 0.0, point.w), vec4f(${RIM}, ${HEIGHT}.0, ${LEVELS.join(', ')}))`;
  const gpu = await runOverPoints(device, GIANT_PRINT_WGSL, `vec4f(pressedBy(${print}, point.xyz))`, points);
  let pressed = 0;
  let metresApart = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const at: Vec3 = [points[i * 4]!, points[i * 4 + 1]!, points[i * 4 + 2]!];
    const own: GiantPrint = { at: [0, RADIUS, 0], forward: [1, 0, 0], sole: SOLE_NAMES[points[i * 4 + 3]!]!, depth: DEPTH, rim: RIM, height: HEIGHT, levels: LEVELS };
    const cpu = pressedBy(own, at);
    if (cpu < -DEPTH / 4) pressed += 1;
    metresApart = Math.max(metresApart, Math.abs(cpu - gpu[i * 4]!));
  }
  return { samples: SAMPLES, pressed, metresApart };
}

declare global {
  interface Window {
    measureGiantPrintAgreement?: typeof measureGiantPrintAgreement;
  }
}

window.measureGiantPrintAgreement = measureGiantPrintAgreement;
