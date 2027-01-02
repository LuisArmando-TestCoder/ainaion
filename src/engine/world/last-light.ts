/** @central The last light of the sun on whatever stands on a planet wider than the first one: trees, plants, rocks, walls and clouds alike. The air of such a planet is thin beside its hills, so a low sun is looked up at the height it would have on the first planet, or a hilltop would stand in white daylight until the sun is gone. Then the light fades before night begins, later the higher something stands, since it looks farther over the edge. A planet gives its own LastLight in its shape; one without keeps the plain sun. The WGSL twin is part of `sunLightAt`. */
import { smoothstep } from '../math/smoothstep.ts';

export interface LastLight {
  readonly thickAirFrom: readonly [number, number];
  readonly waitsForHorizon: number;
  readonly fades: readonly [number, number];
}

export const NO_LAST_LIGHT: LastLight = { thickAirFrom: [-3, -2], waitsForHorizon: 0, fades: [2, 3] };

export function lastLightShare({ waitsForHorizon, fades }: LastLight, radius: number, elevation: number, metresUp: number): number {
  return 1 - smoothstep(...fades, -elevation - waitsForHorizon * Math.sqrt((2 * Math.max(metresUp, 0)) / radius));
}

const f = (value: number): string => value.toFixed(4);

export const lastLightWgsl = ({ thickAirFrom, waitsForHorizon, fades }: LastLight, airShare: number): string => `
const BALL_AIR_SHARE = ${airShare.toExponential(6)};

fn thickAir(elevation: f32) -> f32 {
  return 1.0 - smoothstep(${thickAirFrom.map(f).join(', ')}, elevation);
}

fn lastLight(elevation: f32, metresUp: f32) -> f32 {
  return 1.0 - smoothstep(${fades.map(f).join(', ')}, -elevation - ${f(waitsForHorizon)} * sqrt(2.0 * max(metresUp, 0.0) / PLANET_RADIUS));
}
`;
