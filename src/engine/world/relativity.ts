/** @central What a traveller near the speed of light sees. `restOf` undoes the aberration: from the way someone on the ship looks it finds the way the light really came from, so the sky ahead crowds together and the sky behind opens out. `dopplerAt` is how much faster or slower that light's waves arrive, and `shiftedLight` is Planck's law read at the shifted heat, which is exact for a star: ahead it grows brighter and bluer, behind it reddens and dims. EYES then squeezes the true span, which runs over many powers of ten, into what a screen can show, and leans on the hue, so that what lies behind reads as red and not only as dark. The WGSL twin is held to these by verify/relativity-agreement.ts. */
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const LIGHT_BANDS = { microns: [0.61, 0.55, 0.465], starKelvin: 5800, micronKelvin: 14388 } as const;
export const EYES = { brightens: 0.52, dims: 0.3, brightest: 14, hue: { ahead: 0.75, behind: 2.6 } } as const;

const BANDS = LIGHT_BANDS.microns.map((microns) => LIGHT_BANDS.micronKelvin / (microns * LIGHT_BANDS.starKelvin)) as unknown as Vec3;
const WEIGHTS: Vec3 = [0.2126, 0.7152, 0.0722];
const SLOWEST_WAVES = 0.08;

export const slowedTime = (beta: number): number => 1 / Math.sqrt(1 - beta * beta);

export function dopplerAt(seen: Vec3, toward: Vec3, beta: number): number {
  return 1 / (slowedTime(beta) * (1 - beta * dot(seen, toward)));
}

export function restOf(seen: Vec3, toward: Vec3, beta: number): Vec3 {
  const slowed = slowedTime(beta);
  return normalize(add(seen, scale(toward, (slowed - 1) * dot(seen, toward) - slowed * beta)));
}

export function seenFrom(rest: Vec3, toward: Vec3, beta: number): Vec3 {
  return restOf(rest, toward, -beta);
}

export function shiftedLight(doppler: number): Vec3 {
  const waves = Math.max(doppler, SLOWEST_WAVES);
  return BANDS.map((band) => (Math.exp(band) - 1) / (Math.exp(band / waves) - 1)) as unknown as Vec3;
}

export function shownLight(doppler: number): Vec3 {
  const light = shiftedLight(doppler);
  const level = dot(light, WEIGHTS);
  const shown = Math.min(level ** (level > 1 ? EYES.brightens : EYES.dims), EYES.brightest);
  const hue = level > 1 ? EYES.hue.ahead : EYES.hue.behind;
  return light.map((channel) => shown * (channel / level) ** hue) as unknown as Vec3;
}

const f = (value: number): string => value.toFixed(6);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

export const RELATIVITY_WGSL = `
fn dopplerAt(seen: vec3f, toward: vec3f, beta: f32) -> f32 {
  return sqrt(max(1.0 - beta * beta, 1e-6)) / (1.0 - beta * dot(seen, toward));
}

fn restOf(seen: vec3f, toward: vec3f, beta: f32) -> vec3f {
  let slowed = 1.0 / sqrt(max(1.0 - beta * beta, 1e-6));
  return normalize(seen + toward * ((slowed - 1.0) * dot(seen, toward) - slowed * beta));
}

fn shownLight(doppler: f32) -> vec3f {
  let waves = max(doppler, ${f(SLOWEST_WAVES)});
  let light = ${vec3(BANDS.map((band) => Math.exp(band) - 1))} / (exp(${vec3(BANDS)} / waves) - 1.0);
  let level = max(dot(light, ${vec3(WEIGHTS)}), 1e-30);
  let shown = min(pow(max(level, 0.0), select(${f(EYES.dims)}, ${f(EYES.brightens)}, level > 1.0)), ${f(EYES.brightest)});
  return shown * pow(max(light / level, vec3f(0.0)), vec3f(select(${f(EYES.hue.behind)}, ${f(EYES.hue.ahead)}, level > 1.0)));
}
`;
