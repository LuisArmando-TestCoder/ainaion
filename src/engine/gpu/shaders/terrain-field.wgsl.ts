/** @central Where the ground lies, read on the GPU from the stored heights, and the shadow hills throw. A graphics card may be off by thousands of steps of its smallest number in `tan` and `atan`, which on a large planet is more than a metre, so tiles use EXACT_TURNS_WGSL. LONG_SHADOWS makes that shadow reach far and stay crisp while the sun is low, in the same number of steps. */
import { EAST_OF_WGSL } from '../../techniques/index.ts';
import { cubeSphereOf, FACES } from '../../world/cube-sphere.ts';
import { isTiled, mostSplits, TILE_FLOATS, TILE_HEADER } from '../../world/ground-tiles.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import type { PlanetShape } from '../../world/terrain-params.ts';

export const LONG_SHADOWS = {
  lowFrom: 0.4,
  lowBy: 0.14,
  reachMetres: 190,
  growsFromMetres: 0.6,
  soft: 6,
  sharp: 26,
  stepsNear: 32,
  stepsFar: 14,
  keepsOver: 0.72,
  lifts: 0.4,
} as const;

export const LOW_SUN_WGSL = `fn lowSunOver(p: vec3f, sun: vec3f) -> f32 {
  return 1.0 - smoothstep(${LONG_SHADOWS.lowBy.toFixed(3)}, ${LONG_SHADOWS.lowFrom.toFixed(3)}, dot(p, sun) / length(p));
}
`;

const vector = (v: readonly number[]): string => `vec3f(${v.map((x) => x.toFixed(1)).join(', ')})`;

const GRID_DIRECTION_WGSL = `
fn gridDirection(chunk: u32, i: f32, j: f32) -> vec3f {
  let perFace = CHUNKS_PER_FACE * CHUNKS_PER_FACE;
  let face = chunk / perFace;
  let local = chunk - face * perFace;
  let column = f32(local % CHUNKS_PER_FACE);
  let row = f32(local / CHUNKS_PER_FACE);
  let s = ((column + i / CHUNK_QUADS) / f32(CHUNKS_PER_FACE)) * 2.0 - 1.0;
  let t = ((row + j / CHUNK_QUADS) / f32(CHUNKS_PER_FACE)) * 2.0 - 1.0;
  return normalize(FACE_NORMALS[face] + FACE_RIGHTS[face] * tan(s * QUARTER_TURN) + FACE_DOWNS[face] * tan(t * QUARTER_TURN));
}
`;

export function cubeSphereWgsl(shape: PlanetShape): string {
  const { chunkCount, gridSide, heightSide, heightsPerChunk } = cubeSphereOf(shape);
  return `
const CHUNKS_PER_FACE: u32 = ${shape.chunksPerFace}u;
const CHUNK_QUADS = ${shape.chunkQuads}.0;
const GRID_SIDE: u32 = ${gridSide}u;
const HEIGHT_SIDE: u32 = ${heightSide}u;
const HEIGHTS_PER_CHUNK: u32 = ${heightsPerChunk}u;
const CHUNK_COUNT: u32 = ${chunkCount}u;
const TERRAIN_TOP = ${shape.radius + shape.terrainCeiling}.0;
const QUARTER_TURN = 0.78539816;
${EAST_OF_WGSL}
const FACE_NORMALS = array<vec3f, 6>(${FACES.map((f) => vector(f.normal)).join(', ')});
const FACE_RIGHTS = array<vec3f, 6>(${FACES.map((f) => vector(f.right)).join(', ')});
const FACE_DOWNS = array<vec3f, 6>(${FACES.map((f) => vector(f.down)).join(', ')});

${isTiled(shape) ? '' : GRID_DIRECTION_WGSL}`;
}

const WHOLE_HEIGHT_WGSL = `
fn storedHeight(chunk: u32, i: i32, j: i32) -> f32 {
  return heights[chunk * HEIGHTS_PER_CHUNK + u32(j + 1) * HEIGHT_SIDE + u32(i + 1)];
}
`;

const WHOLE_PLACE_WGSL = `
fn gridPlace(direction: vec3f) -> GridPlace {
  let face = dominantFace(direction);
  let best = dot(direction, FACE_NORMALS[face]);
  let s = atan(dot(direction, FACE_RIGHTS[face]) / best) / QUARTER_TURN;
  let t = atan(dot(direction, FACE_DOWNS[face]) / best) / QUARTER_TURN;
  let cells = f32(CHUNKS_PER_FACE);
  let u = clamp((s * 0.5 + 0.5) * cells, 0.0, cells - 1e-4);
  let v = clamp((t * 0.5 + 0.5) * cells, 0.0, cells - 1e-4);
  let chunk = face * CHUNKS_PER_FACE * CHUNKS_PER_FACE + u32(v) * CHUNKS_PER_FACE + u32(u);
  let gi = fract(u) * CHUNK_QUADS;
  let gj = fract(v) * CHUNK_QUADS;
  let cell = floor(vec2f(gi, gj));
  return GridPlace(chunk, vec2i(cell), vec2f(gi, gj) - cell);
}
`;

const EXACT_TURNS_WGSL = `
fn exactTan(x: vec2f) -> vec2f {
  let z = x * x;
  return ((((((9.38540185543e-3 * z + 3.11992232697e-3) * z + 2.44301354525e-2) * z + 5.34112807005e-2) * z + 1.33387994085e-1) * z + 3.33331568548e-1) * z) * x + x;
}

fn exactAtan(slope: vec2f) -> vec2f {
  let steep = step(vec2f(0.41421356), abs(slope));
  let size = abs(slope);
  let x = mix(size, (size - 1.0) / (size + 1.0), steep);
  let z = x * x;
  let turn = QUARTER_TURN * steep + ((((8.05374449538e-2 * z - 1.38776856032e-1) * z + 1.99777106478e-1) * z - 3.33329491539e-1) * z) * x + x;
  return turn * sign(slope);
}
`;

export const TILE_DIRECTION_WGSL = `
${EXACT_TURNS_WGSL}
const TREE_FROM = ${TILE_HEADER.treeFrom};
const HEIGHTS_FROM = ${TILE_HEADER.floats}u;

fn tileOf(slot: u32) -> vec4f {
  let at = slot * ${TILE_FLOATS}u;
  return vec4f(heights[at], heights[at + 1u], heights[at + 2u], heights[at + 3u]);
}

fn gridDirection(chunk: u32, i: f32, j: f32) -> vec3f {
  let tile = tileOf(chunk);
  let face = u32(tile.x);
  let place = (tile.yz + vec2f(i, j) / CHUNK_QUADS) * tile.w / f32(CHUNKS_PER_FACE) * 2.0 - 1.0;
  let slope = exactTan(place * QUARTER_TURN);
  return normalize(FACE_NORMALS[face] + FACE_RIGHTS[face] * slope.x + FACE_DOWNS[face] * slope.y);
}
`;

const TILED_HEIGHT_WGSL = `
${TILE_DIRECTION_WGSL}
fn storedHeight(chunk: u32, i: i32, j: i32) -> f32 {
  return heights[HEIGHTS_FROM + chunk * HEIGHTS_PER_CHUNK + u32(j + 1) * HEIGHT_SIDE + u32(i + 1)];
}
`;

const tiledPlaceWgsl = (shape: PlanetShape): string => `
fn gridPlace(direction: vec3f) -> GridPlace {
  let face = dominantFace(direction);
  let turned = exactAtan(vec2f(dot(direction, FACE_RIGHTS[face]), dot(direction, FACE_DOWNS[face])) / dot(direction, FACE_NORMALS[face])) / QUARTER_TURN;
  var place = clamp(turned * 0.5 + 0.5, vec2f(0.0), vec2f(1.0));
  var node = i32(heights[TREE_FROM + i32(face)]);
  for (var split = 0; split < ${mostSplits(shape)} && node >= 0; split++) {
    let quarter = step(vec2f(0.5), place);
    place = place * 2.0 - quarter;
    node = i32(heights[TREE_FROM + node + i32(quarter.x + 2.0 * quarter.y)]);
  }
  let grid = min(place * CHUNK_QUADS, vec2f(CHUNK_QUADS - 1e-3));
  let cell = floor(grid);
  return GridPlace(u32(max(-1 - node, 0)), vec2i(cell), grid - cell);
}
`;

export const terrainFieldWgsl = ({ recipe: { shape } }: PlanetPlan): string => `
${isTiled(shape) ? TILED_HEIGHT_WGSL : WHOLE_HEIGHT_WGSL}
fn dominantFace(direction: vec3f) -> u32 {
  var face = 0u;
  var best = -2.0;
  for (var f = 0u; f < 6u; f++) {
    let facing = dot(direction, FACE_NORMALS[f]);
    if (facing > best) {
      best = facing;
      face = f;
    }
  }
  return face;
}

struct GridPlace {
  chunk: u32,
  cell: vec2i,
  share: vec2f,
}
${isTiled(shape) ? tiledPlaceWgsl(shape) : WHOLE_PLACE_WGSL}
fn terrainHeight(direction: vec3f) -> f32 {
  let place = gridPlace(direction);
  let i = place.cell.x;
  let j = place.cell.y;
  let top = mix(storedHeight(place.chunk, i, j), storedHeight(place.chunk, i + 1, j), place.share.x);
  let bottom = mix(storedHeight(place.chunk, i, j + 1), storedHeight(place.chunk, i + 1, j + 1), place.share.x);
  return mix(top, bottom, place.share.y);
}

const SHADOW_STEPS_NEAR = ${LONG_SHADOWS.stepsNear};
const SHADOW_STEPS_FAR = ${LONG_SHADOWS.stepsFar};

fn shadowSteps(viewDistance: f32) -> i32 {
  return i32(mix(f32(SHADOW_STEPS_NEAR), f32(SHADOW_STEPS_FAR), smoothstep(20.0, 250.0, viewDistance)));
}

${LOW_SUN_WGSL}
fn terrainShadow(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  var visibility = 1.0;
  var t = 0.08;
  let stride = 48.0 / f32(steps);
  let low = lowSunOver(origin, sun);
  let edge = mix(${LONG_SHADOWS.soft.toFixed(1)}, ${LONG_SHADOWS.sharp.toFixed(1)}, low);
  let growth = (pow(${(LONG_SHADOWS.reachMetres / LONG_SHADOWS.growsFromMetres).toFixed(3)}, 1.0 / f32(steps)) - 1.0) * low;
  for (var step = 0; step < min(steps, SHADOW_STEPS_NEAR); step++) {
    let p = origin + sun * t;
    let r = length(p);
    if (r >= TERRAIN_TOP) {
      break;
    }
    let clearance = r - PLANET_RADIUS - terrainHeight(p / r);
    if (clearance < 0.0) {
      return 0.0;
    }
    visibility = min(visibility, edge * clearance / t);
    t += max(max(0.12, clearance * 0.6) * stride, t * growth);
  }
  return smoothstep(0.0, 1.0, visibility);
}
`;
