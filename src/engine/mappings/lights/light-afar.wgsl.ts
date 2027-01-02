/** @central How a small light melts into the distance. It is never drawn narrower than `leastPixels` and spreads the same light over that width, so it grows faint and does not flicker. Its light fades exponentially with its distance from the camera, by a factor e every `airMetres`, the blue first, and the air softens it into a wider glow; nothing makes up for what is lost, or the far ones would stand as a band of equal dots. Sown lights thin out with distance, each at an edge of its own, so no ring ever shows where they end. `lessFaintest` takes the faintest light the eye can tell off every light, so one that is left out had already come down to nothing. */
import { smoothstep } from '../../math/smoothstep.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';

export interface LightAfar {
  readonly size: number;
  readonly leastPixels: number;
  readonly airMetres: number;
  readonly airTakes: readonly [number, number, number];
  readonly softens: number;
  readonly edge: { readonly nearest: number; readonly fades: number };
}

export function lightAfar({ size, leastPixels, airMetres, airTakes, softens }: LightAfar, away: number, metresPerPixel: number): number {
  const taken = 1 - Math.exp(-away / airMetres);
  const wide = Math.max(size, metresPerPixel * leastPixels) * (1 + softens * taken);
  return (size / wide) ** 2 * Math.exp((-away * airTakes[0]) / airMetres);
}

export function keptWithin({ edge }: LightAfar, metres: number, reach: number, own: number): number {
  const gone = reach * (edge.nearest + (1 - edge.nearest) * own);
  return 1 - smoothstep(gone * (1 - edge.fades), gone, metres);
}

export const lightAfarWgsl = ({ size, leastPixels, airMetres, airTakes, softens, edge }: LightAfar): string => `
struct LightAfar {
  wide: f32,
  light: vec3f,
}

fn lightAfar(away: f32, metresPerPixel: f32) -> LightAfar {
  let taken = 1.0 - exp(-away / ${f(airMetres)});
  let wide = max(${f(size)}, metresPerPixel * ${f(leastPixels)}) * (1.0 + ${f(softens)} * taken);
  let spread = ${f(size)} / wide;
  return LightAfar(wide, spread * spread * exp(-away / ${f(airMetres)} * ${vec3(airTakes)}));
}

fn lessFaintest(light: vec3f, faintest: f32) -> vec3f {
  let brightest = max(light.r, max(light.g, light.b));
  return light * max(1.0 - faintest / max(brightest, 1e-9), 0.0);
}

fn keptWithin(metres: f32, reach: f32, own: f32) -> f32 {
  let gone = reach * mix(${f(edge.nearest)}, 1.0, own);
  return 1.0 - smoothstep(gone * ${f(1 - edge.fades)}, gone, metres);
}
`;
