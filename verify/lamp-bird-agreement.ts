import { sunDirection, DAY_SECONDS } from '../src/engine/world/sky.ts';
import { LAMP_BIRD_WGSL, lampBirdPose } from '../src/engine/world/lamp-birds.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 2048;
const TURN = 0.7;
const UP = [0.8, 0.36, -0.48] as const;
const UP_WGSL = `vec3f(${UP.join(', ')})`;

export interface LampBirdAgreement {
  readonly samples: number;
  readonly metresApart: number;
  readonly foldApart: number;
}

export async function measureLampBirdAgreement(): Promise<LampBirdAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) points.set([...sunDirection((i / SAMPLES) * DAY_SECONDS), (i * 0.618034) % 1], i * 4);
  const pose = `lampBirdPose(point.xyz, ${UP_WGSL}, ${TURN}, point.w)`;
  const gpu = await runOverPoints(device, LAMP_BIRD_WGSL, `vec4f(${pose}.offset, ${pose}.fold)`, points);
  let metresApart = 0;
  let foldApart = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const at = i * 4;
    const cpu = lampBirdPose([points[at]!, points[at + 1]!, points[at + 2]!], UP, TURN, points[at + 3]!);
    cpu.offset.forEach((value, axis) => (metresApart = Math.max(metresApart, Math.abs(value - gpu[at + axis]!))));
    foldApart = Math.max(foldApart, Math.abs(cpu.fold - gpu[at + 3]!));
  }
  return { samples: SAMPLES, metresApart, foldApart };
}

declare global {
  interface Window {
    measureLampBirdAgreement?: typeof measureLampBirdAgreement;
  }
}

window.measureLampBirdAgreement = measureLampBirdAgreement;
