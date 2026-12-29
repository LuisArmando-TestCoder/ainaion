/** @central Water that is carried along. Two copies of the ripples travel with the current and take turns, each fading out before the current has pulled it apart (Vlachos 2010), so the faster a reach is the faster and the longer its ripples run. `currentAt` tells how high they stand, how they lean and where froth gathers. The caller brings `noise`, value noise from 0 to 1. */
import { f } from '../math/wgsl-values.ts';

export const RUNNING_WATER = {
  cycle: 2.6,
  ripples: [{ metres: 1.7, stretch: 2.4, rises: 0.11 }, { metres: 0.55, stretch: 1.7, rises: 0.05 }, { metres: 0.19, stretch: 1.3, rises: 0.012 }],
  probe: 0.07,
} as const;

const L = RUNNING_WATER;

export const WATER_NOISE_WGSL = `
fn noise(p: vec3f) -> f32 {
  return clamp(0.5 + 0.72 * gradientNoise3(p, 470u), 0.0, 1.0);
}
`;

export const RUNNING_WATER_WGSL = `
fn ripplesAt(place: vec2f, carried: f32, turn: f32, seconds: f32) -> f32 {
  let run = place.y - carried;
  return ${L.ripples.map(({ metres, stretch, rises }, index) => `${f(rises)} * gradientNoise3(vec3f(place.x / ${f(metres)}, run / ${f(metres * stretch)} + turn * 7.3, seconds * ${f(0.35 + 0.3 * index)}), ${590 + index}u)`).join(' + ')};
}

struct Carried {
  rises: f32,
  slope: vec2f,
  froth: f32,
}

fn carriedAt(place: vec2f, speed: f32, seconds: f32, phase: f32, turn: f32) -> Carried {
  let carried = speed * phase * ${f(L.cycle)};
  let here = ripplesAt(place, carried, turn, seconds);
  let slope = vec2f(ripplesAt(place + vec2f(${f(L.probe)}, 0.0), carried, turn, seconds), ripplesAt(place + vec2f(0.0, ${f(L.probe)}), carried, turn, seconds)) - here;
  let froth = noise(vec3f(place.x * 1.1, (place.y - carried) * 0.42 + turn * 3.1, seconds * 0.5)) * 0.6 + noise(vec3f(place.x * 4.3, (place.y - carried) * 1.9, seconds * 1.1 + turn)) * 0.4;
  return Carried(here, slope / ${f(L.probe)}, froth);
}

fn currentAt(place: vec2f, speed: f32, seconds: f32) -> Carried {
  let cycle = seconds / ${f(L.cycle)};
  let first = fract(cycle);
  let second = fract(cycle + 0.5);
  let one = carriedAt(place, speed, seconds, first, floor(cycle) % 64.0);
  let other = carriedAt(place, speed, seconds, second, floor(cycle + 0.5) % 64.0 + 0.5);
  let share = abs(2.0 * first - 1.0);
  return Carried(mix(one.rises, other.rises, share), mix(one.slope, other.slope, share), mix(one.froth, other.froth, share));
}
`;
