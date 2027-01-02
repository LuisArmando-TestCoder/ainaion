/** @central The night of a planet as an eye in the dark sees it. In faint light only the rods of the eye see: they are all but blind to red, know next to no hue and read everything as a cool silver, while whatever is bright enough or warm enough, a lamp, a window, a fire, a firefly, the giant in the sky, keeps its own colour. The sky never goes black: it holds a deep blue overhead, grows paler toward the horizon and palest under the giant, and far land fades into that horizon. From a mountain one looks over the edge of a small planet and sees the sun longer, so night waits for it there. NIGHT_SIGHT holds how eyes work everywhere; a planet gives its own `night` as a NightAir in its recipe. A planet without one keeps the inks of midnight-look.ts. `nightWgsl` gives a shader the one that belongs to its planet, always as `atMidnight`. */
import { smoothstep } from '../math/smoothstep.ts';
import { dot, type Vec3 } from '../math/vec3.ts';
import { MIDNIGHT_LOOK, MIDNIGHT_WGSL, midnightReign } from './midnight-look.ts';
import type { Tint } from './planet-sky.ts';

export const NIGHT_SIGHT = {
  rods: [0.062, 0.608, 0.33],
  sunIsDown: 0.08,
  sunIsDeep: 0.26,
  waitsForHorizon: 0.6,
  hueReturns: { onLand: [0.04, 0.14], inSky: [0.1, 0.18] },
  warmthCounts: 1.6,
  hueLeft: 0.15,
} as const;

const BRIGHTNESS: Tint = [0.2126, 0.7152, 0.0722];

export interface NightAir {
  readonly silver: Tint;
  readonly gain: { readonly land: number; readonly sky: number };
  readonly zenith: Tint;
  readonly horizon: Tint;
  readonly horizonFalls: number;
  readonly underGiant: number;
  readonly far: { readonly metres: number; readonly most: number };
  readonly leavesAloft: readonly [number, number];
}

export interface StandsOver {
  readonly metresUp: number;
  readonly radius: number;
}

const horizonDips = ({ metresUp, radius }: StandsOver): number => Math.sqrt((2 * Math.max(metresUp, 0)) / radius);

export function nightStrength(night: NightAir | undefined, up: Vec3, sun: Vec3, stands: StandsOver): number {
  if (!night) return MIDNIGHT_LOOK.strength * midnightReign(up, sun);
  const sunk = -dot(up, sun) - NIGHT_SIGHT.waitsForHorizon * horizonDips(stands);
  return smoothstep(NIGHT_SIGHT.sunIsDown, NIGHT_SIGHT.sunIsDeep, sunk) * (1 - smoothstep(...night.leavesAloft, stands.metresUp));
}

export function hueKept([red, green, blue]: Tint): number {
  return smoothstep(...NIGHT_SIGHT.hueReturns.onLand, dot([red, green, blue], BRIGHTNESS) + Math.max(red - blue, 0) * NIGHT_SIGHT.warmthCounts);
}

const f = (value: number): string => value.toFixed(4);
const listed = (values: readonly number[]): string => values.map(f).join(', ');

const nightSightWgsl = ({ silver, gain, zenith, horizon, horizonFalls, underGiant, far }: NightAir): string => `
fn nightHeaven(direction: vec3f) -> vec3f {
  let up = normalize(frame.camera.xyz);
  let rise = dot(direction, up);
  let level = direction - up * rise;
  let facing = 0.5 + 0.5 * dot(level, frame.midnightToward.xyz) / max(length(level), 1e-3);
  let low = vec3f(${listed(horizon)}) * (1.0 + ${f(underGiant)} * facing * facing);
  return mix(vec3f(${listed(zenith)}), low, exp(-max(rise, 0.0) / ${f(horizonFalls)}));
}

fn atMidnight(color: vec3f, direction: vec3f, metres: f32, isSky: bool, isWater: bool) -> vec3f {
  let strength = frame.midnightDark.w;
  if (strength <= 0.0) {
    return color;
  }
  let bright = dot(color, vec3f(${listed(BRIGHTNESS)}));
  let silver = mix(vec3f(${listed(silver)}) * dot(color, vec3f(${listed(NIGHT_SIGHT.rods)})), color, ${f(NIGHT_SIGHT.hueLeft)});
  if (isSky) {
    return mix(color, nightHeaven(direction) + mix(silver * ${f(gain.sky)}, color, smoothstep(${listed(NIGHT_SIGHT.hueReturns.inSky)}, bright)), strength);
  }
  let warm = max(color.r - color.b, 0.0) * ${f(NIGHT_SIGHT.warmthCounts)};
  let seen = mix(silver * ${f(gain.land)}, color, smoothstep(${listed(NIGHT_SIGHT.hueReturns.onLand)}, bright + warm));
  let up = normalize(frame.camera.xyz);
  let level = direction - up * max(dot(direction, up), 0.0);
  let fades = ${f(far.most)} * (1.0 - exp(-metres / ${f(far.metres)}));
  return mix(color, mix(seen, nightHeaven(normalize(level)), fades), strength);
}
`;

export const nightWgsl = (night: NightAir | undefined): string => (night ? nightSightWgsl(night) : MIDNIGHT_WGSL);
