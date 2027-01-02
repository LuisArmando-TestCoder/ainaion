/** @central What every baked face is made with, stone and wood and cloth alike. A face is a square picture that repeats without a seam, worked out once from nothing but numbers: `BONDED_PIECES_WGSL` is the laying of pieces in uneven rows, `FACE_NOISE_WGSL` adds the noise that closes on itself at the edge of the picture, `PAVING_WGSL` the worn paving that bridges and houses share, `FACE_GRID_WGSL` finds which way a picture runs over a surface that wears it, `faceLeanWgsl` turns the heights of a face into the way it leans, and `faceCoatWgsl` keeps its own paint and how much of it is bare metal. Who bakes says with TILE how many metres a picture is wide while it is worked out. */
import { BOND_SLIDES, bondedPieceWgsl, STONE_BONDS } from '../../mappings/geometry/index.ts';
import { f } from './wgsl-values.ts';

export const BAKED_FACE = { texels: 1024, workgroup: 8 } as const;

export interface FaceRelief {
  readonly relief: number;
  readonly metres: number;
}

export const FACE_GRID_WGSL = `
struct Grid {
  right: vec3f,
  over: vec3f,
}

fn gridOf(n: vec3f, across: vec3f, down: vec3f, acrossOn: vec2f, downOn: vec2f) -> Grid {
  let a = cross(down, n);
  let b = cross(n, across);
  let right = a * acrossOn.x + b * downOn.x;
  let over = a * acrossOn.y + b * downOn.y;
  let size = 1.0 / sqrt(max(max(dot(right, right), dot(over, over)), 1e-20));
  return Grid(right * size, over * size);
}
`;

export const BONDED_PIECES_WGSL = `
fn chances(cell: vec2i, salt: u32) -> vec4f {
  let own = vec2u(cell);
  var h = vec4u(own.x * 1597334677u + own.y * 3812015801u + salt * 2798796415u + 977u) * vec4u(1u, 2654435769u, 3266489917u, 668265263u);
  h = (h ^ (h >> vec4u(15u))) * 2246822519u;
  h = (h ^ (h >> vec4u(13u))) * 3266489917u;
  return vec4f(h >> vec4u(8u)) / 16777216.0;
}

struct Piece {
  half: vec2f,
  at: vec2f,
  chance: vec4f,
  edge: f32,
}

fn pieceAt(p: vec2f, rows: i32, columns: i32, unevenRows: f32, unevenColumns: f32, corner: f32, salt: u32) -> Piece {
  let tall = TILE / f32(rows);
  var row = i32(floor(p.y / tall));
  row += select(0, 1, p.y >= rowLine(row + 1, rows, unevenRows, salt)) - select(0, 1, p.y < rowLine(row, rows, unevenRows, salt));
  let low = rowLine(row, rows, unevenRows, salt);
  let high = rowLine(row + 1, rows, unevenRows, salt);
  let bed = ((row % rows) + rows) % rows;
  let wide = TILE / f32(columns);
  let slid = p.x + (f32(bed % 2) * ${f(BOND_SLIDES.everyOther)} + ${f(BOND_SLIDES.byChance)} * chances(vec2i(bed, ${BOND_SLIDES.salt}), salt).x) * wide;
  var column = i32(floor(slid / wide));
  let left = columnLine(column, bed, columns, unevenColumns, salt);
  let right = columnLine(column + 1, bed, columns, unevenColumns, salt);
  column += select(0, 1, slid >= right) - select(0, 1, slid < left);
  let start = columnLine(column, bed, columns, unevenColumns, salt);
  let ends = columnLine(column + 1, bed, columns, unevenColumns, salt);
  let half = vec2f(ends - start, high - low) * 0.5;
  let at = vec2f(slid - (start + ends) * 0.5, p.y - (low + high) * 0.5);
  let q = abs(at) - half + corner;
  let edge = corner - length(max(q, vec2f(0.0))) - min(max(q.x, q.y), 0.0);
  return Piece(half, at, chances(vec2i(((column % columns) + columns) % columns, bed), salt + 7u), edge);
}

fn rowLine(row: i32, rows: i32, uneven: f32, salt: u32) -> f32 {
  let own = ((row % rows) + rows) % rows;
  return (f32(row) + select(uneven * (chances(vec2i(own, 77), salt).x - 0.5), 0.0, own == 0)) * TILE / f32(rows);
}

fn columnLine(column: i32, bed: i32, columns: i32, uneven: f32, salt: u32) -> f32 {
  let own = ((column % columns) + columns) % columns;
  return (f32(column) + uneven * (chances(vec2i(own, bed), salt).y - 0.5)) * TILE / f32(columns);
}
`;

export const FACE_NOISE_WGSL = `${BONDED_PIECES_WGSL}
fn wrapped(cell: vec2i, cells: vec2i) -> vec2i {
  return ((cell % cells) + cells) % cells;
}

fn slopeAt(corner: vec2i, cells: vec2i, salt: u32) -> vec2f {
  let turn = chances(wrapped(corner, cells), salt).x * 6.2831853;
  return vec2f(cos(turn), sin(turn));
}

fn noise(p: vec2f, cells: vec2i, salt: u32) -> f32 {
  let at = p / TILE * vec2f(cells);
  let corner = vec2i(floor(at));
  let inside = fract(at);
  let ease = inside * inside * inside * (inside * (inside * 6.0 - 15.0) + 10.0);
  let low = mix(dot(slopeAt(corner, cells, salt), inside), dot(slopeAt(corner + vec2i(1, 0), cells, salt), inside - vec2f(1.0, 0.0)), ease.x);
  let high = mix(dot(slopeAt(corner + vec2i(0, 1), cells, salt), inside - vec2f(0.0, 1.0)), dot(slopeAt(corner + vec2i(1, 1), cells, salt), inside - vec2f(1.0, 1.0)), ease.x);
  return mix(low, high, ease.y) * 1.4;
}

fn layered(p: vec2f, cells: i32, salt: u32) -> f32 {
  return noise(p, vec2i(cells), salt) + 0.5 * noise(p, vec2i(cells * 2), salt + 1u) + 0.25 * noise(p, vec2i(cells * 4), salt + 2u) + 0.125 * noise(p, vec2i(cells * 8), salt + 3u);
}

fn faceOf(piece: Piece, p: vec2f, joint: f32, worn: f32) -> f32 {
  let ragged = 0.005 * noise(p, vec2i(48), 21u) + 0.003 * noise(p, vec2i(128), 22u);
  let chipped = 0.022 * smoothstep(0.38, 0.7, noise(p, vec2i(26), 23u));
  let edge = piece.edge + ragged - chipped;
  return 0.78 * smoothstep(joint * 0.4, joint * 1.7, edge) + 0.22 * smoothstep(joint, joint + worn, edge);
}

fn leaning(piece: Piece, much: f32) -> f32 {
  return much * (dot(piece.at / max(piece.half, vec2f(0.05)), piece.chance.yz * 2.0 - 1.0) + (piece.chance.x - 0.5));
}
`;

export const PAVING_WGSL = `
fn pavingAt(p: vec2f) -> vec2f {
  let piece = ${bondedPieceWgsl(STONE_BONDS.paving)};
  let face = faceOf(piece, p, 0.012, 0.045);
  let trodden = 1.0 - 0.22 * exp(-dot(piece.at, piece.at) * 9.0);
  return vec2f(face * (0.7 + leaning(piece, 0.16) + 0.07 * layered(p, 16, 61u)) * trodden, piece.chance.x);
}
`;

export const faceLeanWgsl = (faces: readonly FaceRelief[], texels: number = BAKED_FACE.texels): string => `
@group(0) @binding(0) var worked: texture_2d_array<f32>;
@group(0) @binding(1) var made: texture_storage_2d_array<rgba8unorm, write>;
const STEEP = array<f32, ${faces.length}>(${faces.map(({ relief, metres }) => f((relief * texels) / (2 * metres))).join(', ')});

fn heightBeside(at: vec3u, step: vec2i) -> f32 {
  return textureLoad(worked, vec2u(vec2i(at.xy) + step + ${texels}) % ${texels}u, at.z, 0).x;
}

@compute @workgroup_size(${BAKED_FACE.workgroup}, ${BAKED_FACE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let slope = vec2f(heightBeside(id, vec2i(1, 0)) - heightBeside(id, vec2i(-1, 0)), heightBeside(id, vec2i(0, 1)) - heightBeside(id, vec2i(0, -1))) * STEEP[id.z];
  let normal = normalize(vec3f(-slope, 1.0));
  textureStore(made, id.xy, id.z, vec4f(normal.xy * 0.5 + 0.5, textureLoad(worked, id.xy, id.z, 0).xy));
}
`;

const pictureWgsl = (tile: number, texels: number, format: GPUTextureFormat, shapes: string, texel: string): string => `
@group(0) @binding(0) var made: texture_storage_2d_array<${format}, write>;
const TILE = ${f(tile)};
${FACE_NOISE_WGSL}
${shapes}
@compute @workgroup_size(${BAKED_FACE.workgroup}, ${BAKED_FACE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + 0.5) * TILE / ${f(texels)};
  textureStore(made, id.xy, id.z, ${texel});
}
`;

export const faceHeightWgsl = (tile: number, heightAt: string, texels: number = BAKED_FACE.texels): string => pictureWgsl(tile, texels, 'rgba16float', heightAt, 'vec4f(clamp(heightAt(p, id.z), vec2f(0.0), vec2f(1.0)), 0.0, 1.0)');

export const faceCoatWgsl = (tile: number, coatAt: string, texels: number = BAKED_FACE.texels): string => pictureWgsl(tile, texels, 'rgba8unorm', coatAt, 'clamp(coatAt(p, id.z), vec4f(0.0), vec4f(1.0))');
