/** @central The colours of the sky while the sun is low: gold beside the sun, rose above it, a clear blue overhead, and across from it the pink belt that rides on the shadow of the planet. A planet this small has too little air to make them by itself, so EVENING_SKY lends them to the air, the clouds, the disc of the sun and the fog. `eveningShare` says how much, for the height of the sun and of the eye. */
import { PLANET } from './terrain-params.ts';
import { smoothstep } from './noise.ts';

export const EVENING_SKY = {
  comesBelowSun: 0.34,
  fullBelowSun: 0.12,
  fadesBelowSun: -0.08,
  goneBelowSun: -0.24,
  leavesFromMetres: 45,
  goneByMetres: 100,
  lightWhenGone: 0.12,
  gold: [3.2, 1.36, 0.46],
  rose: [1.9, 0.86, 0.78],
  overhead: [0.28, 0.6, 1.25],
  belt: [0.95, 0.62, 0.86],
  earthShadow: [0.26, 0.42, 0.74],
  goldRises: 0.15,
  roseRises: 0.21,
  beltAt: 0.2,
  shadowBelow: 0.1,
  sunsideNarrows: 2,
  goldNarrows: 5,
  airMetres: 900,
  cloudSun: [3.4, 2, 1.15],
  cloudShade: [0.62, 0.46, 0.62],
  discDims: 0.4,
  starsKept: 0.12,
} as const;

export function eveningShare(elevation: number, metresUp: number): number {
  const comes = 1 - smoothstep(EVENING_SKY.fullBelowSun, EVENING_SKY.comesBelowSun, elevation);
  const stays = smoothstep(EVENING_SKY.goneBelowSun, EVENING_SKY.fadesBelowSun, elevation);
  return comes * stays * (1 - smoothstep(EVENING_SKY.leavesFromMetres, EVENING_SKY.goneByMetres, metresUp));
}

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export interface EveningHeights {
  readonly leavesFromMetres: number;
  readonly goneByMetres: number;
  readonly ground: number;
}

export const eveningSkyWgsl = ({ leavesFromMetres, goneByMetres, ground }: EveningHeights): string => `
fn eveningShare(place: vec3f, sun: vec3f) -> f32 {
  let radius = length(place);
  let elevation = dot(place, sun) / radius;
  let comes = 1.0 - smoothstep(${f(EVENING_SKY.fullBelowSun)}, ${f(EVENING_SKY.comesBelowSun)}, elevation);
  let stays = smoothstep(${f(EVENING_SKY.goneBelowSun)}, ${f(EVENING_SKY.fadesBelowSun)}, elevation);
  return comes * stays * (1.0 - smoothstep(${f(leavesFromMetres)}, ${f(goneByMetres)}, radius - ${f(ground)}));
}

fn eveningSky(direction: vec3f, up: vec3f, sun: vec3f) -> vec3f {
  let rise = max(dot(direction, up), 0.0);
  let level = normalize(sun - up * dot(sun, up));
  let along = direction - up * dot(direction, up);
  let facing = 0.5 + 0.5 * dot(along, level) / max(length(along), 0.15);
  let sunside = pow(max(facing, 0.0), ${f(EVENING_SKY.sunsideNarrows)});
  let gold = exp(-rise / ${f(EVENING_SKY.goldRises)}) * pow(max(facing, 0.0), ${f(EVENING_SKY.goldNarrows)});
  let rose = exp(-rise / ${f(EVENING_SKY.roseRises)});
  let warm = mix(${rgb(EVENING_SKY.overhead)}, ${rgb(EVENING_SKY.rose)}, rose);
  let bow = (rise - ${f(EVENING_SKY.beltAt)}) / ${f(EVENING_SKY.beltAt)};
  let belt = mix(${rgb(EVENING_SKY.overhead)}, ${rgb(EVENING_SKY.belt)}, exp(-bow * bow * 2.0));
  let cool = mix(${rgb(EVENING_SKY.earthShadow)}, belt, smoothstep(0.0, ${f(EVENING_SKY.shadowBelow)}, rise));
  let day = mix(${f(EVENING_SKY.lightWhenGone)}, 1.0, smoothstep(${f(EVENING_SKY.goneBelowSun)}, ${f(EVENING_SKY.fullBelowSun)}, dot(up, sun)));
  return mix(mix(cool, warm, sunside), ${rgb(EVENING_SKY.gold)}, gold) * day;
}
`;

export const eveningSkyOn = (ground: number): string => eveningSkyWgsl({ ...EVENING_SKY, ground });

export const EVENING_SKY_WGSL = eveningSkyOn(PLANET.radius);
