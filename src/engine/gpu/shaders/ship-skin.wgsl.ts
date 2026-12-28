/** @central The skin of every ship: painted plates with gaps, vents, hatches and rivets, and between them bare machinery. A third holds the wear: long streaks, wide blots and fine grain. All three are repeating pictures that are made once; their smaller copies let far ships stay calm. `SHIP_SKIN` says for every paint which of the two it wears, at what size, how dirty it is and how much paint its edges have lost. Dirt runs along the flight, chips show bare metal, a few plates were replaced and never repainted, and the boards of the cockpit carry small lamps. */
import { SHIP_PAINTS, type ShipPaint } from '../../world/ship.ts';
import { f, vec3 } from './wgsl-values.ts';

export interface SkinLook {
  readonly wears: 'plates' | 'machinery' | 'nothing';
  readonly size: number;
  readonly lean: number;
  readonly dirt: number;
  readonly chips: number;
  readonly patches: number;
}

export const SHIP_SKIN: Readonly<Record<ShipPaint, SkinLook>> = {
  hull: { wears: 'plates', size: 1, lean: 0.5, dirt: 0.8, chips: 0.9, patches: 1 },
  plate: { wears: 'plates', size: 0.7, lean: 0.8, dirt: 0.6, chips: 0.9, patches: 0 },
  metal: { wears: 'machinery', size: 1, lean: 1, dirt: 0.5, chips: 0.35, patches: 0 },
  mark: { wears: 'plates', size: 1, lean: 0.7, dirt: 0.6, chips: 1, patches: 0 },
  glass: { wears: 'nothing', size: 1, lean: 0, dirt: 0, chips: 0, patches: 0 },
  hot: { wears: 'nothing', size: 1, lean: 0, dirt: 0, chips: 0, patches: 0 },
  board: { wears: 'nothing', size: 1, lean: 0, dirt: 0, chips: 0, patches: 0 },
};

export const PLATES = { tileMetres: [14, 9], rows: 5, splits: 4, stops: 0.36, gap: 0.0105, inset: 0.06, slat: 0.055, rivetsApart: 0.13, rivet: 0.012 } as const;
export const MACHINERY = { tileMetres: [4.4, 1.9], rows: 6, splits: 5, stops: 0.1, gap: 0.008, edge: 0.02, rounds: 0.6 } as const;
export const WEAR = { tileMetres: 8, streaks: [3, 21], blots: [6, 6], grains: [64, 152] } as const;
export const SKIN_PICTURE = { texels: 1024, workgroup: 8, pictures: 3 } as const;

export const SKIN_WEAR = {
  shows: 1.5,
  toneSpread: 0.22,
  gapDark: 0.55,
  dirtColor: [0.52, 0.55, 0.59],
  bareMetal: [0.26, 0.26, 0.27],
  chipsReach: 0.045,
  scuffsFrom: 0.6,
  groundTint: 0.25,
  greyAbove: 0.9,
  tintBelow: 0.05,
  lampMetres: 0.05,
  lampLight: 1.6,
} as const;

const looks = Object.keys(SHIP_PAINTS).map((name) => SHIP_SKIN[name as ShipPaint]);
const table = (name: string, values: (look: SkinLook) => readonly number[]): string => `const ${name} = array<vec4f, ${looks.length}>(${looks.map((look) => `vec4f(${values(look).map(f).join(', ')})`).join(', ')});`;

export const SKIN_BAKE_WGSL = `
@group(0) @binding(0) var made: texture_storage_2d_array<rgba8unorm, write>;

struct Piece {
  low: vec2f,
  high: vec2f,
  at: vec2f,
  chance: vec4f,
}

fn chances(cell: vec2u, salt: u32) -> vec4f {
  var h = vec4u(cell.x * 1597334677u + cell.y * 3812015801u + salt * 2798796415u + 977u) * vec4u(1u, 2654435769u, 3266489917u, 668265263u);
  h = (h ^ (h >> vec4u(15u))) * 2246822519u;
  h = (h ^ (h >> vec4u(13u))) * 3266489917u;
  return vec4f(h >> vec4u(8u)) / 16777216.0;
}

fn pieceAt(share: vec2f, tile: vec2f, rows: u32, splits: u32, stops: f32, salt: u32) -> Piece {
  let grid = share * f32(rows);
  let row = u32(grid.y);
  let slid = grid.x + chances(vec2u(row, 91u), salt).x;
  let cell = vec2u(u32(slid) % rows, row);
  let metres = tile / f32(rows);
  let at = vec2f(fract(slid), fract(grid.y)) * metres;
  var low = vec2f(0.0);
  var high = metres;
  var path = salt * 64u + 1u;
  for (var i = 0u; i < min(splits, ${Math.max(PLATES.splits, MACHINERY.splits)}u); i++) {
    let chance = chances(cell, path);
    if (i > 0u && chance.x < stops) {
      break;
    }
    let size = high - low;
    let isWide = size.x > size.y * 1.25;
    let cut = mix(low, high, 0.28 + 0.44 * chance.y);
    if (isWide) {
      let isPast = at.x > cut.x;
      low.x = select(low.x, cut.x, isPast);
      high.x = select(cut.x, high.x, isPast);
      path = path * 2u + u32(isPast);
    } else {
      let isPast = at.y > cut.y;
      low.y = select(low.y, cut.y, isPast);
      high.y = select(cut.y, high.y, isPast);
      path = path * 2u + u32(isPast);
    }
  }
  return Piece(low, high, at, chances(cell, path + 4096u));
}

struct Edge {
  away: f32,
  outward: vec2f,
}

fn edgeOf(piece: Piece) -> Edge {
  let toLow = piece.at - piece.low;
  let toHigh = piece.high - piece.at;
  let nearest = min(toLow, toHigh);
  let sideways = select(1.0, -1.0, toLow.x < toHigh.x);
  let upward = select(1.0, -1.0, toLow.y < toHigh.y);
  return Edge(min(nearest.x, nearest.y), select(vec2f(0.0, upward), vec2f(sideways, 0.0), nearest.x < nearest.y));
}

fn plates(share: vec2f) -> vec4f {
  let piece = pieceAt(share, vec2f(${PLATES.tileMetres.map(f).join(', ')}), ${PLATES.rows}u, ${PLATES.splits}u, ${f(PLATES.stops)}, 1u);
  let edge = edgeOf(piece);
  let size = piece.high - piece.low;
  let small = min(size.x, size.y);
  let gap = ${f(PLATES.gap)};
  var open = smoothstep(gap * 0.4, gap, edge.away);
  var lean = edge.outward * (1.0 - smoothstep(gap, gap * 2.6, edge.away)) * 0.6;
  let kind = piece.chance.w;
  if (kind < 0.2 && small > 0.24) {
    let inset = edge.away - ${f(PLATES.inset)};
    open *= mix(0.45, 1.0, smoothstep(gap * 0.3, gap * 0.8, abs(inset)));
    lean += edge.outward * (1.0 - smoothstep(0.0, gap * 1.6, abs(inset))) * 0.5;
  } else if (kind < 0.33 && small < 0.42 && edge.away > gap * 2.6) {
    let across = select(piece.at.x - piece.low.x, piece.at.y - piece.low.y, size.y > size.x);
    let slat = fract(across / ${f(PLATES.slat)});
    let turned = select(vec2f(1.0, 0.0), vec2f(0.0, 1.0), size.y > size.x);
    open *= mix(0.2, 1.0, smoothstep(0.0, 0.45, slat));
    lean += turned * 0.7 * (1.0 - slat);
  } else if (kind > 0.62) {
    let beside = select(piece.at.x - piece.low.x, piece.at.y - piece.low.y, abs(edge.outward.x) > 0.5);
    let toRivet = vec2f(edge.away - 0.034, (fract(beside / ${f(PLATES.rivetsApart)}) - 0.5) * ${f(PLATES.rivetsApart)});
    open *= mix(0.55, 1.0, smoothstep(${f(PLATES.rivet * 0.5)}, ${f(PLATES.rivet)}, length(toRivet)));
  }
  return vec4f(lean * 0.5 + 0.5, open, piece.chance.z);
}

fn machinery(share: vec2f) -> vec4f {
  let piece = pieceAt(share, vec2f(${MACHINERY.tileMetres.map(f).join(', ')}), ${MACHINERY.rows}u, ${MACHINERY.splits}u, ${f(MACHINERY.stops)}, 2u);
  let edge = edgeOf(piece);
  let size = piece.high - piece.low;
  let high = piece.chance.x;
  var lean = edge.outward * (1.0 - smoothstep(${f(MACHINERY.gap)}, ${f(MACHINERY.edge)}, edge.away)) * (0.35 + 0.65 * high);
  var open = mix(0.1, 1.0, smoothstep(0.0, ${f(MACHINERY.edge)}, edge.away)) * mix(0.35, 1.0, high);
  let isRound = piece.chance.w < ${f(MACHINERY.rounds)};
  if (isRound) {
    let isUpright = size.y > size.x;
    let across = select((piece.at.y - piece.low.y) / size.y, (piece.at.x - piece.low.x) / size.x, isUpright) * 2.0 - 1.0;
    let beside = select(piece.at.x - piece.low.x, piece.at.y - piece.low.y, isUpright);
    let ring = smoothstep(0.0, 0.25, abs(fract(beside / 0.075) - 0.5));
    lean = select(vec2f(0.0, across), vec2f(across, 0.0), isUpright) * 0.95;
    open = mix(0.12, 1.0, 1.0 - across * across * across * across) * mix(0.6, 1.0, ring);
  } else if (piece.chance.w > 0.82) {
    let slat = fract((piece.at.x + piece.at.y * 0.0) / 0.03);
    open *= mix(0.25, 1.0, smoothstep(0.1, 0.4, abs(slat - 0.5)));
  }
  return vec4f(clamp(lean, vec2f(-1.0), vec2f(1.0)) * 0.5 + 0.5, clamp(open, 0.0, 1.0), piece.chance.z);
}

fn slopeAt(corner: vec2u, cells: vec2u, salt: u32) -> vec2f {
  let turn = chances(corner % cells, salt).x * 6.2831853;
  return vec2f(cos(turn), sin(turn));
}

fn worn(share: vec2f, cells: vec2u, salt: u32) -> f32 {
  let at = share * vec2f(cells);
  let corner = vec2u(at);
  let inside = fract(at);
  let ease = inside * inside * inside * (inside * (inside * 6.0 - 15.0) + 10.0);
  let low = mix(dot(slopeAt(corner, cells, salt), inside), dot(slopeAt(corner + vec2u(1u, 0u), cells, salt), inside - vec2f(1.0, 0.0)), ease.x);
  let high = mix(dot(slopeAt(corner + vec2u(0u, 1u), cells, salt), inside - vec2f(0.0, 1.0)), dot(slopeAt(corner + vec2u(1u, 1u), cells, salt), inside - vec2f(1.0, 1.0)), ease.x);
  return clamp(mix(low, high, ease.y), -1.0, 1.0) * 0.5 + 0.5;
}

@compute @workgroup_size(${SKIN_PICTURE.workgroup}, ${SKIN_PICTURE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  let share = (vec2f(id.xy) + 0.5) / ${f(SKIN_PICTURE.texels)};
  if (id.z == 2u) {
    textureStore(made, id.xy, id.z, vec4f(worn(share, vec2u(${WEAR.streaks.join('u, ')}u), 11u), worn(share, vec2u(${WEAR.blots.join('u, ')}u), 12u), worn(share, vec2u(${WEAR.grains.join('u, ')}u), 13u), 1.0));
    return;
  }
  textureStore(made, id.xy, id.z, select(plates(share), machinery(share), id.z == 1u));
}
`;

export const SKIN_SHRINK_WGSL = `
@group(0) @binding(0) var larger: texture_2d_array<f32>;
@group(0) @binding(1) var smaller: texture_storage_2d_array<rgba8unorm, write>;

@compute @workgroup_size(${SKIN_PICTURE.workgroup}, ${SKIN_PICTURE.workgroup})
fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(smaller))) {
    return;
  }
  let four = id.xy * 2u;
  let sum = textureLoad(larger, four, id.z, 0) + textureLoad(larger, four + vec2u(1u, 0u), id.z, 0) + textureLoad(larger, four + vec2u(0u, 1u), id.z, 0) + textureLoad(larger, four + vec2u(1u, 1u), id.z, 0);
  textureStore(smaller, id.xy, id.z, sum * 0.25);
}
`;

const tileOf = ({ wears, size }: SkinLook): readonly number[] => (wears === 'machinery' ? MACHINERY : PLATES).tileMetres.map((metres) => 1 / (metres * size));

export const SHIP_SKIN_WGSL = `
@group(1) @binding(2) var skinPictures: texture_2d_array<f32>;
@group(1) @binding(3) var skinSampler: sampler;
${table('SKIN_SIZES', (look) => [...tileOf(look), look.lean, look.wears === 'machinery' ? 1 : 0])}
${table('SKIN_WEARS', ({ dirt, chips, patches, wears }) => [dirt, chips, patches, wears === 'nothing' ? 0 : 1])}

struct Face {
  along: vec3f,
  level: vec3f,
  normal: vec3f,
}

struct Skin {
  base: vec3f,
  leans: vec3f,
  shines: f32,
}

fn faceOf(along: vec3f, normal: vec3f) -> Face {
  let up = normalize(normal);
  let ahead = normalize(along - up * dot(along, up));
  return Face(ahead, cross(up, ahead), up);
}

fn offFace(face: Face, direction: vec3f) -> vec3f {
  return normalize(face.along * direction.x + face.level * direction.y + face.normal * direction.z);
}

fn skinAt(place: vec2f, dx: vec2f, dy: vec2f, local: vec3f, nearest: f32, detail: f32, paint: u32, face: vec2f, color: vec3f, plate: vec3f, tint: vec3f) -> Skin {
  let sizes = SKIN_SIZES[paint];
  let wear = SKIN_WEARS[paint];
  let kept = textureSampleGrad(skinPictures, skinSampler, place * sizes.xy, i32(sizes.w), dx * sizes.xy, dy * sizes.xy);
  if (wear.w < 0.5) {
    return Skin(color, vec3f(0.0, 0.0, 1.0), 1.0);
  }
  let wearSize = ${f(1 / WEAR.tileMetres)};
  let worn = textureSampleGrad(skinPictures, skinSampler, place * wearSize + face * 0.137, 2, dx * wearSize, dy * wearSize).xyz * 2.0 - 1.0;
  let streak = worn.x * ${f(SKIN_WEAR.shows)};
  let blot = worn.y * ${f(SKIN_WEAR.shows)};
  let fine = worn.z * ${f(SKIN_WEAR.shows)};
  let isGrey = smoothstep(${f(SKIN_WEAR.greyAbove)}, ${f(SKIN_WEAR.greyAbove + 0.02)}, kept.w) * wear.z;
  let isTinted = (1.0 - smoothstep(${f(SKIN_WEAR.tintBelow - 0.02)}, ${f(SKIN_WEAR.tintBelow)}, kept.w)) * wear.z;
  let painted = mix(mix(color, plate, isGrey * 0.75), tint, isTinted * 0.85) * (1.0 + (kept.w - 0.5) * ${f(SKIN_WEAR.toneSpread)});
  let aft = smoothstep(0.5, -5.0, local.z);
  let dirt = clamp(smoothstep(-0.12, 0.5, streak + 0.7 * blot + 0.16 * aft) + 0.35 * (1.0 - kept.z), 0.0, 1.0) * wear.x;
  let chipping = max(0.1 + streak + 1.1 * fine + 0.4 * blot, 0.0) * ${f(SKIN_WEAR.chipsReach)};
  let edge = 1.0 - smoothstep(chipping * 0.7, chipping + 0.004, nearest);
  let scuff = smoothstep(${f(SKIN_WEAR.scuffsFrom)}, ${f(SKIN_WEAR.scuffsFrom + 0.05)}, fine + 0.6 * blot + 0.25 * streak);
  let bare = clamp(edge + scuff, 0.0, 1.0) * wear.y * detail;
  let base = mix(painted, ${vec3(SKIN_WEAR.bareMetal)}, bare) * (1.0 - dirt * ${vec3(SKIN_WEAR.dirtColor)}) * (1.0 - ${f(SKIN_WEAR.gapDark)} * (1.0 - kept.z));
  let leans = normalize(vec3f((kept.xy * 2.0 - 1.0) * sizes.z, 1.0));
  return Skin(base, leans, (1.0 - 0.6 * dirt) * mix(1.0, 1.7, bare) * kept.z);
}

fn boardLamps(place: vec2f, seconds: f32) -> vec3f {
  let at = place / ${f(SKIN_WEAR.lampMetres)};
  let group = floor(at / vec2f(5.0, 4.0));
  let ofGroup = fract(sin(dot(group, vec2f(12.99, 78.23))) * 43758.5);
  let inGroup = at / vec2f(5.0, 4.0) - group;
  if (ofGroup < 0.34) {
    let rim = min(min(inGroup.x, 1.0 - inGroup.x) * 5.0, min(inGroup.y, 1.0 - inGroup.y) * 4.0);
    let lines = 0.25 + 0.75 * step(0.72, fract(inGroup.x * 6.0)) + 0.5 * step(0.8, fract(inGroup.y * 5.0));
    let wave = smoothstep(0.1, 0.0, abs(inGroup.y - 0.5 - 0.28 * sin(inGroup.x * 9.0 + ofGroup * 40.0 + seconds * 0.8)));
    return mix(vec3f(0.9, 0.34, 0.05), vec3f(0.1, 0.55, 0.75), step(0.17, ofGroup)) * (0.16 * lines + wave) * smoothstep(0.35, 0.5, rim);
  }
  let cell = floor(at);
  let chance = fract(sin(vec3f(dot(cell, vec2f(127.1, 311.7)), dot(cell, vec2f(269.5, 183.3)), dot(cell, vec2f(419.2, 371.9)))) * 43758.5);
  let away = abs(fract(at) - 0.5);
  let lamp = 1.0 - smoothstep(0.22, 0.3, max(away.x, away.y));
  let lit = step(0.45, chance.x) * (0.5 + 0.5 * step(0.35, fract(chance.y + seconds * 0.12 * step(0.75, chance.z))));
  let color = select(select(vec3f(1.0, 0.36, 0.05), vec3f(0.9, 0.05, 0.03), chance.z > 0.6), vec3f(0.75, 0.82, 0.9), chance.z > 0.82);
  return color * lamp * (lit + 0.06) * step(0.3, fract(chance.x * 7.0 + ofGroup));
}
`;
