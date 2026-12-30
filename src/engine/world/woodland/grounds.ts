/** @central The ground that each storybook wood lays under its grass, so a blade, which takes the colour of its ground, matches the leaves above it: deep moss in the old forest, dry gold in the valley and russet green under the autumn crown. A recipe takes `groundsUnder` its own radius as its `grounds`. */
import type { GroundTone } from '../meadow-paint.ts';
import { gradientNoise3, smoothstep } from '../noise.ts';
import { type Reading, twin } from '../planet-recipe.ts';
import { AUTUMN_CROWN } from './autumn-crown.ts';
import { countryAt, HABITATS } from './habitats.ts';

export const WOOD_GROUNDS = {
  fades: 34,
  forest: { shade: [0.05, 0.088, 0.02], sunny: [0.115, 0.15, 0.032], afar: { shade: [0.058, 0.094, 0.024], sunny: [0.1, 0.14, 0.036] } },
  valley: { shade: [0.082, 0.1, 0.022], sunny: [0.185, 0.175, 0.038], afar: { shade: [0.074, 0.1, 0.027], sunny: [0.118, 0.142, 0.04] } },
  crown: { shade: [0.05, 0.036, 0.011], sunny: [0.135, 0.072, 0.02], afar: { shade: [0.062, 0.066, 0.02], sunny: [0.11, 0.1, 0.028] } },
} as const;

const f = (value: number): string => value.toFixed(6);

const metresInto = (metres: number, salt: number, radius: number, seed: number): string => `gradientNoise3(up * ${f(radius / metres)}, ${(seed + salt) >>> 0}u) * ${f(metres * HABITATS.steep)}`;

function within(called: string, salt: number, from: number, radius: number): Reading {
  const across = radius / HABITATS.metres;
  const swing = HABITATS.metres * HABITATS.steep;
  const { fades } = WOOD_GROUNDS;
  return twin(called, (up, seed) => smoothstep(-fades, fades, gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt) * swing - from), (seed) => `
fn ${called}(up: vec3f) -> f32 {
  return smoothstep(${f(-fades)}, ${f(fades)}, ${metresInto(HABITATS.metres, salt, radius, seed)} - ${f(from)});
}
`);
}

export function underCrown(radius: number): Reading {
  const { fades } = WOOD_GROUNDS;
  const { half, countryMetres, countryFrom, salt } = AUTUMN_CROWN;
  return twin('underCrown', (up, seed) => smoothstep(-fades, fades, countryAt(up, radius, seed).toCrown), (seed) => `
fn underCrown(up: vec3f) -> f32 {
  let band = ${f(half)} - abs(${metresInto(HABITATS.metres, HABITATS.salts[0], radius, seed)} - ${f(HABITATS.forestFrom)});
  if (band <= ${f(-fades)}) {
    return 0.0;
  }
  return smoothstep(${f(-fades)}, ${f(fades)}, min(band, ${metresInto(countryMetres, salt, radius, seed)} - ${f(countryFrom)}));
}
`);
}

export const underForest = (radius: number): Reading => within('underForest', HABITATS.salts[0], HABITATS.forestFrom, radius);

export function groundsUnder(radius: number): readonly GroundTone[] {
  return [
    { where: within('underValley', HABITATS.salts[1], 0, radius), ...WOOD_GROUNDS.valley },
    { where: underForest(radius), ...WOOD_GROUNDS.forest },
    { where: underCrown(radius), ...WOOD_GROUNDS.crown },
  ];
}
