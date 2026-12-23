/** @central The gas around one space whale as a real fluid: the incompressible Navier-Stokes equations on a grid in the whale's own box, in whale lengths and seconds. Each step carries the flow along itself, lets every bone of the swimming body push it, gives back the small whirls the grid would lose, and removes whatever would squeeze the gas, by solving for pressure. `carry` then moves the gas: it keeps, for every cell, how far its gas has drifted from where it began, and how stirred it is. The nebula reads its clouds at the place the gas began, so the clouds bend, trail and curl with the flow. */
import { NEBULA } from '../../world/space-whale.ts';
import { WHALE_BONES } from '../../world/whale-rig.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WHALE_FLUID = {
  grid: [32, 32, 64],
  stepsPerSecond: 15,
  pressurePasses: 14,
  slipstream: 0.03,
  whirl: 0.35,
  flowLastsSeconds: 26,
  gasReturnsSeconds: 17,
  stirLastsSeconds: 7,
  pushReach: 1.7,
  pushRoom: 0.022,
  pushStrength: 0.75,
  stirAt: 0.03,
  fastest: 0.4,
} as const;

const F = WHALE_FLUID;
const [WIDE, TALL, LONG] = F.grid;
const CELL = [0, 1, 2].map((axis) => (NEBULA.most[axis]! - NEBULA.least[axis]!) / F.grid[axis]!);

export function whaleFluidWgsl(): string {
  return `
struct Pusher {
  at: vec4f,
  speed: vec4f,
}

@group(0) @binding(0) var<storage, read> pushers: array<Pusher, ${WHALE_BONES}>;
@group(0) @binding(1) var flowIn: texture_3d<f32>;
@group(0) @binding(2) var flowOut: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var pressureIn: texture_3d<f32>;
@group(0) @binding(4) var pressureOut: texture_storage_3d<r32float, write>;
@group(0) @binding(5) var gridSampler: sampler;
@group(0) @binding(6) var otherIn: texture_3d<f32>;

const GRID = vec3i(${WIDE}, ${TALL}, ${LONG});
const LEAST = ${vec3(NEBULA.least)};
const CELL = ${vec3(CELL)};
const SECONDS = ${f(1 / F.stepsPerSecond)};
const SLIPSTREAM = vec3f(0.0, 0.0, ${f(-F.slipstream)});
const X = vec3i(1, 0, 0);
const Y = vec3i(0, 1, 0);
const Z = vec3i(0, 0, 1);

fn placeOf(cell: vec3i) -> vec3f {
  return LEAST + (vec3f(cell) + 0.5) * CELL;
}

fn shareOf(place: vec3f) -> vec3f {
  return (place - LEAST) / (CELL * vec3f(GRID));
}

fn flowAt(cell: vec3i) -> vec3f {
  return textureLoad(flowIn, clamp(cell, vec3i(0), GRID - 1), 0).xyz;
}

fn pressureAt(cell: vec3i) -> f32 {
  return textureLoad(pressureIn, clamp(cell, vec3i(0), GRID - 1), 0).x;
}

fn otherAt(cell: vec3i) -> vec4f {
  return textureLoad(otherIn, clamp(cell, vec3i(0), GRID - 1), 0);
}

fn cameFrom(cell: vec3i, flow: vec3f) -> vec3f {
  return shareOf(placeOf(cell) - (flow + SLIPSTREAM) * SECONDS);
}

@compute @workgroup_size(4, 4, 4)
fn advect(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let carried = textureSampleLevel(flowIn, gridSampler, cameFrom(cell, flowAt(cell)), 0.0).xyz;
  textureStore(flowOut, cell, vec4f(carried * ${f(Math.exp(-1 / (F.stepsPerSecond * F.flowLastsSeconds)))}, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn spin(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id);
  let alongX = (flowAt(c + X) - flowAt(c - X)) / (2.0 * CELL.x);
  let alongY = (flowAt(c + Y) - flowAt(c - Y)) / (2.0 * CELL.y);
  let alongZ = (flowAt(c + Z) - flowAt(c - Z)) / (2.0 * CELL.z);
  let whirl = vec3f(alongY.z - alongZ.y, alongZ.x - alongX.z, alongX.y - alongY.x);
  textureStore(flowOut, c, vec4f(whirl, length(whirl)));
}

fn whirlForce(c: vec3i) -> vec3f {
  let rise = vec3f(otherAt(c + X).w - otherAt(c - X).w, otherAt(c + Y).w - otherAt(c - Y).w, otherAt(c + Z).w - otherAt(c - Z).w);
  let towards = rise / (length(rise) + 1e-4);
  return ${f(F.whirl)} * CELL.x * cross(towards, otherAt(c).xyz);
}

@compute @workgroup_size(4, 4, 4)
fn push(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let place = placeOf(cell);
  var flow = flowAt(cell) + whirlForce(cell) * SECONDS;
  var pushed = vec3f(0.0);
  var held = 0.0;
  for (var bone = 0; bone < ${WHALE_BONES}; bone++) {
    let pusher = pushers[bone];
    let reach = pusher.at.w * ${f(F.pushReach)} + ${f(F.pushRoom)};
    let share = 1.0 - smoothstep(0.55, 1.0, distance(place, pusher.at.xyz) / reach);
    pushed += (pusher.speed.xyz - SLIPSTREAM) * share;
    held += share;
  }
  flow = mix(flow, pushed / max(held, 1e-4), min(held, 1.0) * ${f(F.pushStrength)});
  let fastest = ${f(F.fastest)};
  flow *= min(1.0, fastest / max(length(flow), 1e-5));
  textureStore(flowOut, cell, vec4f(flow, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn squeeze(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id);
  let spreading = (flowAt(c + X).x - flowAt(c - X).x) / (2.0 * CELL.x) + (flowAt(c + Y).y - flowAt(c - Y).y) / (2.0 * CELL.y) + (flowAt(c + Z).z - flowAt(c - Z).z) / (2.0 * CELL.z);
  textureStore(flowOut, c, vec4f(spreading, 0.0, 0.0, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn settle(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id);
  let weights = 1.0 / (CELL * CELL);
  let around = (pressureAt(c + X) + pressureAt(c - X)) * weights.x + (pressureAt(c + Y) + pressureAt(c - Y)) * weights.y + (pressureAt(c + Z) + pressureAt(c - Z)) * weights.z;
  let pressure = (around - otherAt(c).x) / (2.0 * (weights.x + weights.y + weights.z));
  textureStore(pressureOut, c, vec4f(pressure, 0.0, 0.0, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn relieve(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id);
  let slope = vec3f(pressureAt(c + X) - pressureAt(c - X), pressureAt(c + Y) - pressureAt(c - Y), pressureAt(c + Z) - pressureAt(c - Z)) / (2.0 * CELL);
  textureStore(flowOut, c, vec4f(flowAt(c) - slope, 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn carry(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let flow = flowAt(cell);
  let gas = textureSampleLevel(otherIn, gridSampler, cameFrom(cell, flow), 0.0);
  let drifted = (gas.xyz - flow * SECONDS) * ${f(Math.exp(-1 / (F.stepsPerSecond * F.gasReturnsSeconds)))};
  let stirring = smoothstep(0.004, ${f(F.stirAt)}, length(flow));
  let stirred = max(gas.w * ${f(Math.exp(-1 / (F.stepsPerSecond * F.stirLastsSeconds)))}, stirring);
  textureStore(flowOut, cell, vec4f(drifted, stirred));
}
`;
}
