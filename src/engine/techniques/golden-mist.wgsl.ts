/** @central The mist that lies on still water at the golden hour: a low sheet, thickest at the surface, torn into banks that drift, there only while the sun stands low. It is thin right before the eye, so whoever wades in it sees their own feet. `goldenHour` is a twin, so the picture leaves the whole layer out while the hour is another. */
import { f } from '../math/wgsl-values.ts';
import { smoothstep } from '../math/smoothstep.ts';

export const GOLDEN_MIST = { tall: 2.6, thick: 0.034, comes: [-0.1, 0.01], goes: [0.2, 0.38], banks: 46, opens: [-0.3, 0.35], drifts: 0.9, clearNear: [2, 26], reach: 620 } as const;

const { tall, thick, comes, goes, banks, opens, drifts, clearNear } = GOLDEN_MIST;
const range = (edges: readonly number[]): string => edges.map(f).join(', ');

export const goldenHour = (sunHeight: number): number => smoothstep(...comes, sunHeight) * (1 - smoothstep(...goes, sunHeight));

export const GOLDEN_MIST_WGSL = `
fn goldenHour(sunHeight: f32) -> f32 {
  return smoothstep(${range(comes)}, sunHeight) * (1.0 - smoothstep(${range(goes)}, sunHeight));
}

fn mistOnWater(p: vec3f, overWater: f32, metres: f32, seconds: f32) -> f32 {
  let bank = smoothstep(${range(opens)}, gradientNoise3((p + vec3f(${f(drifts)}, 0.0, ${f(drifts * 0.6)}) * seconds) / ${f(banks)}, 63u));
  return ${f(thick)} * (0.25 + 0.75 * bank) * exp(-max(overWater, 0.0) / ${f(tall)}) * smoothstep(${range(clearNear)}, metres);
}
`;
