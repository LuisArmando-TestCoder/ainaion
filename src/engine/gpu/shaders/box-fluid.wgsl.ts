/** @central The one fluid of the engine: the incompressible Navier-Stokes equations on a grid in a box that travels with a body, in the measures of that body. Each step carries the flow along itself (`advect`), gives back the small whirls the grid would lose (`spin`, `whirlForce`), lets the body push it, and removes whatever would squeeze the fluid by solving for pressure (`squeeze`, `settle`, `relieve`). Whoever uses it writes `slipstreamAt(place)`, the wind the box feels because it moves, binds its own pushers at 0, and writes the stage `push`. box-fluid.ts runs it. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from './wgsl-values.ts';

export interface BoxFluidShape {
  readonly grid: Vec3;
  readonly least: Vec3;
  readonly most: Vec3;
  readonly stepsPerSecond: number;
  readonly flowLastsSeconds: number;
  readonly whirl: number;
  readonly fastest: number;
}

export function boxFluidWgsl({ grid, least, most, stepsPerSecond, flowLastsSeconds, whirl, fastest }: BoxFluidShape): string {
  const cell = grid.map((cells, axis) => (most[axis]! - least[axis]!) / cells);
  return `
@group(0) @binding(1) var flowIn: texture_3d<f32>;
@group(0) @binding(2) var flowOut: texture_storage_3d<rgba16float, write>;
@group(0) @binding(3) var pressureIn: texture_3d<f32>;
@group(0) @binding(4) var pressureOut: texture_storage_3d<r32float, write>;
@group(0) @binding(5) var gridSampler: sampler;
@group(0) @binding(6) var otherIn: texture_3d<f32>;

const GRID = vec3i(${grid.join(', ')});
const LEAST = ${vec3(least)};
const CELL = ${vec3(cell)};
const SECONDS = ${f(1 / stepsPerSecond)};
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
  return shareOf(placeOf(cell) - (flow + slipstreamAt(placeOf(cell))) * SECONDS);
}

@compute @workgroup_size(4, 4, 4)
fn advect(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let carried = textureSampleLevel(flowIn, gridSampler, cameFrom(cell, flowAt(cell)), 0.0).xyz;
  textureStore(flowOut, cell, vec4f(carried * ${f(Math.exp(-1 / (stepsPerSecond * flowLastsSeconds)))}, 0.0));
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
  return ${f(whirl)} * CELL.x * cross(towards, otherAt(c).xyz);
}

fn heldBack(flow: vec3f) -> vec3f {
  return flow * min(1.0, ${f(fastest)} / max(length(flow), 1e-5));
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
`;
}
