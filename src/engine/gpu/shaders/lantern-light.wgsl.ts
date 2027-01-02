/** @central A flame behind glass, and the light that gets out past its cage. `pastCage` says how much of a caged lamp goes in a direction: the lid keeps it from what is above, the dish from what is below, and each bar throws a soft stripe, blurred by the width of the flame, so the shape of the lantern falls on whatever is near. Some light is scattered by the glass and goes everywhere. `behindGlass` is what one sees in the pane: the ray is followed to the middle of the lantern and finds the flame, the candle that it stands on, or the warm haze between, and where a pixel is wider than the flame only the mean of it all is left. */
import { HOTEL_PIECES } from '../../world/hotel/hotel-pieces.ts';
import { f } from './wgsl-values.ts';

const { glass, bars, rims: [dish, lid] } = HOTEL_PIECES.lantern;

export const LANTERN_LIGHT = {
  scatters: 0.22,
  lid: [0.62, 1.2],
  dish: [-2.4, -1.5],
  bar: { from: 0.34, dark: 0.55 },
  flame: { low: -0.03, tall: 0.082, half: 0.0135, soft: 0.004, hot: 46, root: 0.18 },
  candle: { half: 0.02, lit: 5.5, falls: 0.03 },
  haze: { near: 5, reach: 0.026, far: 0.35 },
  smoke: [0.045, 0.1],
  mean: 9,
} as const;

const L = LANTERN_LIGHT;
const pairOf = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;

export const LANTERN_LIGHT_WGSL = `
fn pastCage(away: vec3f) -> f32 {
  let flat = length(away.xz);
  let climbs = away.y / max(flat, 1e-4);
  let open = (1.0 - smoothstep(${L.lid.map(f).join(', ')}, climbs * ${f(lid.wide / lid.up)})) * smoothstep(${L.dish.map(f).join(', ')}, climbs * ${f(-dish.wide / dish.up)});
  let between = abs(fract(atan2(away.z, away.x) * ${f(bars / (2 * Math.PI))}) - 0.5);
  return mix(${f(L.scatters)}, 1.0, open * (1.0 - ${f(L.bar.dark)} * smoothstep(${f(L.bar.from)}, 0.5, between)));
}

fn behindGlass(at: vec3f, toEye: vec3f, outward: vec3f, wide: f32) -> vec3f {
  let level = max(dot(toEye.xz, toEye.xz), 0.02);
  let met = at - toEye * clamp(dot(at.xz, toEye.xz) / level, 0.0, ${f(3 * glass.wide)});
  let aside = length(met.xz);
  let up = (met.y - ${f(L.flame.low)}) / ${f(L.flame.tall)};
  let half = ${f(L.flame.half * 2.3)} * sqrt(clamp(up, 0.0, 1.0)) * (1.0 - clamp(up, 0.0, 1.0));
  let flame = (1.0 - smoothstep(half, half + ${f(L.flame.soft)}, aside)) * step(0.0, up) * step(up, 1.0);
  let hot = mix(vec3f(0.35, 0.5, 1.0) * 0.25, vec3f(1.0, 1.0, 1.15), smoothstep(0.02, ${f(L.flame.root)}, up));
  let under = ${f(L.flame.low)} - met.y;
  let isCandle = (1.0 - smoothstep(${f(L.candle.half)}, ${f(L.candle.half + 0.002)}, aside)) * step(0.0, under);
  let wax = ${f(L.candle.lit)} * exp(-max(under, 0.0) / ${f(L.candle.falls)}) * (1.0 - 0.5 * aside / ${f(L.candle.half)});
  let haze = ${f(L.haze.near)} * exp(-length(vec2f(aside, max(abs(met.y) - 0.02, 0.0))) / ${f(L.haze.reach)}) + ${f(L.haze.far)};
  let smoked = 1.0 - 0.6 * smoothstep(${pairOf(L.smoke)}, at.y);
  let seen = mix(mix(vec3f(haze) * vec3f(1.0, 0.86, 0.66), vec3f(wax), isCandle), hot * ${f(L.flame.hot)}, flame) * smoked;
  let rim = pow(1.0 - clamp(dot(outward, toEye), 0.0, 1.0), 3.0);
  return mix(vec3f(${f(L.mean)}), seen * (1.0 - 0.7 * rim), stillSeen(${f(L.flame.half * 2)}, wide));
}
`;

export const GLASS_WIDE = glass.wide;
