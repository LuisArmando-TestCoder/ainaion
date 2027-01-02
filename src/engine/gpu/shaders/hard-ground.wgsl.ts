/** @central The layers of the ground that no spade goes into: bare rock, scree, snow and salt, for any planet and at any slope. They are the same kind of layers as those of loose ground (ground-layers.wgsl.ts, whose kit they are written with), so each answers with the same `EarthLook`: its paint as a share of the colour the ground already has there, its normal, and how much of the sun reaches it. So the beds of a cliff, the stripes of a coloured range and the blue of scoured snow stay what they are and only gain what a hand and a lens would find in them. `rockGroundAt` is rock, broken into scree by as much as the `scree` of the biome says; `snowGroundAt` and `saltGroundAt` are the other two. Sizes that a pixel cannot show cost nothing. */
import { BEDROCK_GRAMMAR, fractalWgsl, SALT_GRAMMAR, SCREE_GRAMMAR, SCREE_LITTER, SNOW_GRAMMAR, SOIL_WRAPS, strewnWgsl, THRIFT_WGSL } from '../../mappings/textures/index.ts';
import { RELIEF } from './ground-layers.wgsl.ts';
import { f } from './wgsl-values.ts';

export const HARD_GROUND = { widest: Math.max(...[BEDROCK_GRAMMAR, SCREE_GRAMMAR, SNOW_GRAMMAR, SALT_GRAMMAR].flatMap(({ bands }) => bands.map(({ metres }) => metres))), weathers: 0.25, thriftiest: 2, breaksUp: [0.25, 0.6], keepsGrain: 0.5 } as const;

export const HARD_GROUND_WGSL = `
${fractalWgsl('bedrockFractal', BEDROCK_GRAMMAR)}${fractalWgsl('screeFractal', SCREE_GRAMMAR)}${strewnWgsl('screeStrewn', SCREE_LITTER, SOIL_WRAPS)}${fractalWgsl('snowFractal', SNOW_GRAMMAR)}${fractalWgsl('saltFractal', SALT_GRAMMAR)}${THRIFT_WGSL}
struct Weather {
  damp: f32,
  aged: f32,
  cold: f32,
}

const UNTURNED = vec3f(1.0);

fn sparedOf(lying: Spot) -> f32 {
  return min(thriftOf(pixelOf(lying.across, lying.down)), ${f(HARD_GROUND.thriftiest)});
}

fn lookOf(grown: Fractal, lying: Spot, spared: f32, smoothed: vec3f, sun: vec3f) -> EarthLook {
  let n = tippedBy(grown.climbs / spared, smoothed, lying.across, lying.down);
  let sunned = mix(1.0, mix(${f(RELIEF.castDark)}, 1.0, grown.lit), grown.casts);
  return EarthLook(grown.tone, n, reliefLit(n, smoothed, sun) * sunned, 0.0);
}

fn looksMixed(one: EarthLook, other: EarthLook, share: f32) -> EarthLook {
  return EarthLook(mix(one.paint, other.paint, share), normalize(mix(one.n, other.n, share)), mix(one.lit, other.lit, share), 0.0);
}

fn rockGroundAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, weather: Weather, scree: f32) -> EarthLook {
  let broken = smoothstep(${HARD_GROUND.breaksUp.map(f).join(', ')}, scree);
  let out = outOf(lying);
  let spared = sparedOf(lying);
  var look = EarthLook(UNTURNED, smoothed, 1.0, 0.0);
  if (broken < 1.0) {
    look = lookOf(bedrockFractal(thriftily(lying, spared), out, view, sun, weather.damp, 0.0, weather.aged), lying, spared, smoothed, sun);
  }
  if (broken > 0.0) {
    let floor = lookOf(screeFractal(thriftily(lying, spared), out, view, sun, weather.damp, 0.0, weather.aged), lying, spared, smoothed, sun);
    var stones = screeStrewn(thriftily(lying, spared), out);
    stones.paint *= mix(UNTURNED, floor.paint, ${f(HARD_GROUND.keepsGrain)});
    stones.covers *= ${f(1 - 0.2 * HARD_GROUND.keepsGrain)};
    look = looksMixed(look, strewnOver(floor, stones, smoothed, sun), broken);
  }
  return look;
}

fn snowGroundAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, weather: Weather) -> EarthLook {
  let spared = sparedOf(lying);
  return lookOf(snowFractal(thriftily(lying, spared), outOf(lying), view, sun, weather.damp, weather.cold), lying, spared, smoothed, sun);
}

fn saltGroundAt(lying: Spot, smoothed: vec3f, view: vec3f, sun: vec3f, weather: Weather) -> EarthLook {
  let spared = sparedOf(lying);
  return lookOf(saltFractal(thriftily(lying, spared), outOf(lying), view, sun, weather.damp), lying, spared, smoothed, sun);
}
`;
