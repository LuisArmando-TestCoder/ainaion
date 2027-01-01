/** @central What every scatter shader of solids shares: the instance it writes, finding the lattice cell a thread works on, which biome's palette rules a spot, and emitting an instance into the stretch of the buffer that belongs to its kind. `emitOnLand` also writes how damp and how shaded the land is there, for what grows. */
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { FLORA_BIOMES, type FloraBiome } from '../../world/palettes.ts';
import { SOLIDS_EACH, type SolidSet } from '../../world/solid-set.ts';
import { sownCellWgsl } from '../../techniques/index.ts';
import { SOLID_ARGS } from '../scattered-pass.ts';

const biome = (name: FloraBiome): string => `${FLORA_BIOMES.indexOf(name)}.0`;

export const SOLID_STRUCT_WGSL = `
struct Solid {
  root: vec4f,
  up: vec4f,
  look: vec4f,
  stands: vec4f,
}
`;

export function solidScatterWgsl(layout: GrassLayout, set: SolidSet, aboveSea: number): string {
  const kinds = Object.keys(set).length;
  return `
${SOLID_STRUCT_WGSL}
struct SolidParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}

@group(1) @binding(0) var<uniform> params: SolidParams;
@group(1) @binding(1) var<storage, read_write> solids: array<Solid, ${SOLIDS_EACH * kinds}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, ${SOLID_ARGS * kinds}>;

${sownCellWgsl(layout)}
const REACH = ${layout.reachMetres.toFixed(3)};
const MOST_OF_A_KIND: u32 = ${SOLIDS_EACH}u;
const EDGE_SLACK = 0.02;
const SALT: u32 = ${layout.layer.salt}u;

struct SolidCell {
  direction: vec3f,
  traits: u32,
  cell: vec3i,
  stands: bool,
}

fn traitsOf(cell: vec3i) -> u32 {
  return hash3(cell, SEED + 100u + SALT);
}

fn solidCell(thread: u32) -> SolidCell {
  let site = sownCell(thread);
  if (!site.isSown) {
    return SolidCell(vec3f(0.0), 0u, vec3i(0), false);
  }
  let direction = placeIn(site.at, vec2f(0.5));
  return SolidCell(direction, traitsOf(site.at), site.at, !isOffFace(site.at, direction));
}

fn isInCell(cell: vec3i, direction: vec3f) -> bool {
  let face = dominantFace(direction);
  let place = atan(vec2f(dot(direction, FACE_RIGHTS[face]), dot(direction, FACE_DOWNS[face])) / dot(direction, FACE_NORMALS[face])) / QUARTER_TURN;
  let off = abs((place + 1.0) / CELL_UV - vec2f(cell.xy) - 0.5);
  return i32(face) == cell.z && max(off.x, off.y) <= 0.5 + EDGE_SLACK;
}

struct Stands {
  long: f32,
  sunned: f32,
  aboveFoot: f32,
}

fn outOfReach(root: vec3f) -> bool {
  return distance(root, params.reference.xyz) > REACH || length(root) < SEA_RADIUS + ${aboveSea.toFixed(3)};
}

fn rulingBiome(shares: Biome) -> f32 {
  var ruling = ${biome('meadow')};
  var most = shares.meadow;
  if (shares.sand > most) {
    ruling = ${biome('sand')};
    most = shares.sand;
  }
  if (shares.snow > most) {
    ruling = ${biome('snow')};
    most = shares.snow;
  }
  if (shares.rock > most) {
    ruling = ${biome('rock')};
  }
  return ruling;
}

fn emitOnLand(kind: u32, root: vec3f, up: vec3f, own: f32, ruler: f32, turn: f32, size: f32, stands: Stands, land: vec2f) {
  let counter = kind * ${SOLID_ARGS}u + 1u;
  let index = atomicAdd(&drawArgs[counter], 1u);
  if (index >= MOST_OF_A_KIND) {
    atomicSub(&drawArgs[counter], 1u);
    return;
  }
  solids[kind * MOST_OF_A_KIND + index] = Solid(vec4f(root, f32(kind)), vec4f(up, own), vec4f(ruler, turn, size, land.x), vec4f(stands.long, stands.sunned, stands.aboveFoot, land.y));
}

fn emitStanding(kind: u32, root: vec3f, up: vec3f, own: f32, ruler: f32, turn: f32, size: f32, stands: Stands) {
  emitOnLand(kind, root, up, own, ruler, turn, size, stands, vec2f(0.0));
}

fn emit(kind: u32, root: vec3f, up: vec3f, own: f32, ruler: f32, turn: f32, size: f32) {
  emitStanding(kind, root, up, own, ruler, turn, size, Stands(1.0, 1.0, 0.0));
}
`;
}
