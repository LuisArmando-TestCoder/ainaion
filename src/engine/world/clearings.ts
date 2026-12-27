/** @central The clearings of a wood, los claros: wide open places where nothing stands but the heavy grass. One wide and soft layer of noise opens them, far apart, and `inClearing` is 1 in the open and 0 in the wood with a soft edge between. Whatever grows takes it away from its own thickness, and the paths of the wood lead from one clearing to the next. `opens` says how high the noise must stand for the wood to begin to open and to be fully open: raise both for fewer clearings. */
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3, smoothstep } from './noise.ts';
import { type Reading, twin } from './planet-recipe.ts';

export interface Clearings {
  readonly metres: number;
  readonly opens: readonly [number, number];
  readonly salt: number;
}

const f = (value: number): string => value.toFixed(7);

export function clearingsIn({ metres, opens, salt }: Clearings, radius: number): Reading {
  const measure = (up: Vec3, seed: number): number => smoothstep(...opens, gradientNoise3((up[0] * radius) / metres, (up[1] * radius) / metres, (up[2] * radius) / metres, seed + salt));
  return twin('inClearing', measure, (seed) => `
fn inClearing(up: vec3f) -> f32 {
  return smoothstep(${opens.map(f).join(', ')}, gradientNoise3(up * ${f(radius)} / ${f(metres)}, ${(seed + salt) >>> 0}u));
}
`);
}
