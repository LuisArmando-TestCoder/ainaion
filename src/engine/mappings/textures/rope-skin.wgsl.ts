/** @central The skin of laid rope of any girth. `ropeSkin` takes a place round the heart of the rope, z along it, its `radius` and how fast its strands climb (`climbs` of a RopeForm in engine/mappings/geometry, so that what is drawn on it lies on the lobes of its shape), and how far its strands have `turned` where z begins, as a share of one strand, a dice of its `own`, and what weather did: damp, worn and aged from 0 to 1. It gives the paint and how the surface climbs. Hemp bleaches to grey, darkens where it is wet, and turns smooth and brown where hands take hold. Where a pixel covers a good share of the radius, `plain`, the strands are left out. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { layeredWgsl } from './material-grammar.wgsl.ts';
import { ROPE_GRAMMAR } from './materials/rope.ts';

export const ROPE_SKIN = {
  hemp: [0.36, 0.25, 0.135],
  bleached: [0.4, 0.355, 0.285],
  handled: [0.23, 0.145, 0.075],
  wet: 0.5,
  own: 0.25,
  plain: [0.28, 0.5],
} as const;

export const ropeSkinWgsl = (strands: number): string => `
${layeredWgsl('ropeGrown', ROPE_GRAMMAR)}
fn ropeSkin(spot: Spot, radius: f32, climbs: f32, turned: f32, own: f32, damp: f32, worn: f32, aged: f32) -> Grown {
  let gone = smoothstep(${ROPE_SKIN.plain.map(f).join(', ')}, pixelOf(spot.across, spot.down) / radius);
  var clouds = 0.0;
  if (gone < 1.0) {
    clouds = (1.0 - gone) * gritOn(spot, 0.9).w;
  }
  let hemp = mix(mix(${vec3(ROPE_SKIN.hemp)}, ${vec3(ROPE_SKIN.bleached)}, clamp(aged + clouds, 0.0, 1.0)), ${vec3(ROPE_SKIN.handled)}, 0.7 * worn) * (1.0 + ${f(ROPE_SKIN.own)} * (own - 0.5)) * (1.0 - ${f(ROPE_SKIN.wet)} * damp * damp);
  if (gone >= 1.0) {
    return Grown(hemp, vec2f(0.0));
  }
  let lies = 1.0 / sqrt(1.0 + climbs * climbs);
  let size = ${f((ROPE_GRAMMAR.bands[0].metres * strands) / (2 * Math.PI))} / (radius * lies);
  let round_ = threadsRound(spot, vec2f(0.0), radius);
  let threads = Threads((round_.across - climbs * round_.along) * lies * size - turned * ${f(ROPE_GRAMMAR.bands[0].metres)}, round_.along * size, (round_.acrossGoes - climbs * round_.alongGoes) * lies * size, round_.alongGoes * size);
  let grown = ropeGrown(Spot(spot.at * size + own * vec3f(0.31, 0.17, 0.53), spot.across * size, spot.down * size), threads, damp, worn, aged);
  return Grown(hemp * mix(grown.tone, vec3f(1.0), gone), grown.climbs * (1.0 - gone) / size);
}
`;
