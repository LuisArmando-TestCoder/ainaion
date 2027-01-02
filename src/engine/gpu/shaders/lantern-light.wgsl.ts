/** @central A flame behind glass, and the light that gets out past its cage. `pastCage` says how much of a caged lamp goes in a direction: the lid keeps it from what is above, the dish from what is below, and each bar throws a soft stripe, blurred by the width of the flame, so the shape of the lantern falls on whatever is near. Some light is scattered by the glass and goes everywhere. `behindGlass` is what one sees in the pane: the ray is followed to the middle of the lantern and finds the flame, the candle that it stands on, or the warm haze between, and where a pixel is wider than the flame only the mean of it all is left. */
import { FIRE_KINDS, GLASS_FLAME_WGSL } from '../../mappings/fire/index.ts';
import { HOTEL_PIECES } from '../../world/hotel/hotel-pieces.ts';
import { f } from './wgsl-values.ts';

const { glass, bars, rims: [dish, lid] } = HOTEL_PIECES.lantern;

export const LANTERN_LIGHT = {
  scatters: 0.22,
  lid: [0.62, 1.2],
  dish: [-2.4, -1.5],
  bar: { from: 0.34, dark: 0.55 },
  flame: { low: -0.03, shines: 9 },
  candle: { half: 0.02, lit: 5.5, falls: 0.03 },
  haze: { near: 5, reach: 0.026, far: 0.35 },
  smoke: [0.045, 0.1],
  mean: 9,
} as const;

const L = LANTERN_LIGHT;
const pairOf = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

export const LANTERN_LIGHT_WGSL = `
${GLASS_FLAME_WGSL}
fn pastCage(away: vec3f) -> f32 {
  let flat = length(away.xz);
  let climbs = away.y / max(flat, 1e-4);
  let open = (1.0 - smoothstep(${L.lid.map(f).join(', ')}, climbs * ${f(lid.wide / lid.up)})) * smoothstep(${L.dish.map(f).join(', ')}, climbs * ${f(-dish.wide / dish.up)});
  let between = abs(fract(atan2(away.z, away.x) * ${f(bars / (2 * Math.PI))}) - 0.5);
  return mix(${f(L.scatters)}, 1.0, open * (1.0 - ${f(L.bar.dark)} * smoothstep(${f(L.bar.from)}, 0.5, between)));
}

fn behindGlass(at: vec3f, toEye: vec3f, outward: vec3f, wide: f32, seconds: f32, own: f32) -> vec3f {
  let level = max(dot(toEye.xz, toEye.xz), 0.02);
  let met = at - toEye * clamp(dot(at.xz, toEye.xz) / level, 0.0, ${f(3 * glass.wide)});
  let aside = length(met.xz);
  let flame = flameBehindGlass(vec3f(0.0, ${f(L.flame.low)}, 0.0), vec2f(${f(FIRE_KINDS.lamp.wide)}, ${f(FIRE_KINDS.lamp.tall)}), at, -toEye, wide, seconds, own);
  let under = ${f(L.flame.low)} - met.y;
  let isCandle = (1.0 - smoothstep(${f(L.candle.half)}, ${f(L.candle.half + 0.002)}, aside)) * step(0.0, under);
  let wax = ${f(L.candle.lit)} * exp(-max(under, 0.0) / ${f(L.candle.falls)}) * (1.0 - 0.5 * aside / ${f(L.candle.half)});
  let haze = ${f(L.haze.near)} * exp(-length(vec2f(aside, max(abs(met.y) - 0.02, 0.0))) / ${f(L.haze.reach)}) + ${f(L.haze.far)};
  let smoked = 1.0 - 0.6 * smoothstep(${pairOf(L.smoke)}, at.y);
  let seen = (mix(vec3f(haze) * vec3f(1.0, 0.86, 0.66), vec3f(wax), isCandle) + flame * ${f(L.flame.shines)}) * smoked;
  let rim = pow(1.0 - clamp(dot(outward, toEye), 0.0, 1.0), 3.0);
  return mix(vec3f(${f(L.mean)}), seen * (1.0 - 0.7 * rim), stillSeen(${f(FIRE_KINDS.lamp.wide * 2)}, wide));
}
`;

export const GLASS_WIDE = glass.wide;
