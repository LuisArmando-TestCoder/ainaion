/** @central The ground that each storybook wood lays under its grass, so a blade, which takes the colour of its ground, matches the leaves above it: deep moss in the old forest and dry gold in the valley of autumn crowns. A recipe takes `groundsUnder` its own radius as its `grounds`. */
import type { GroundTone } from '../meadow-paint.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import { type Reading, twin } from '../planet-recipe.ts';
import { HABITATS } from './habitats.ts';

export const WOOD_GROUNDS = {
  fades: 34,
  forest: { shade: [0.03, 0.062, 0.022], sunny: [0.085, 0.125, 0.034] },
  valley: { shade: [0.1, 0.095, 0.022], sunny: [0.235, 0.18, 0.045] },
} as const;

const f = (value: number): string => value.toFixed(6);

function within(called: string, salt: number, from: number, radius: number): Reading {
  const across = radius / HABITATS.metres;
  const swing = HABITATS.metres * HABITATS.steep;
  const { fades } = WOOD_GROUNDS;
  return twin(called, (up, seed) => smoothstep(-fades, fades, gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt) * swing - from), (seed) => `
fn ${called}(up: vec3f) -> f32 {
  return smoothstep(${f(-fades)}, ${f(fades)}, gradientNoise3(up * ${f(across)}, ${(seed + salt) >>> 0}u) * ${f(swing)} - ${f(from)});
}
`);
}

export function groundsUnder(radius: number): readonly GroundTone[] {
  const [forest, valley] = HABITATS.salts;
  return [
    { where: within('underValley', valley, 0, radius), ...WOOD_GROUNDS.valley },
    { where: within('underForest', forest, HABITATS.forestFrom, radius), ...WOOD_GROUNDS.forest },
  ];
}
