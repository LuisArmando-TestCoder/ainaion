/** @central The faces of worked stone as repeating pictures, made once from nothing but numbers. Each kind of work has its own: coursed ashlar whose stones differ in length and height, bossed stones that swell out of a flat margin, dressed stone with the strokes of the chisel, worn paving, slates that lie over one another, and a grain with pits and lichen that covers them all from close by. A picture keeps the lean of the face, how high it stands, and a number of its own for every stone. STONE_RELIEF says how many metres lie between the deepest joint and the highest face. */
import { STONE_COURSES, STONE_TILE } from '../../mesh/bridges/masonry-mesh.ts';
import { f } from './wgsl-values.ts';

export const STONE_LAYERS = ['ashlar', 'bossed', 'dressed', 'paving', 'slate', 'grain'] as const;
export const STONE_RELIEF = { ashlar: 0.03, bossed: 0.13, dressed: 0.01, paving: 0.026, slate: 0.035, grain: 0.012 } as const satisfies Readonly<Record<(typeof STONE_LAYERS)[number], number>>;
export const STONE_PICTURE = { texels: 1024, workgroup: 8, joint: 0.009, worn: 0.034, grainTile: 1.1 } as const;

const LAYER = (name: (typeof STONE_LAYERS)[number]): string => `${STONE_LAYERS.indexOf(name)}u`;
const reliefs = STONE_LAYERS.map((name) => f(STONE_RELIEF[name])).join(', ');

export const STONE_BAKE_WGSL = `
@group(0) @binding(0) var made: texture_storage_2d_array<rgba16float, write>;
const TILE = ${f(STONE_TILE)};

fn chances(cell: vec2i, salt: u32) -> vec4f {
  let own = vec2u(cell);
  var h = vec4u(own.x * 1597334677u + own.y * 3812015801u + salt * 2798796415u + 977u) * vec4u(1u, 2654435769u, 3266489917u, 668265263u);
  h = (h ^ (h >> vec4u(15u))) * 2246822519u;
  h = (h ^ (h >> vec4u(13u))) * 3266489917u;
  return vec4f(h >> vec4u(8u)) / 16777216.0;
}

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
  let slid = p.x + (f32(bed % 2) * 0.5 + 0.22 * chances(vec2i(bed, 41), salt).x) * wide;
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

fn faceOf(piece: Piece, p: vec2f, joint: f32, worn: f32) -> f32 {
  let ragged = 0.005 * noise(p, vec2i(48), 21u) + 0.003 * noise(p, vec2i(128), 22u);
  let chipped = 0.022 * smoothstep(0.38, 0.7, noise(p, vec2i(26), 23u));
  let edge = piece.edge + ragged - chipped;
  return 0.78 * smoothstep(joint * 0.4, joint * 1.7, edge) + 0.22 * smoothstep(joint, joint + worn, edge);
}

fn leaning(piece: Piece, much: f32) -> f32 {
  return much * (dot(piece.at / max(piece.half, vec2f(0.05)), piece.chance.yz * 2.0 - 1.0) + (piece.chance.x - 0.5));
}

fn heightAt(p: vec2f, layer: u32) -> vec2f {
  if (layer == ${LAYER('ashlar')}) {
    let piece = pieceAt(p, 8, 5, 0.42, 0.72, 0.012, 101u);
    let face = faceOf(piece, p, ${f(STONE_PICTURE.joint)}, ${f(STONE_PICTURE.worn)});
    let hewn = 0.09 * layered(p, 22, 31u) + 0.05 * layered(p, 64, 35u) * piece.chance.w;
    return vec2f(face * (0.72 + leaning(piece, 0.13) + hewn), piece.chance.x);
  }
  if (layer == ${LAYER('bossed')}) {
    let piece = pieceAt(p, 5, 3, 0.16, 0.36, 0.014, 201u);
    let face = faceOf(piece, p, 0.011, 0.02);
    let within = max(piece.edge - 0.075, 0.0);
    let swell = 1.0 - exp(-within * 11.0);
    let broken = 0.7 + 0.42 * layered(p, 9, 41u) + 0.16 * layered(p, 34, 45u);
    return vec2f(face * 0.28 + swell * 0.52 * clamp(broken, 0.25, 1.35) + leaning(piece, 0.03) * face, piece.chance.x);
  }
  if (layer == ${LAYER('dressed')}) {
    let piece = pieceAt(p, ${STONE_COURSES.dressed}, ${STONE_COURSES.dressedBlocks}, 0.0, 0.0, 0.015, 301u);
    let cells = vec2i(150, 34);
    let strokes = noise(vec2f(p.x + p.y * select(1.0, -1.0, piece.chance.x > 0.5), p.y), cells, 51u);
    let margin = smoothstep(0.03, 0.045, piece.edge);
    let face = smoothstep(0.004, 0.02, piece.edge + 0.004 * noise(p, vec2i(60), 52u));
    return vec2f(face * (0.66 + margin * 0.24 * strokes + 0.16 * layered(p, 12, 53u) + 0.08 * layered(p, 80, 57u)), piece.chance.x);
  }
  if (layer == ${LAYER('paving')}) {
    let piece = pieceAt(p, 6, 5, 0.5, 0.8, 0.032, 401u);
    let face = faceOf(piece, p, 0.012, 0.045);
    let trodden = 1.0 - 0.22 * exp(-dot(piece.at, piece.at) * 9.0);
    return vec2f(face * (0.7 + leaning(piece, 0.16) + 0.07 * layered(p, 16, 61u)) * trodden, piece.chance.x);
  }
  if (layer == ${LAYER('slate')}) {
    let piece = pieceAt(p, 16, 14, 0.0, 0.3, 0.008, 501u);
    let share = clamp(0.5 - piece.at.y / (2.0 * piece.half.y), 0.0, 1.0);
    let gap = smoothstep(0.002, 0.012, piece.half.x - abs(piece.at.x) + 0.003 * noise(p, vec2i(90), 71u));
    return vec2f((0.18 + 0.62 * share + 0.16 * (piece.chance.z - 0.5)) * mix(0.35, 1.0, gap) + 0.06 * layered(p, 30, 72u), piece.chance.x);
  }
  let pits = smoothstep(0.32, 0.62, noise(p, vec2i(46), 81u)) + 0.7 * smoothstep(0.36, 0.6, noise(p, vec2i(110), 82u));
  let lichen = smoothstep(0.1, 0.42, layered(p, 7, 91u)) * (0.6 + 0.4 * noise(p, vec2i(60), 95u));
  return vec2f(0.7 + 0.13 * layered(p, 24, 83u) + 0.1 * noise(p, vec2i(220), 88u) - 0.22 * pits, clamp(lichen, 0.0, 1.0));
}

@compute @workgroup_size(${STONE_PICTURE.workgroup}, ${STONE_PICTURE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec2f(id.xy) + 0.5) * TILE / ${f(STONE_PICTURE.texels)};
  textureStore(made, id.xy, id.z, vec4f(clamp(heightAt(p, id.z), vec2f(0.0), vec2f(1.0)), 0.0, 1.0));
}
`;

export const STONE_LEAN_WGSL = `
@group(0) @binding(0) var hewn: texture_2d_array<f32>;
@group(0) @binding(1) var made: texture_storage_2d_array<rgba8unorm, write>;
const RELIEF = array<f32, ${STONE_LAYERS.length}>(${reliefs});

fn heightBeside(at: vec3u, step: vec2i) -> f32 {
  return textureLoad(hewn, vec2u(vec2i(at.xy) + step + ${STONE_PICTURE.texels}) % ${STONE_PICTURE.texels}u, at.z, 0).x;
}

@compute @workgroup_size(${STONE_PICTURE.workgroup}, ${STONE_PICTURE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let metres = select(${f(STONE_TILE)}, ${f(STONE_PICTURE.grainTile)}, id.z == ${LAYER('grain')}) / ${f(STONE_PICTURE.texels)};
  let slope = vec2f(heightBeside(id, vec2i(1, 0)) - heightBeside(id, vec2i(-1, 0)), heightBeside(id, vec2i(0, 1)) - heightBeside(id, vec2i(0, -1))) * RELIEF[id.z] / (2.0 * metres);
  let normal = normalize(vec3f(-slope, 1.0));
  textureStore(made, id.xy, id.z, vec4f(normal.xy * 0.5 + 0.5, textureLoad(hewn, id.xy, id.z, 0).xy));
}
`;
