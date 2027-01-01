/** @central How a small light melts into the distance. It is never drawn narrower than `leastPixels` and spreads the same light over that width, so it grows faint and does not flicker. The air takes its light a little at a time, the blue first, and softens it into a wider glow. Sown lights thin out with distance, each at an edge of its own, so no ring ever shows where they end; the ones that stay carry some of the light of those that went (`gathers`). */
import { smoothstep } from '../../math/smoothstep.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';

export interface LightAfar {
  readonly size: number;
  readonly leastPixels: number;
  readonly airMetres: number;
  readonly airTakes: readonly [number, number, number];
  readonly softens: number;
  readonly gathers: { readonly from: number; readonly to: number; readonly times: number };
  readonly edge: { readonly nearest: number; readonly fades: number };
}

export function lightAfar({ size, leastPixels, airMetres, airTakes, softens, gathers }: LightAfar, away: number, metresPerPixel: number): number {
  const taken = 1 - Math.exp(-away / airMetres);
  const wide = Math.max(size, metresPerPixel * leastPixels) * (1 + softens * taken);
  const gathered = 1 + (gathers.times - 1) * smoothstep(gathers.from, gathers.to, away);
  return (size / wide) ** 2 * gathered * Math.exp((-away * airTakes[0]) / airMetres);
}

export function keptWithin({ edge }: LightAfar, metres: number, reach: number, own: number): number {
  const gone = reach * (edge.nearest + (1 - edge.nearest) * own);
  return 1 - smoothstep(gone * (1 - edge.fades), gone, metres);
}

export const lightAfarWgsl = ({ size, leastPixels, airMetres, airTakes, softens, gathers, edge }: LightAfar): string => `
struct LightAfar {
  wide: f32,
  light: vec3f,
}

fn lightAfar(away: f32, metresPerPixel: f32) -> LightAfar {
  let taken = 1.0 - exp(-away / ${f(airMetres)});
  let wide = max(${f(size)}, metresPerPixel * ${f(leastPixels)}) * (1.0 + ${f(softens)} * taken);
  let spread = ${f(size)} / wide;
  let gathered = mix(1.0, ${f(gathers.times)}, smoothstep(${f(gathers.from)}, ${f(gathers.to)}, away));
  return LightAfar(wide, spread * spread * gathered * exp(-away / ${f(airMetres)} * ${vec3(airTakes)}));
}

fn keptWithin(metres: f32, reach: f32, own: f32) -> f32 {
  let gone = reach * mix(${f(edge.nearest)}, 1.0, own);
  return 1.0 - smoothstep(gone * ${f(1 - edge.fades)}, gone, metres);
}
`;
