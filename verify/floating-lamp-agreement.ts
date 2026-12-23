import { FLOATING_LAMP_WGSL, floatingLampPose } from '../src/engine/world/floating-lamps.ts';
import { runOverPoints } from './run-points.ts';

const SAMPLES = 2048;
const LATEST_SECONDS = 2000;

export interface FloatingLampAgreement {
  readonly samples: number;
  readonly metresApart: number;
  readonly liftApart: number;
}

export async function measureFloatingLampAgreement(): Promise<FloatingLampAgreement> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const points = new Float32Array(SAMPLES * 4);
  for (let i = 0; i < SAMPLES; i++) points.set([-0.2 + (i / SAMPLES) * 0.6, Math.fround(((i * 0.7548777) % 1) * LATEST_SECONDS), (i * 0.618034) % 1, 0], i * 4);
  const pose = 'floatingLampPose(point.x, point.y, point.z)';
  const gpu = await runOverPoints(device, FLOATING_LAMP_WGSL, `vec4f(${pose}.offset, ${pose}.lift)`, points);
  let metresApart = 0;
  let liftApart = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const at = i * 4;
    const cpu = floatingLampPose(points[at]!, points[at + 1]!, points[at + 2]!);
    cpu.offset.forEach((value, axis) => (metresApart = Math.max(metresApart, Math.abs(value - gpu[at + axis]!))));
    liftApart = Math.max(liftApart, Math.abs(cpu.lift - gpu[at + 3]!));
  }
  return { samples: SAMPLES, metresApart, liftApart };
}

declare global {
  interface Window {
    measureFloatingLampAgreement?: typeof measureFloatingLampAgreement;
  }
}

window.measureFloatingLampAgreement = measureFloatingLampAgreement;
