/** @central The light that drops of water throw back toward the sun, for any wet air under any sun. Each color leaves a drop at its own greatest angle from the point opposite the sun: just inside it the light is brightest and thins out slowly toward the middle, outside it there is none. So the colors overlap, the inside of the bow is paler than the sky and the outside is not. The disc of the sun and small drops blur every edge by `blurs` degrees. A second bow of light turned twice stands farther out with its colors the other way round, and the air between the two is dark. `bowAt` takes the cosine between the look and the way of the light, and answers with a color to be multiplied by the sunlight and by how much wet air is lit. */
import { f, vec3 } from '../math/wgsl-values.ts';

export const RAINBOW = {
  first: { edges: [42.35, 41.55, 40.65], blurs: 0.42, inward: 0.75, gain: 1 },
  second: { edges: [50.4, 51.6, 53.2], blurs: 0.75, inward: 1.3, gain: 0.3 },
  degrees: 57.29578,
} as const;

const R = RAINBOW;

export const RAINBOW_WGSL = `
fn bowBand(inside: vec3f, blurs: f32, inward: f32) -> vec3f {
  let rises = 1.0 / (1.0 + exp(clamp(-inside / blurs, vec3f(-30.0), vec3f(30.0))));
  let thins = 1.0 + max(inside, vec3f(0.0)) / inward;
  return rises / (thins * sqrt(thins));
}

fn bowAt(alongLight: f32) -> vec3f {
  let away = acos(clamp(alongLight, -1.0, 1.0)) * ${f(R.degrees)};
  let first = bowBand(${vec3(R.first.edges)} - away, ${f(R.first.blurs)}, ${f(R.first.inward)}) * ${f(R.first.gain)};
  let second = bowBand(away - ${vec3(R.second.edges)}, ${f(R.second.blurs)}, ${f(R.second.inward)}) * ${f(R.second.gain)};
  return first + second;
}
`;
