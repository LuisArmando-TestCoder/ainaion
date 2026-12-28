/** @central The weather of a giant planet, solved as a fluid. `spinWgsl` carries the spin of the gas along its own wind and feeds it with jets, a standing storm and passing eddies; `settleWgsl` finds the stream whose curl is that spin, so the wind never piles up anywhere; `carryWgsl` lets that wind drag the colours of the bands. `giantWeatherReadWgsl` is what a sky reads: the dragged colours, slid on along their wind since the last step. A picture covers the half of the giant that is seen, from pole to pole. */
import type { PlanetSky } from '../../world/planet-sky.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { f } from './wgsl-values.ts';

export const GIANT_WEATHER = {
  flow: [512, 256],
  colours: [1024, 512],
  group: 8,
  step: 0.02,
  secondsApart: 3,
  settles: 24,
  stepsBefore: 260,
  settlesAtOnce: 12,
  startsWith: 5,
  eddies: { gain: 205, across: 5.5, lasts: 5 },
  steadies: 4.5,
  stormHolds: 1.7,
  bandsReturn: 1.2,
  grain: { gain: 2.2, across: 6, returns: 0.8, lasts: 40 },
} as const;

const W = GIANT_WEATHER;
const TURN = Math.PI * 2;
const written = ([wide, tall]: readonly [number, number]): string => `vec2f(${f(wide)}, ${f(tall)})`;

const placesWgsl = ({ spot, bands }: PlanetSky): string => `
${GRADIENT_NOISE_WGSL}
const FLOW = ${written(W.flow)};
const CELL = vec2f(${f(Math.PI / W.flow[0])}, ${f(2 / W.flow[1])});

fn placeAt(uv: vec2f) -> vec2f {
  return vec2f((uv.x - 0.5) * ${f(Math.PI)}, 1.0 - 2.0 * uv.y);
}

fn roundNoise(place: vec2f, across: f32, salt: u32) -> f32 {
  return gradientNoise3(vec3f(cos(2.0 * place.x) * across * 0.5, sin(2.0 * place.x) * across * 0.5, place.y * across), salt);
}

fn jetSpin(up: f32) -> f32 {
  let turn = ${f(TURN)} * (${f(bands.across)} * up + ${f(bands.shift)});
  let calm = 1.0 - up * up;
  return sin(turn) * (${f(TURN * bands.across)} * calm + ${f(2 / (TURN * bands.across))}) + 4.0 * up * cos(turn);
}

fn jetStream(up: f32) -> f32 {
  return -sin(${f(TURN)} * (${f(bands.across)} * up + ${f(bands.shift)})) * ${f(1 / (TURN * bands.across))} * (1.0 - up * up);
}

fn stormShare(place: vec2f) -> f32 {
  let off = (place - vec2f(${f(spot.across)}, ${f(spot.up)})) / vec2f(${f(spot.wide)}, ${f(spot.tall)});
  return exp(-dot(off, off));
}

fn flowAt(cell: vec2i) -> vec2f {
  let wide = ${W.flow[0]};
  let row = clamp(cell.y, 0, ${W.flow[1] - 1});
  let found = textureLoad(flow, vec2i((cell.x % wide + wide) % wide, row), 0).rg;
  return select(vec2f(found.x, -found.y), found, cell.y == row);
}

fn windAt(cell: vec2i) -> vec2f {
  let over = flowAt(cell - vec2i(0, 1)).y - flowAt(cell + vec2i(0, 1)).y;
  let aside = flowAt(cell + vec2i(1, 0)).y - flowAt(cell - vec2i(1, 0)).y;
  return vec2f(-over, aside) / (2.0 * CELL.yx);
}
`;

const CURVE_WGSL = `
fn curved(t: f32) -> vec4f {
  return vec4f(t * (-0.5 + t * (1.0 - 0.5 * t)), 1.0 + t * t * (-2.5 + 1.5 * t), t * (0.5 + t * (2.0 - 1.5 * t)), t * t * (-0.5 + 0.5 * t));
}
`;

const flowGroup = `@compute @workgroup_size(${W.group}, ${W.group})`;

export const spinWgsl = (sky: PlanetSky): string => `
@group(0) @binding(0) var flow: texture_2d<f32>;
@group(0) @binding(1) var spun: texture_storage_2d<rg32float, write>;
@group(0) @binding(2) var<uniform> stepped: vec4u;
${placesWgsl(sky)}
${CURVE_WGSL}
fn spinFrom(at: vec2f) -> f32 {
  let corner = floor(at);
  let column = curved(at.x - corner.x);
  let row = curved(at.y - corner.y);
  var sum = 0.0;
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      sum += flowAt(vec2i(corner) + vec2i(i - 1, j - 1)).x * column[i] * row[j];
    }
  }
  return sum;
}

${flowGroup}
fn begin(@builtin(global_invocation_id) id: vec3u) {
  let place = placeAt((vec2f(id.xy) + 0.5) / FLOW);
  let eddies = ${f(W.startsWith)} * roundNoise(place, ${f(W.eddies.across)}, 1u) * (1.0 - place.y * place.y);
  textureStore(spun, id.xy, vec4f(jetSpin(place.y) + eddies, jetStream(place.y), 0.0, 0.0));
}

${flowGroup}
fn spin(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec2i(id.xy);
  let place = placeAt((vec2f(id.xy) + 0.5) / FLOW);
  let wind = windAt(cell) * vec2f(1.0, -1.0);
  let carried = spinFrom(clamp(vec2f(cell) - wind * ${f(W.step)} / CELL, vec2f(-FLOW.x, 0.0), vec2f(2.0 * FLOW.x, FLOW.y - 1.0)));
  let storm = stormShare(place);
  let kept = jetSpin(place.y) + ${f(sky.spot.spins)} * storm;
  let fed = ${f(W.eddies.gain)} * roundNoise(place, ${f(W.eddies.across)}, 1000u + stepped.x / ${W.eddies.lasts}u) * (1.0 - place.y * place.y);
  let spinning = carried + ${f(W.step)} * ((${f(W.steadies)} + ${f(W.stormHolds)} * storm) * (kept - carried) + fed);
  textureStore(spun, id.xy, vec4f(spinning, flowAt(cell).y, 0.0, 0.0));
}
`;

export const settleWgsl = (sky: PlanetSky): string => `
@group(0) @binding(0) var flow: texture_2d<f32>;
@group(0) @binding(1) var settled: texture_storage_2d<rg32float, write>;
${placesWgsl(sky)}
${flowGroup}
fn settle(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec2i(id.xy);
  let pull = 1.0 / (CELL * CELL);
  let beside = flowAt(cell + vec2i(1, 0)).y + flowAt(cell - vec2i(1, 0)).y;
  let along = flowAt(cell + vec2i(0, 1)).y + flowAt(cell - vec2i(0, 1)).y;
  let spin = flowAt(cell).x;
  textureStore(settled, id.xy, vec4f(spin, (dot(vec2f(beside, along), pull) - spin) / (2.0 * (pull.x + pull.y)), 0.0, 0.0));
}
`;

export const carryWgsl = (sky: PlanetSky): string => `
@group(0) @binding(0) var flow: texture_2d<f32>;
@group(0) @binding(1) var carried: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> stepped: vec4u;
@group(0) @binding(3) var colours: texture_2d<f32>;
@group(0) @binding(4) var smoothly: sampler;
${placesWgsl(sky)}
${CURVE_WGSL}
const COLOURS = ${written(W.colours)};

fn windOver(at: vec2f) -> vec2f {
  let corner = floor(at);
  let share = at - corner;
  let cell = vec2i(corner);
  return mix(mix(windAt(cell), windAt(cell + vec2i(1, 0)), share.x), mix(windAt(cell + vec2i(0, 1)), windAt(cell + vec2i(1, 1)), share.x), share.y);
}

fn colourFrom(at: vec2f) -> vec2f {
  let corner = floor(at - 0.5) + 0.5;
  let column = curved(at.x - corner.x);
  let row = curved(at.y - corner.y);
  let middle = vec2f(column.y + column.z, row.y + row.z);
  let between = corner + vec2f(column.z, row.z) / middle;
  let across = vec3f(corner.x - 1.0, between.x, corner.x + 2.0);
  let down = vec3f(corner.y - 1.0, between.y, corner.y + 2.0);
  let columns = vec3f(column.x, middle.x, column.w);
  let rows = vec3f(row.x, middle.y, row.w);
  var sum = vec2f(0.0);
  for (var j = 0; j < 3; j++) {
    for (var i = 0; i < 3; i++) {
      sum += textureSampleLevel(colours, smoothly, vec2f(across[i], clamp(down[j], 0.5, COLOURS.y - 0.5)) / COLOURS, 0.0).rg * columns[i] * rows[j];
    }
  }
  return sum;
}

@compute @workgroup_size(${W.group}, ${W.group})
fn carry(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / COLOURS;
  let place = placeAt(uv);
  let wind = windOver(uv * FLOW - 0.5);
  if (stepped.x == 0u) {
    textureStore(carried, id.xy, vec4f(place.y, 0.0, wind));
    return;
  }
  let before = colourFrom((uv - wind * ${f(W.step)} * vec2f(${f(1 / Math.PI)}, -0.5)) * COLOURS);
  let grain = ${f(W.grain.gain)} * roundNoise(place, ${f(W.grain.across)}, 11u + stepped.x / ${W.grain.lasts}u);
  let band = mix(before.x, place.y, ${f(W.step * W.bandsReturn)});
  textureStore(carried, id.xy, vec4f(clamp(band, -1.0, 1.0), clamp(mix(before.y, grain, ${f(W.step * W.grain.returns)}), -1.0, 1.0), wind));
}
`;

export const giantWeatherReadWgsl = (picture: string, sampler: string): string => `
fn giantWeatherAt(around: f32, up: f32, seconds: f32) -> vec2f {
  let uv = vec2f(around * ${f(1 / Math.PI)} + 0.5, clamp(0.5 - 0.5 * up, ${f(0.5 / W.colours[1])}, ${f(1 - 0.5 / W.colours[1])}));
  let wind = textureSampleLevel(${picture}, ${sampler}, uv, 0.0).ba;
  let since = fract(seconds / ${f(W.secondsApart)}) * ${f(W.step)};
  return textureSampleLevel(${picture}, ${sampler}, uv - wind * since * vec2f(${f(1 / Math.PI)}, -0.5), 0.0).rg;
}
`;
