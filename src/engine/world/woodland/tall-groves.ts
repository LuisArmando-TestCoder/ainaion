/** @central The tall groves of the old forest. A slow noise says where they rise, from 0 among the small trees to 1 in the middle of a grove, and everything that makes a grove follows that one reading: how tall a tree may stand, near or far, how few blades grow beneath it, how dark its ground is and how thick the haze hangs in its light. They keep to the old forest and leave the autumn crown as it is. Raise both values of `rises` for fewer groves. */
import type { Vec3 } from '../../math/vec3.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import type { ElementRule } from '../placement-rules.ts';
import { type Reading, twin } from '../planet-recipe.ts';
import { underCrown, underForest } from './grounds.ts';

export const TALL_GROVES = { metres: 80, salt: 413, rises: [0, 0.12], bladesKept: 0.45, ground: { shade: [0.03, 0.042, 0.014], sunny: [0.062, 0.078, 0.022] } } as const;

const f = (value: number): string => value.toFixed(6);

export function tallGrovesOn(radius: number): Reading {
  const { metres, salt, rises } = TALL_GROVES;
  const [forest, crown] = [underForest(radius), underCrown(radius)];
  const across = radius / metres;
  const measure = (up: Vec3, seed: number): number => smoothstep(...rises, gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt)) * forest.measure(up, seed) * (1 - crown.measure(up, seed));
  return twin('inTallGrove', measure, (seed) => `
fn inTallGrove(up: vec3f) -> f32 {
  let rises = smoothstep(${rises.map(f).join(', ')}, gradientNoise3(up * ${f(across)}, ${(seed + salt) >>> 0}u));
  if (rises <= 0.0) {
    return 0.0;
  }
  return rises * ${forest.called}(up) * (1.0 - ${crown.called}(up));
}
`, [forest, crown]);
}

export function tallestAt({ tallest = Infinity, tallestInGroves }: Pick<ElementRule, 'tallest' | 'tallestInGroves'>, inGrove: () => number): number {
  return tallestInGroves === undefined ? tallest : tallest + (tallestInGroves - tallest) * inGrove();
}
