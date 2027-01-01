import { smoothstep } from '../math/smoothstep.ts';

export { erodedFbm3, fbm3, gradientNoise3, gradientNoiseDerivative3, hash3, type NoiseSample } from '../math/noise.ts';
export { smoothstep };

export function smoothMin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

export function smoothMax(a: number, b: number, k: number): number {
  return -smoothMin(-a, -b, k);
}
