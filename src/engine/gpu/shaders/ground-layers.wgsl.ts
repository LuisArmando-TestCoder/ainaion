/** @central The layers that loose ground wears wherever it lies open to the eye: a path, the prints of a giant, a garden bed, a dune or a dug pit. `groundLayersWgsl` brings the two blocks the layers are cut from and the grammars of soil and sand; `groundSpot` finds a place in them from how far it lies from the lens, so a grain is as sharp at the far side of a large planet as in the middle of it. `LOOSENESS` says how high the soil stands: a path is trodden flat, a bed is raked, a print is torn open. The ground of a planet is lit with so much contrast that a small slope would drown in full sun, so `reliefLit` gives how much more or less sun a clod catches than the ground it lies on, within `RELIEF`. Bands that a pixel cannot show cost nothing, so this needs no distance of its own. */
import { GROWN_WGSL, heapedKitWgsl, layeredWgsl, type MaterialKit, SAND_GRAMMAR, SOIL_GRAMMAR, SOIL_WRAPS } from '../../mappings/textures/index.ts';
import { f } from './wgsl-values.ts';

export const GROUND_LAYERS_AT = { group: 1, grit: 0, lumps: 1, sampler: 2 } as const;
export const LOOSENESS = { path: 0.4, bed: 0.8, dug: 0.55, torn: 1.15 } as const;
export const RELIEF = { fills: 0.14, darkest: 0.2, brightest: 1.5 } as const;

const AT = GROUND_LAYERS_AT;

export const groundLayersWgsl = (kit?: MaterialKit): string => `
@group(${AT.group}) @binding(${AT.grit}) var grit: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.lumps}) var lumps: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.sampler}) var gritSampler: sampler;
${heapedKitWgsl(kit)}${GROWN_WGSL}
${layeredWgsl('soilGrown', SOIL_GRAMMAR)}
${layeredWgsl('sandGrown', SAND_GRAMMAR)}
const UNTHREADED = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));

fn reliefLit(n: vec3f, smoothed: vec3f, sun: vec3f) -> f32 {
  let turned = (max(dot(n, sun), 0.0) + ${f(RELIEF.fills)}) / (max(dot(smoothed, sun), 0.0) + ${f(RELIEF.fills)});
  return clamp(turned, ${f(RELIEF.darkest)}, ${f(RELIEF.brightest)});
}

fn groundSpot(fromLens: vec3f, across: vec3f, down: vec3f) -> Spot {
  let lens = frame.camera.xyz;
  return Spot(lens - ${f(SOIL_WRAPS)} * floor(lens / ${f(SOIL_WRAPS)}) + fromLens, across, down);
}
`;
