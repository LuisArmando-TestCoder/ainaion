/** @central The layers that loose ground wears wherever it lies open to the eye: a path, the prints of a giant, a garden bed, a dune or a dug pit. `groundLayersWgsl` brings the two blocks the layers are cut from, the grammars of soil and sand, and what lies strewn on them; `groundSpot` finds a place in them from how far it lies from the lens, so a grain is as sharp at the far side of a large planet as in the middle of it. What is larger than the soil speaks to it through its `Place` (engine/mappings/places), which the shader brings with PLACE_WGSL; only how `packed` by feet it is belongs to soil alone, and `PACKED` says it for each way earth is laid open. `rootedAt` is the earth under grass, with fewer and sooner fading layers, and `looksMixed` joins it to a path. `earthAt` gives the whole look in one call: its paint as a share of the earth of the planet, its normal, how much of the sun reaches it and how it shines. The ground of a planet is lit with so much contrast that a small slope would drown in full sun, so `reliefLit` gives how much more or less sun a clod catches than the ground it lies on, within `RELIEF`; its lumps also throw shadows on each other and hide each other from the eye. From afar, where the clods have gone, the ground keeps the shade they had together (`settles`), while the swells that a pixel can still show go on catching the sun. Where grass grows, `thatched` (thatched.wgsl.ts) lays its old blades over either ground, and on sand `driftOn` says where the wind has gathered them. Bands that a pixel cannot show cost nothing, so this needs no distance of its own. */
import { fractalKitWgsl, fractalWgsl, GROWN_WGSL, heapedKitWgsl, layeredWgsl, type MaterialKit, ROOTED_SOIL_GRAMMAR, SAND_GRAMMAR, SAND_LITTER, SOIL_GRAMMAR, SOIL_LITTER, SOIL_PAINT, SOIL_WRAPS, STREWN, strewnKitWgsl, strewnWgsl, THATCH } from '../../mappings/textures/index.ts';
import type { Earth } from '../../world/grounds.ts';
import { thatchedWgsl } from './thatched.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GROUND_LAYERS_AT = { group: 1, grit: 0, lumps: 1, sampler: 2 } as const;
export const PACKED = { path: 0.85, turf: 0.6, bed: 0.1, dug: 0.45, torn: 0 } as const satisfies Readonly<Record<Earth, number>>;
export const RELIEF = { fills: 0.14, darkest: 0.2, brightest: 1.5, castDark: 0.3, settles: 0.9, shine: 0.5 } as const;

const AT = GROUND_LAYERS_AT;

export const groundLayersWgsl = (kit?: MaterialKit): string => `
@group(${AT.group}) @binding(${AT.grit}) var grit: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.lumps}) var lumps: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.sampler}) var gritSampler: sampler;
${heapedKitWgsl(kit)}${fractalKitWgsl(kit)}${GROWN_WGSL}${strewnKitWgsl()}
${fractalWgsl('soilFractal', SOIL_GRAMMAR)}${fractalWgsl('rootedFractal', ROOTED_SOIL_GRAMMAR)}${strewnWgsl('soilStrewn', SOIL_LITTER, SOIL_WRAPS)}
${layeredWgsl('sandGrown', SAND_GRAMMAR)}${strewnWgsl('sandStrewn', SAND_LITTER, SOIL_WRAPS)}${thatchedWgsl}
const UNTHREADED = Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0));

struct EarthLook {
  paint: vec3f,
  n: vec3f,
  lit: f32,
  shines: f32,
}

fn reliefLit(n: vec3f, smoothed: vec3f, sun: vec3f) -> f32 {
  let turned = (max(dot(n, sun), 0.0) + ${f(RELIEF.fills)}) / (max(dot(smoothed, sun), 0.0) + ${f(RELIEF.fills)});
  return clamp(turned, ${f(RELIEF.darkest)}, ${f(RELIEF.brightest)});
}

fn groundSpot(fromLens: vec3f, across: vec3f, down: vec3f) -> Spot {
  let lens = frame.camera.xyz;
  return Spot(lens - ${f(SOIL_WRAPS)} * floor(lens / ${f(SOIL_WRAPS)}) + fromLens, across, down);
}

fn strewnOver(look: EarthLook, laid: Laid, smoothed: vec3f, sun: vec3f) -> EarthLook {
  let slope = laid.leans - smoothed * dot(laid.leans, smoothed);
  let n = normalize(mix(look.n, smoothed - slope, laid.covers));
  return EarthLook(mix(look.paint * (1.0 - ${f(STREWN.shades)} * laid.shades), laid.paint, laid.covers), n, mix(look.lit, reliefLit(n, smoothed, sun), laid.covers), look.shines);
}

fn looksMixed(one: EarthLook, other: EarthLook, share: f32) -> EarthLook {
  return EarthLook(mix(one.paint, other.paint, share), normalize(mix(one.n, other.n, share)), mix(one.lit, other.lit, share), mix(one.shines, other.shines, share));
}

fn soilLook(soil: Fractal, lying: Spot, smoothed: vec3f, sun: vec3f, damp: f32, rich: f32) -> EarthLook {
  let n = tippedBy(soil.climbs, smoothed, lying.across, lying.down);
  let own = mix(${vec3(SOIL_PAINT.dry)}, ${vec3(SOIL_PAINT.rich)}, clamp(rich + 0.3 * (1.0 - soil.tone.g), 0.0, 1.0));
  let paint = own * mix(vec3f(1.0), ${vec3(SOIL_PAINT.damp)}, damp) * soil.tone;
  let sunned = mix(${f(RELIEF.castDark)}, 1.0, soil.lit);
  return EarthLook(paint, n, reliefLit(n, smoothed, sun) * mix(${f(RELIEF.settles)}, sunned, soil.casts), damp * ${f(RELIEF.shine)});
}

fn richOf(place: Place) -> f32 {
  return clamp(${f(SOIL_PAINT.usual)} + ${f(SOIL_PAINT.enriches)} * place.rich, 0.0, 1.0);
}

fn earthAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, place: Place, packed: f32) -> EarthLook {
  let out = outOf(lying);
  let damp = max(place.damp, 0.0);
  let rich = richOf(place);
  let bare = soilLook(soilFractal(lying, out, view, sun, packed, place.damp), lying, smoothed, sun, damp, rich);
  var litter = soilStrewn(lying, out, packed, damp, rich);
  litter.paint = mix(litter.paint * mix(1.0, ${f(SOIL_PAINT.soils)}, max(damp, rich)), bare.paint, litter.earthy * (${f(SOIL_PAINT.clings)} + 0.3 * place.aged));
  return strewnOver(bare, litter, smoothed, sun);
}

fn rootedAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, place: Place) -> EarthLook {
  let soil = rootedFractal(lying, outOf(lying), view, sun, ${f(PACKED.turf)}, place.damp);
  return soilLook(soil, lying, smoothed, sun, max(place.damp, 0.0), richOf(place));
}

fn duneAt(lying: Spot, smoothed: vec3f, sun: vec3f) -> EarthLook {
  let sand = sandGrown(lying, UNTHREADED);
  let n = tippedBy(sand.climbs, smoothed, lying.across, lying.down);
  return strewnOver(EarthLook(sand.tone, n, reliefLit(n, smoothed, sun), 0.0), sandStrewn(lying, outOf(lying)), smoothed, sun);
}

fn driftOn(lying: Spot) -> f32 {
  return ${THATCH.drifts.map(({ metres, by }) => `${f(by)} * creased(lying, ${f(metres)}, 0.0, 1.0).x`).join(' + ')};
}
`;
