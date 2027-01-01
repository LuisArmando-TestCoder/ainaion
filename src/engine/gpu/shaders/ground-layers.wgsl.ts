/** @central The layers that loose ground wears wherever it lies open to the eye: a path, the prints of a giant, a garden bed, a dune or a dug pit. `groundLayersWgsl` brings the two blocks the layers are cut from, the grammars of soil and sand, and what lies strewn on them; `groundSpot` finds a place in them from how far it lies from the lens, so a grain is as sharp at the far side of a large planet as in the middle of it. What is larger than the soil speaks to it through its `Place` (engine/mappings/places), which the shader brings with PLACE_WGSL; only how `packed` by feet it is belongs to soil alone, and `PACKED` says it for each way earth is laid open. `earthAt` gives the whole look in one call: its paint as a share of the earth of the planet, its normal, how much of the sun reaches it and how it shines. The ground of a planet is lit with so much contrast that a small slope would drown in full sun, so `reliefLit` gives how much more or less sun a clod catches than the ground it lies on, within `RELIEF`; its lumps also throw shadows on each other and hide each other from the eye. From afar, where the clods have gone, the ground keeps the shade they had together (`settles`), while the swells that a pixel can still show go on catching the sun. Bands that a pixel cannot show cost nothing, so this needs no distance of its own. */
import { castingWgsl, GROWN_WGSL, heapedKitWgsl, layeredWgsl, type MaterialKit, SAND_GRAMMAR, SAND_LITTER, SOIL_GRAMMAR, SOIL_LITTER, SOIL_PAINT, SOIL_WRAPS, STREWN, STREWN_WGSL, strewnWgsl } from '../../mappings/textures/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GROUND_LAYERS_AT = { group: 1, grit: 0, lumps: 1, sampler: 2 } as const;
export const PACKED = { path: 0.85, bed: 0.1, dug: 0.45, torn: 0 } as const;
export const RELIEF = { fills: 0.14, darkest: 0.2, brightest: 1.5, castDark: 0.3, settles: 0.9, shine: 0.5 } as const;

const AT = GROUND_LAYERS_AT;

export const groundLayersWgsl = (kit?: MaterialKit): string => `
@group(${AT.group}) @binding(${AT.grit}) var grit: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.lumps}) var lumps: texture_3d<f32>;
@group(${AT.group}) @binding(${AT.sampler}) var gritSampler: sampler;
${heapedKitWgsl(kit)}${GROWN_WGSL}${STREWN_WGSL}
${layeredWgsl('soilGrown', SOIL_GRAMMAR)}${castingWgsl('soil', SOIL_GRAMMAR)}${strewnWgsl('soilStrewn', SOIL_LITTER, SOIL_WRAPS)}
${layeredWgsl('sandGrown', SAND_GRAMMAR)}${strewnWgsl('sandStrewn', SAND_LITTER, SOIL_WRAPS)}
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

fn earthAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, place: Place, packed: f32) -> EarthLook {
  let out = outOf(lying);
  let damp = max(place.damp, 0.0);
  let rich = clamp(${f(SOIL_PAINT.usual)} + ${f(SOIL_PAINT.enriches)} * place.rich, 0.0, 1.0);
  let met = soilMet(lying, out, view, packed, place.damp);
  let soil = soilGrown(met, UNTHREADED, packed, place.damp);
  let n = tippedBy(soil.climbs, smoothed, lying.across, lying.down);
  let own = mix(${vec3(SOIL_PAINT.dry)}, ${vec3(SOIL_PAINT.rich)}, clamp(rich + 0.3 * (1.0 - soil.tone.g), 0.0, 1.0));
  let paint = own * mix(vec3f(1.0), ${vec3(SOIL_PAINT.damp)}, damp) * soil.tone;
  let near = stillSeen(${f(SOIL_GRAMMAR.bands.find(({ name }) => name === 'clod')!.metres)}, pixelOf(lying.across, lying.down));
  let sunned = mix(${f(RELIEF.castDark)}, 1.0, soilLit(met, out, sun, packed, place.damp));
  let bare = EarthLook(paint, n, reliefLit(n, smoothed, sun) * mix(${f(RELIEF.settles)}, sunned, near), damp * ${f(RELIEF.shine)});
  var litter = soilStrewn(lying, out, packed, damp, rich);
  litter.paint = mix(litter.paint * mix(1.0, ${f(SOIL_PAINT.soils)}, max(damp, rich)), paint, litter.earthy * (${f(SOIL_PAINT.clings)} + 0.3 * place.aged));
  return strewnOver(bare, litter, smoothed, sun);
}

fn duneAt(lying: Spot, smoothed: vec3f, sun: vec3f) -> EarthLook {
  let sand = sandGrown(lying, UNTHREADED);
  let n = tippedBy(sand.climbs, smoothed, lying.across, lying.down);
  return strewnOver(EarthLook(sand.tone, n, reliefLit(n, smoothed, sun), 0.0), sandStrewn(lying, outOf(lying)), smoothed, sun);
}
`;
