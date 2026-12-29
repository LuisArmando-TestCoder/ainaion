import { cross } from '../math/vec3.ts';
import { PREVAILING, WIND, WIND_MIDDLE, WIND_WAVES } from './wind-params.ts';

const TURN = 2 * Math.PI;
const f = (value: number): string => value.toFixed(5);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const ASIDE = cross(PREVAILING, [0, 1, 0]);

export const WIND_WAVE_WGSL = `
fn windWave(world: vec3f, seconds: f32) -> f32 {
  let bow = sin(dot(world, ${vec3(ASIDE)}) * ${f(TURN / WIND_WAVES.asideMetres)} + seconds * 0.23);
  let rolled = dot(world, ${vec3(PREVAILING)}) - seconds * ${f(WIND_WAVES.metresPerSecond)};
  return 0.5 + 0.5 * sin(rolled * ${f(TURN / WIND_WAVES.metres)} + ${f(WIND_WAVES.bows)} * bow);
}
`;

export const WIND_WGSL = `
const WIND_CELLS = ${WIND.cells};
const WIND_MIDDLE = ${WIND_MIDDLE.toFixed(1)};
const WIND_FLATTENING = ${WIND.flatteningSpeed.toFixed(1)};

fn windCellOf(direction: vec3f) -> vec2f {
  let centre = frame.windCentre.xyz;
  let east = frame.windEast.xyz;
  let north = cross(centre, east);
  let reach = frame.windEast.w / max(dot(direction, centre), 1e-6);
  return vec2f(dot(direction, east), dot(direction, north)) * reach + WIND_MIDDLE;
}

fn windInCell(cell: vec2i) -> vec2f {
  return textureLoad(windField, cell, 0).rg;
}

fn windOver(world: vec3f) -> vec3f {
  let cell = clamp(windCellOf(normalize(world)), vec2f(0.0), vec2f(f32(WIND_CELLS - 1)));
  let corner = min(vec2i(floor(cell)), vec2i(WIND_CELLS - 2));
  let part = cell - vec2f(corner);
  let low = mix(windInCell(corner), windInCell(corner + vec2i(1, 0)), part.x);
  let high = mix(windInCell(corner + vec2i(0, 1)), windInCell(corner + vec2i(1, 1)), part.x);
  let flow = mix(low, high, part.y);
  let east = frame.windEast.xyz;
  return east * flow.x + cross(frame.windCentre.xyz, east) * flow.y;
}

${WIND_WAVE_WGSL}
fn windBend(speed: f32) -> f32 {
  return speed / (speed + WIND_FLATTENING);
}

struct Blown {
  toward: vec3f,
  bend: f32,
}

fn blownAt(foot: vec3f, up: vec3f, calmly: vec3f, stillest: f32) -> Blown {
  let flow = windOver(foot);
  let across = flow - up * dot(flow, up);
  let speed = length(across);
  return Blown(normalize(across + calmly * exp(-speed) + up * 1e-4), max(windBend(speed), stillest));
}
`;
