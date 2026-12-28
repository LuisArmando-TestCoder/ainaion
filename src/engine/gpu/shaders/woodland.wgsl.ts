/** @central The meadow's way of painting, for any shader of the forest: blades that run from a deep root to a sunny tip, light that wraps around and shines through what is green, colour laid in dabs, moss on what faces up, and wind that rolls by in waves. All of its numbers come from the meadow's own looks. A shader that uses it brings linearOfOklab and gradientNoise3. */
import { BROKEN_COLOUR_WGSL } from '../../world/broken-colour.ts';
import { WIND_WAVE_WGSL } from '../../world/wind.wgsl.ts';
import { FOREST_LOOK } from './forest.wgsl.ts';
import { MEADOW_GRASS_LOOK } from './grass.wgsl.ts';
import { MOSS_WGSL, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WOODLAND_LOOK = { grass: MEADOW_GRASS_LOOK, tree: FOREST_LOOK } as const;

const { grass: G, tree: T } = WOODLAND_LOOK;

export const WOODLAND_WGSL = `
${BROKEN_COLOUR_WGSL}
${THROUGH_LIGHT_WGSL}
${MOSS_WGSL}
${WIND_WAVE_WGSL}

fn wrapped(facing: f32) -> f32 {
  return clamp((facing + ${f(T.wraps)}) / ${f(1 + T.wraps)}, 0.0, 1.0);
}

fn bladePaint(paint: vec3f, rise: f32) -> vec3f {
  let upper = mix(vec3f(1.0), ${vec3(G.tip)}, smoothstep(${f(G.tipFrom)}, 1.0, rise));
  return paint * mix(${vec3(G.root)}, upper, smoothstep(0.0, ${f(G.rootUntil)}, rise));
}

fn throughBlade(againstSun: f32, wave: f32, rise: f32) -> vec3f {
  return (shinesThrough(againstSun, ${f(G.glowTightness)}) * ${f(G.glowAgainstSun)} + ${f(G.glowAlways)} + ${f(G.waveShine)} * wave) * rise * ${vec3(G.glow)};
}

fn throughLeaf(againstSun: f32) -> vec3f {
  return shinesThrough(againstSun, 4.0) * ${f(T.glow.leaf)} * vec3f(1.12, 1.08, 0.6);
}

fn bouncedLight(facesUp: f32, sunAbove: f32) -> vec3f {
  return ${f(T.sunBounce)} * max(sunAbove, 0.0) * (0.6 - 0.4 * facesUp) * ${vec3(T.groundWarmth)};
}
`;
