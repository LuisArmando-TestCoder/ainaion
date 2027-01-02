/** @central How the hotel in the wall of the rift looks. Every surface has a paint of its own, dyed in the colours its room wears, with the relief of its boards, stones and joints, and each detail settles into its mean once a pixel is too wide to show it, so a floor gains its grain, its knots and its nails as one comes nearer. A room is lit by its own lamps, shaded by what stands in it, darker in its corners, and by the dusk of the rift that comes in at the windows. */
import { LONE_LEAF_WGSL } from '../../mappings/textures/index.ts';
import { LEAF_CODE, WITHIN_SPAN } from '../../mesh/hotel/hotel-mesh.ts';
import { HOTEL_PAINTS, type HotelPaint, SILKS } from '../../world/hotel/hotel-paints.ts';
import { MOST_LAMPS, MOST_SHADES } from '../../world/hotel/hotel-furniture.ts';
import { HOTEL_PIECES } from '../../world/hotel/hotel-pieces.ts';
import { CORNER_SETTLES_WGSL } from '../../mappings/geometry/index.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { CARPET_WGSL } from './carpet.wgsl.ts';
import { HOTEL_SKINS_WGSL, MOSS_PAINT } from './hotel-skins.wgsl.ts';
import { GLASS_WIDE, LANTERN_LIGHT_WGSL } from './lantern-light.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HOTEL_LOOK = {
  lamp: { gain: 0.6, colour: [1, 0.64, 0.36], near: 0.12, bounce: 0.07, shines: 20, falls: 9 },
  corners: { reach: [0.18, 0.7], dark: [0.45, 0.35] },
  dusk: { share: 0.5, metres: 1.8 },
  outside: 0.85,
  throughWindows: { gain: 3.4, from: [1, 14] },
  boards: { wide: 0.17, long: 2.3, gap: 0.0035, knot: 0.05, nail: 0.0045, colour: [0.34, 0.185, 0.085] },
  parquet: { wide: 0.09, long: 0.45, colour: [0.36, 0.2, 0.09] },
  paving: { wide: 0.72, joint: 0.009, colour: [0.27, 0.235, 0.2], inlay: [0.1, 0.13, 0.13] },
  ashlar: { wide: 0.78, tall: 0.36, joint: 0.012, colour: [0.15, 0.135, 0.115] },
  plaster: [0.66, 0.55, 0.41],
  panels: { upTo: 0.95, every: 0.42, colour: [0.3, 0.16, 0.08] },
  beams: { every: 0.8, wide: 0.17, colour: [0.2, 0.115, 0.06] },
  cloths: [[0.42, 0.08, 0.06], [0.09, 0.2, 0.28], [0.15, 0.25, 0.11], [0.27, 0.17, 0.075]],
  wood: [0.34, 0.185, 0.09],
  darkwood: [0.15, 0.078, 0.038],
  linen: [0.72, 0.66, 0.56],
  brass: [0.62, 0.4, 0.14],
  carved: [0.24, 0.215, 0.18],
  stone: [0.4, 0.35, 0.28],
  flag: [0.44, 0.4, 0.34],
  mortar: [0.15, 0.135, 0.11],
  rubble: [0.2, 0.18, 0.155],
  iron: { colour: [0.11, 0.1, 0.092], rust: [0.24, 0.095, 0.04] },
  plank: [0.27, 0.15, 0.075],
  slate: [0.06, 0.066, 0.072],
  pottery: [0.36, 0.15, 0.075],
  leaf: { paint: [0.055, 0.15, 0.045], worn: 0.02, shines: 0.55, differs: 0.5 },
  gilt: [0.78, 0.5, 0.16],
  lacquer: [0.022, 0.016, 0.018],
  water: { colour: [0.02, 0.1, 0.12], waves: 5.5 },
  marble: { slab: 1.15, joint: 0.003 },
  mosaic: { wide: 0.065, joint: 0.004 },
  tuft: 0.34,
  tatami: { wide: 0.9, long: 1.8, straw: [0.36, 0.33, 0.17] },
  shoji: { across: 0.34, tall: 0.46, bar: 0.012, paper: [0.68, 0.6, 0.46], glows: 0.55 },
  chequer: 0.62,
  coffers: { every: 0.95, beam: 0.1 },
  stars: { every: 0.42, night: [0.012, 0.02, 0.06], glows: 3.2 },
  gem: { glows: 1.5 },
  bottles: { shelf: 0.36, wide: 0.11, glows: 0.7 },
  runner: { half: 0.68, rim: 0.09 },
} as const;

const DYES = 5;
const CAGES = 8 + DYES * 4;
export const HOTEL_LIGHT_OFFSETS = { dyes: 8, cages: CAGES, lamps: CAGES + MOST_LAMPS, shades: CAGES + MOST_LAMPS * 5 } as const;
export const HOTEL_LIGHT_FLOATS = HOTEL_LIGHT_OFFSETS.shades + MOST_SHADES * 8;
export const HOTEL_SITE_FLOATS = 16;

const L = HOTEL_LOOK;
const isPaint = (paint: HotelPaint): string => `(paint == ${HOTEL_PAINTS.indexOf(paint)})`;
const caseOf = (paint: HotelPaint): string => `case ${HOTEL_PAINTS.indexOf(paint)}:`;
const chosen = (colours: readonly (readonly number[])[]): string => `array<vec3f, ${colours.length}>(${colours.map(vec3).join(', ')})`;

export const HOTEL_WGSL = `
${ROOTS_COMMON_WGSL}
${GRADIENT_NOISE_WGSL}
${LONE_LEAF_WGSL}
${CORNER_SETTLES_WGSL}
${HOTEL_SKINS_WGSL}
${LANTERN_LIGHT_WGSL}
${CARPET_WGSL}
struct HotelSite { foot: vec4f, ahead: vec4f, up: vec4f, aside: vec4f }
struct HotelShade { low: vec4f, high: vec4f }
struct HotelLight { low: vec4f, high: vec4f, silk: vec4f, cloth: vec4f, wood: vec4f, stone: vec4f, lamp: vec4f, cages: vec4f, lamps: array<vec4f, ${MOST_LAMPS}>, shades: array<HotelShade, ${MOST_SHADES}> }
@group(1) @binding(0) var<uniform> site: HotelSite;
@group(1) @binding(1) var<storage, read> lights: array<HotelLight>;

struct HotelOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec3f,
  @location(1) normal: vec3f,
  @location(2) painted: vec3f,
  @location(3) @interpolate(flat) made: vec2f,
  @location(4) @interpolate(flat) cell: u32,
  @location(5) world: vec3f,
  @location(6) onLeaf: vec2f,
  @location(7) within: vec2f,
}

@vertex
fn hotelVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) made: vec2f, @location(3) turned: vec4f, @location(4) sinks: vec4f, @location(5) rests: vec4f, @location(6) within: vec2f) -> HotelOut {
  let eye = frame.camera.xyz - site.foot.xyz;
  let corner = settledCorner(at, normal, sinks, rests.xyz, distance(at, vec3f(dot(eye, site.ahead.xyz), dot(eye, site.up.xyz), dot(eye, site.aside.xyz))));
  let turn = vec2f(cos(turned.z), sin(turned.z));
  let arm = corner.at.xz - turned.xy;
  let flat = turned.xy + vec2f(arm.x * turn.x - arm.y * turn.y, arm.x * turn.y + arm.y * turn.x);
  let spot = vec3f(flat.x, corner.at.y, flat.y);
  let facing = vec3f(corner.normal.x * turn.x - corner.normal.z * turn.y, corner.normal.y, corner.normal.x * turn.y + corner.normal.z * turn.x);
  let world = site.foot.xyz + site.ahead.xyz * spot.x + site.up.xyz * spot.y + site.aside.xyz * spot.z;
  let code = floor(max(made.y - 1.0, 0.0));
  let row = floor(code / ${f(LEAF_CODE.steps)});
  let onLeaf = vec2f(code - row * ${f(LEAF_CODE.steps)}, row) / ${f(LEAF_CODE.steps - 1)};
  return HotelOut(frame.viewProjection * vec4f(world, 1.0), spot, facing, at, made, u32(turned.w), world, vec2f(onLeaf.x * 2.0 - 1.0, onLeaf.y), within * ${f(WITHIN_SPAN)});
}

struct Paint {
  colour: vec3f,
  height: f32,
  gloss: f32,
}

fn hashOf(p: vec2f) -> f32 {
  let q = fract(p * vec2f(0.1031, 0.11369));
  let r = q + dot(q, q.yx + 33.33);
  return fract((r.x + r.y) * r.x);
}

fn fibres(p: vec2f, dice: f32, wide: f32) -> f32 {
  let bends = grainAt(vec3f(p.x * 0.35, p.y * 1.3, dice * 7.0)) - 0.5;
  let rings = 0.5 + 0.5 * sin((p.y + bends * 0.11) * 210.0 + dice * 40.0);
  let fine = grainAt(vec3f(p.x * 0.9, p.y * 22.0, dice * 3.0));
  return mix(0.5, rings, 0.55 * stillSeen(0.03, wide)) * 0.45 + mix(0.5, fine, stillSeen(0.012, wide)) * 0.55;
}

fn jointAt(apart: f32, joint: f32, wide: f32) -> f32 {
  return (1.0 - smoothstep(joint, joint + 0.004 + wide, apart)) * min(1.0, joint / max(wide, 1e-4));
}

fn woodAt(p: vec2f, dice: f32, colour: vec3f, wide: f32) -> Paint {
  let grained = fibres(p, dice, wide);
  return Paint(colour * (0.55 + 0.9 * grained) * (0.82 + 0.36 * dice), grained * 0.0004, 0.3);
}

fn boardsAt(p: vec2f, wide: f32) -> Paint {
  let row = floor(p.y / ${f(L.boards.wide)});
  let shifted = p.x / ${f(L.boards.long)} + hashOf(vec2f(row, 3.0));
  let own = hashOf(vec2f(floor(shifted) + 71.0, row + 13.0));
  let across = (fract(p.y / ${f(L.boards.wide)}) - 0.5) * ${f(L.boards.wide)};
  let along = (fract(shifted) - 0.5) * ${f(L.boards.long)};
  let edge = min(${f(L.boards.wide / 2)} - abs(across), ${f(L.boards.long / 2)} - abs(along));
  var board = woodAt(vec2f(p.x + own * 9.0, across), own, ${vec3(L.boards.colour)}, wide);
  let knotAt = vec2f((own - 0.5) * ${f(L.boards.long * 0.7)}, (fract(own * 17.0) - 0.5) * ${f(L.boards.wide * 0.45)});
  let knot = length((vec2f(along, across) - knotAt) * vec2f(0.7, 1.0));
  let hasKnot = step(0.45, fract(own * 5.0)) * stillSeen(${f(L.boards.knot)}, wide);
  board.colour *= 1.0 - 0.62 * hasKnot * smoothstep(${f(L.boards.knot * 0.55)}, 0.006, knot) - 0.2 * hasKnot * smoothstep(0.004, 0.0, abs(knot - ${f(L.boards.knot * 0.6)}));
  let nail = length(vec2f(${f(L.boards.long / 2)} - abs(along) - 0.03, abs(across) - 0.05));
  let nailed = smoothstep(${f(L.boards.nail)} + wide, ${f(L.boards.nail)}, nail) * stillSeen(${f(L.boards.nail * 3)}, wide);
  board.colour = mix(board.colour, vec3f(0.05, 0.045, 0.04), nailed * 0.85);
  let gap = jointAt(edge, ${f(L.boards.gap)}, wide);
  board.colour *= 1.0 - 0.85 * gap;
  board.height += 0.003 * smoothstep(0.0, 0.007, edge) + 0.0014 * own - 0.001 * nailed;
  board.gloss = 0.5 * (1.0 - gap) * (0.55 + 0.45 * grainAt(vec3f(p * 0.5, 0.3)));
  return board;
}

fn parquetAt(p: vec2f, wide: f32) -> Paint {
  let turned = vec2f(p.x + p.y, p.y - p.x) * 0.7071;
  let q = turned / ${f(L.parquet.wide)};
  let cell = floor(q);
  let long = ${f(Math.round(L.parquet.long / L.parquet.wide))};
  let phase = cell.x - cell.y - floor((cell.x - cell.y) / (2.0 * long)) * 2.0 * long;
  let isAlong = phase < long;
  let start = select(cell.y - (2.0 * long - 1.0 - phase), cell.x - phase, isAlong);
  let own = hashOf(select(vec2f(cell.x + 0.5, start + 200.0), vec2f(start, cell.y), isAlong) + 90.0);
  let spot = select(vec2f(q.y - start, fract(q.x)), vec2f(q.x - start, fract(q.y)), isAlong);
  let edge = min(min(spot.x, long - spot.x), min(spot.y, 1.0 - spot.y)) * ${f(L.parquet.wide)};
  var block = woodAt(vec2f(spot.x * ${f(L.parquet.wide)} + own * 5.0, (spot.y - 0.5) * ${f(L.parquet.wide)}), own, ${vec3(L.parquet.colour)}, wide);
  let gap = jointAt(edge, 0.0012, wide);
  block.colour *= 1.0 - 0.7 * gap;
  block.height += 0.0012 * smoothstep(0.0, 0.003, edge);
  block.gloss = 0.75;
  return block;
}

fn pavingAt(p: vec2f, wide: f32) -> Paint {
  let size = ${f(L.paving.wide)};
  let tile = p / size;
  let own = hashOf(floor(tile) + 40.0);
  let q = (fract(tile) - 0.5) * size;
  let corner = size * 0.5 - max(abs(q.x), abs(q.y));
  let cut = size * 0.66 - abs(q.x) - abs(q.y);
  let isInlay = cut < 0.0;
  let edge = min(select(corner, 1.0, isInlay), abs(cut) * 0.7071);
  let worn = grainAt(vec3f(p * 0.9, own * 3.0));
  let veins = pow(max(1.0 - abs(grainAt(vec3f(p * 0.55, 0.7)) * 2.0 - 1.0), 0.0), 9.0) * stillSeen(0.05, wide);
  let pits = smoothstep(0.62, 0.8, grainAt(vec3f(p * 7.0, 0.2))) * stillSeen(0.02, wide);
  let stone = select(${vec3(L.paving.colour)} * (0.75 + 0.5 * own), ${vec3(L.paving.inlay)}, isInlay);
  let joint = jointAt(edge, ${f(L.paving.joint)} * (0.6 + 0.8 * worn), wide);
  let colour = mix(stone * (0.6 + 0.8 * worn) * (1.0 + 0.45 * veins) * (1.0 - 0.45 * pits), vec3f(0.075, 0.068, 0.055), joint);
  return Paint(colour, 0.006 * smoothstep(0.0, 0.03, edge) + 0.0025 * worn - 0.0015 * pits, 0.55 * (1.0 - joint) * (0.4 + 0.6 * worn));
}

fn ashlarAt(p: vec2f, wide: f32) -> Paint {
  let row = floor(p.y / ${f(L.ashlar.tall)});
  let shifted = p.x / ${f(L.ashlar.wide)} + 0.5 * row + 0.3 * hashOf(vec2f(row, 9.0));
  let own = hashOf(vec2f(floor(shifted), row) + 60.0);
  let edge = min((0.5 - abs(fract(shifted) - 0.5)) * ${f(L.ashlar.wide)}, (0.5 - abs(fract(p.y / ${f(L.ashlar.tall)}) - 0.5)) * ${f(L.ashlar.tall)});
  let rough = grainAt(vec3f(p * 1.4, own * 5.0)) * 0.6 + mix(0.5, grainAt(vec3f(p * 6.0, 0.4)), stillSeen(0.05, wide)) * 0.4;
  let joint = jointAt(edge, ${f(L.ashlar.joint)}, wide);
  return Paint(${vec3(L.ashlar.colour)} * (0.45 + 1.1 * rough) * (0.75 + 0.5 * own) * (1.0 - 0.65 * joint), 0.012 * smoothstep(0.0, 0.03, edge) + 0.012 * rough, 0.08);
}

fn clothAt(p: vec2f, dice: f32, dye: vec3f, wide: f32) -> Paint {
  let weave = 0.5 + 0.25 * (sin(p.x * 1500.0) + sin(p.y * 1500.0)) * stillSeen(0.0042, wide);
  let other = mix(dye * 0.35, ${vec3(L.gilt)}, 0.35 + 0.35 * dice);
  let q = abs(fract(p / 0.34) - 0.5) * 2.0;
  let star = smoothstep(0.03, 0.0, abs(q.x + q.y - 0.75) - 0.09) + smoothstep(0.03, 0.0, max(q.x, q.y) - 0.18);
  return Paint(mix(dye, other, 0.75 * min(star, 1.0) * stillSeen(0.17, wide)) * (0.7 + 0.6 * weave), 0.0012 * weave, 0.02);
}

fn rugAt(p: vec2f, edges: vec2f, dice: f32, dye: vec3f, wide: f32) -> Paint {
  return Paint(carpetAt(p, edges, dice, dye, wide), 0.0, 0.02);
}

fn drawnOnSilk(p: vec2f, pattern: i32, wide: f32) -> f32 {
  let row = floor(p.y / 0.3);
  let q = vec2f(fract(p.x / 0.26 + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5, fract(p.y / 0.3) - 0.5) * vec2f(0.26, 0.3);
  switch (pattern) {
    case ${SILKS.indexOf('stripes')}: {
      let across = abs(fract(p.x / 0.17) - 0.5) * 0.17;
      return smoothstep(0.024 + wide, 0.022, across) * 0.55 + smoothstep(0.003 + wide, 0.0, abs(across - 0.04) - 0.002);
    }
    case ${SILKS.indexOf('lozenges')}: {
      let r = abs(q) / vec2f(0.13, 0.15);
      let edge = abs(r.x + r.y - 0.92) * 0.09;
      return smoothstep(0.003 + wide, 0.0, edge - 0.002) + smoothstep(0.004 + wide, 0.0, length(q) - 0.022) + smoothstep(0.004 + wide, 0.0, abs(length(q) - 0.045) - 0.003);
    }
    case ${SILKS.indexOf('moons')}: {
      let moon = max(length(q) - 0.045, 0.036 - length(q - vec2f(0.02, 0.012)));
      let star = length(abs(q - vec2f(0.0, 0.1)) + vec2f(0.004)) - 0.009;
      return smoothstep(0.003 + wide, 0.0, min(moon, star));
    }
    case ${SILKS.indexOf('waves')}: {
      let r = length(vec2f(q.x, q.y + 0.15)) / 0.055;
      return smoothstep(0.12 + wide * 20.0, 0.0, abs(fract(r) - 0.5) - 0.06) * step(r, 4.6);
    }
    default: {
      let stem = smoothstep(0.004 + wide, 0.0, abs(q.x - 0.012 * sin(q.y * 26.0)) - 0.0015);
      let petal = length(vec2f(abs(q.x) - 0.03, q.y - 0.045)) - 0.02 - 0.008 * sin(atan2(q.y - 0.045, abs(q.x) - 0.03) * 5.0);
      return max(stem, smoothstep(0.003 + wide, 0.0, petal));
    }
  }
}

fn silkAt(p: vec2f, silk: vec4f, wide: f32) -> Paint {
  let drawn = min(drawnOnSilk(p, i32(silk.w + 0.5), wide), 1.0) * stillSeen(0.05, wide);
  let threads = 0.5 + 0.5 * sin(p.y * 900.0) * stillSeen(0.007, wide);
  return Paint(mix(silk.rgb, ${vec3(L.gilt)} * 0.7, 0.62 * drawn) * (0.8 + 0.25 * grainAt(vec3f(p * 2.0, 0.6)) + 0.1 * threads), 0.0006 * drawn, 0.1 + 0.4 * drawn);
}

fn marbleAt(p: vec3f, q: vec2f, dye: vec3f, wide: f32) -> Paint {
  let slab = q / ${f(L.marble.slab)};
  let own = hashOf(floor(slab) + 12.0);
  let away = (0.5 - max(abs(fract(slab.x) - 0.5), abs(fract(slab.y) - 0.5))) * ${f(L.marble.slab)};
  let turn = own * 6.283;
  let along = dot(p, normalize(vec3f(cos(turn), 0.75, sin(turn))));
  let sway = (grainAt(p * 0.31 + own * 3.0) - 0.5) * 2.6 + (grainAt(p.zxy * 1.1 + own) - 0.5) * 0.7;
  let fine = (grainAt(p.yzx * 0.9 + own * 5.0) - 0.5) * 3.4 + (grainAt(p * 3.2) - 0.5) * 0.5;
  let fades = smoothstep(0.3, 0.62, grainAt(p * 0.55 + own * 7.0));
  let broad = pow(max(1.0 - abs(sin(along * 1.7 + sway * 2.2)), 0.0), 9.0) * fades;
  let thin = pow(max(1.0 - abs(sin(along * 4.3 + fine * 2.0)), 0.0), 16.0) * (1.0 - 0.6 * fades) * stillSeen(0.03, wide);
  let cloud = grainAt(p * 0.9 + own * 2.0);
  let stone = mix(dye * (0.76 + 0.4 * cloud), mix(dye * 0.25, ${vec3(L.gilt)} * 0.5, own * 0.6), clamp(broad * 0.7 + thin * 0.45, 0.0, 0.85));
  let joint = jointAt(away, ${f(L.marble.joint)}, wide);
  return Paint(stone * (1.0 - 0.6 * joint), 0.001 * smoothstep(0.0, 0.006, away), 0.95 * (1.0 - joint));
}

fn mosaicAt(q: vec2f, dye: vec3f, silk: vec3f, wide: f32) -> Paint {
  let tile = q / ${f(L.mosaic.wide)};
  let own = hashOf(floor(tile) + 33.0);
  let edge = (0.5 - max(abs(fract(tile.x) - 0.5), abs(fract(tile.y) - 0.5))) * ${f(L.mosaic.wide)};
  let r = floor(tile) * ${f(L.mosaic.wide)};
  let ring = abs(fract(length(fract(r / 1.3) - 0.5) * 4.2) - 0.5);
  let band = step(0.32, ring);
  let gold = step(0.955, own);
  let shade = mix(0.85, 0.5 + 0.7 * own, stillSeen(${f(L.mosaic.wide)}, wide));
  let colour = mix(mix(dye, silk * 1.8, band) * shade, ${vec3(L.gilt)}, gold * stillSeen(${f(L.mosaic.wide)}, wide));
  let joint = jointAt(edge, ${f(L.mosaic.joint)}, wide);
  return Paint(mix(colour, vec3f(0.3, 0.28, 0.24), 0.8 * joint), 0.0016 * smoothstep(0.0, 0.006, edge) + 0.001 * own, 0.85 * (1.0 - joint));
}

fn velvetAt(q: vec2f, dye: vec3f, wide: f32) -> Paint {
  let turned = vec2f(q.x + q.y, q.y - q.x) / ${f(L.tuft)};
  let r = abs(fract(turned) - 0.5);
  let edge = 0.5 - max(r.x, r.y);
  let button = smoothstep(0.075, 0.05, length(0.5 - r)) * stillSeen(0.03, wide);
  let round = sqrt(clamp(edge * 2.4, 0.0, 1.0));
  let pile = grainAt(vec3f(q * 3.5, 0.4));
  let velvet = dye * (0.32 + 0.75 * round) * (0.75 + 0.5 * pile);
  return Paint(mix(velvet, ${vec3(L.gilt)}, button), 0.035 * round * stillSeen(0.15, wide), 0.12 + 0.7 * button);
}

fn tatamiAt(q: vec2f, wide: f32) -> Paint {
  let mat = q / vec2f(${f(L.tatami.long)}, ${f(L.tatami.wide)});
  let row = floor(mat.y);
  let along = fract(mat.x + 0.5 * row);
  let hem = (0.5 - abs(fract(mat.y) - 0.5)) * ${f(L.tatami.wide)};
  let straw = 0.5 + 0.5 * sin(q.y * 1100.0) * stillSeen(0.006, wide);
  let cross = 0.5 + 0.5 * sin(q.x * 190.0) * stillSeen(0.03, wide);
  let own = hashOf(vec2f(floor(mat.x + 0.5 * row), row));
  let cloth = smoothstep(0.032 + wide, 0.03, hem);
  let seam = jointAt((0.5 - abs(along - 0.5)) * ${f(L.tatami.long)}, 0.003, wide);
  let mats = ${vec3(L.tatami.straw)} * (0.7 + 0.35 * straw + 0.12 * cross) * (0.85 + 0.3 * own) * (1.0 - 0.6 * seam);
  return Paint(mix(mats, vec3f(0.025, 0.05, 0.035), cloth), 0.0006 * straw, 0.12);
}

fn shojiAt(q: vec2f, high: f32, wide: f32) -> Paint {
  let r = abs(fract(vec2f(q.x / ${f(L.shoji.across)}, high / ${f(L.shoji.tall)})) - 0.5) * vec2f(${f(L.shoji.across)}, ${f(L.shoji.tall)});
  let post = abs(fract(q.x / 1.36) - 0.5) * 1.36;
  let bar = min(min(${f(L.shoji.across / 2)} - r.x, ${f(L.shoji.tall / 2)} - r.y) - ${f(L.shoji.bar)}, 0.64 - post);
  let isWood = max(smoothstep(wide, -wide, bar), step(high, 0.42));
  let fibre = grainAt(vec3f(q * vec2f(5.0, 1.4), 0.2));
  let wood = ${vec3(L.darkwood)} * (0.7 + 0.6 * grainAt(vec3f(q * vec2f(7.0, 0.7), 0.8)));
  return Paint(mix(${vec3(L.shoji.paper)} * (0.85 + 0.25 * fibre), wood, isWood), 0.012 * isWood, 0.1);
}

fn chequerAt(p: vec3f, q: vec2f, dye: vec3f, wide: f32) -> Paint {
  let square = floor(q / ${f(L.chequer)});
  let isDark = fract((square.x + square.y) * 0.5) > 0.25;
  var laid = marbleAt(p + vec3f(hashOf(square) * 9.0), q / ${f(L.chequer)} * ${f(L.marble.slab)}, select(dye, vec3f(0.035, 0.034, 0.038), isDark), wide);
  return laid;
}

fn rawRockAt(p: vec3f, dye: vec3f, wide: f32) -> Paint {
  let bulk = grainAt(p * 0.55);
  let ridged = 1.0 - abs(grainAt(p * 1.35 + bulk) * 2.0 - 1.0);
  let fine = mix(0.5, grainAt(p * 5.5), stillSeen(0.05, wide));
  let glints = step(0.8, grainAt(p * 21.0)) * stillSeen(0.012, wide);
  return Paint(dye * (0.35 + 0.65 * bulk + 0.35 * ridged) * (0.7 + 0.6 * fine), 0.1 * ridged + 0.06 * bulk + 0.014 * fine, 0.12 + 0.7 * glints);
}

fn coffersAt(p: vec3f, dye: vec3f, wide: f32) -> Paint {
  let r = abs(fract(p.xz / ${f(L.coffers.every)}) - 0.5) * ${f(L.coffers.every)};
  let away = ${f(L.coffers.every / 2)} - max(r.x, r.y);
  let isBeam = smoothstep(wide, -wide, away - ${f(L.coffers.beam)});
  let line = smoothstep(0.008 + wide, 0.004, abs(away - ${f(L.coffers.beam + 0.035)}));
  let rose = smoothstep(0.004 + wide, 0.0, abs(length(r) - 0.13 - 0.03 * sin(atan2(r.y, r.x) * 8.0)) - 0.008);
  let wood = woodAt(select(p.zx, p.xz, r.x > r.y), 0.4, ${vec3(L.beams.colour)} * 1.5, wide);
  let ground = mix(dye * 1.3, ${vec3(L.gilt)}, clamp(line + rose * stillSeen(0.04, wide), 0.0, 1.0));
  let shade = 0.45 + 0.55 * smoothstep(${f(L.coffers.beam)}, ${f(L.coffers.beam + 0.16)}, away);
  return Paint(mix(ground * shade, wood.colour, isBeam), 0.03 * isBeam + 0.008 * line, 0.2 + 0.6 * max(line, rose) * (1.0 - isBeam));
}

fn starAt(p: vec2f, wide: f32) -> f32 {
  let cell = floor(p / ${f(L.stars.every)});
  let own = hashOf(cell + 7.0);
  let at = (cell + 0.2 + 0.6 * vec2f(own, hashOf(cell + 19.0))) * ${f(L.stars.every)};
  let r = abs(p - at);
  let size = 0.012 + 0.03 * fract(own * 13.0);
  let twinkle = 0.75 + 0.25 * sin(frame.camera.w * (0.8 + own) + own * 60.0);
  return smoothstep(size + wide, 0.0, r.x + r.y + 3.0 * min(r.x, r.y)) * min(1.0, size / wide) * twinkle;
}

fn waterAt(q: vec2f) -> Paint {
  let r = q * ${f(L.water.waves)};
  let t = frame.camera.w;
  let waves = grainAt(vec3f(r * 0.32, t * 0.11)) + 0.5 * grainAt(vec3f(r.yx * 0.7, t * 0.17 + 3.0));
  let caustic = pow(max(1.0 - abs(grainAt(vec3f(q * 1.4, t * 0.09)) * 2.0 - 1.0), 0.0), 6.0);
  return Paint(${vec3(L.water.colour)} * (1.0 + 2.5 * caustic), 0.02 * waves, 1.0);
}

fn bottleAt(p: vec2f, high: f32) -> vec4f {
  let shelf = floor(high / ${f(L.bottles.shelf)});
  let up = high - shelf * ${f(L.bottles.shelf)} - 0.025;
  let nth = floor(p.x / ${f(L.bottles.wide)});
  let own = hashOf(vec2f(nth, shelf) + 51.0);
  let across = abs(fract(p.x / ${f(L.bottles.wide)}) - 0.5) * ${f(L.bottles.wide)};
  let tall = 0.13 + 0.09 * own;
  let belly = 0.024 + 0.02 * fract(own * 9.0);
  let half = select(select(0.014, belly * sqrt(max(1.0 - pow(max((up / tall - 0.35) / 0.5, 0.0), 4.0), 0.0)), up < tall * 0.8), 0.018, up > tall * 0.93);
  let isBottle = step(across, half) * step(0.0, up) * step(up, tall) * step(0.14, own);
  let colour = 0.5 + 0.5 * cos(6.283 * (vec3f(fract(own * 5.0)) + vec3f(0.0, 0.33, 0.67)));
  return vec4f(colour * colour * (1.0 - 0.7 * across / max(half, 0.001)) * step(up, tall * 0.7 * (0.4 + 0.6 * fract(own * 31.0))) + 0.05, isBottle);
}

fn bottlesAt(p: vec2f, high: f32, wide: f32) -> Paint {
  let up = high - floor(high / ${f(L.bottles.shelf)}) * ${f(L.bottles.shelf)};
  let bottle = bottleAt(p, high);
  let behind = select(vec3f(0.02, 0.014, 0.01), ${vec3(L.darkwood)} * 1.4, up < 0.025);
  return Paint(mix(behind, bottle.rgb * 0.5, bottle.a * stillSeen(0.05, wide)), 0.01 * bottle.a, 0.2 + 0.7 * bottle.a);
}

fn chartAt(q: vec2f, dice: f32, wide: f32) -> Paint {
  let land = grainAt(vec3f(q * 0.62, dice * 9.0)) + 0.35 * grainAt(vec3f(q * 2.1, dice * 4.0)) - 0.68;
  let coast = smoothstep(0.02 + wide * 2.0, 0.0, abs(land));
  let grid = abs(fract(q / 0.16) - 0.5) * 0.16;
  let lines = smoothstep(0.0025 + wide, 0.0, 0.08 - max(grid.x, grid.y)) * 0.35 * stillSeen(0.02, wide);
  let paper = mix(vec3f(0.55, 0.44, 0.27), vec3f(0.42, 0.36, 0.2), smoothstep(0.0, 0.05, land)) * (0.75 + 0.4 * grainAt(vec3f(q * 2.6, 0.1)));
  return Paint(mix(paper, vec3f(0.09, 0.05, 0.03), clamp(coast + lines, 0.0, 0.85)), 0.0, 0.04);
}

fn panelsAt(p: vec2f, high: f32, silk: vec4f, dye: vec3f, wide: f32) -> Paint {
  let upTo = ${f(L.panels.upTo)};
  if (high > upTo) {
    return silkAt(p, silk, wide);
  }
  let every = ${f(L.panels.every)};
  let q = vec2f(abs(fract(p.x / every) - 0.5) * every, high);
  let inset = min(every * 0.5 - 0.055 - q.x, min(high - 0.2, upTo - 0.13 - high));
  let own = hashOf(vec2f(floor(p.x / every), 5.0));
  var wood = woodAt(vec2f(high, p.x), own, ${vec3(L.panels.colour)} * dye, wide);
  wood.height += 0.016 * smoothstep(0.012, -0.012, inset) + 0.008 * smoothstep(0.03, 0.06, inset) + 0.012 * smoothstep(0.035, 0.03, abs(high - upTo + 0.035));
  wood.gloss = 0.35;
  return wood;
}

fn booksAt(p: vec2f, high: f32, dice: f32, wide: f32) -> Paint {
  let shelf = floor(high / 0.36);
  let up = high - shelf * 0.36;
  let nth = floor(p.x / 0.04);
  let own = hashOf(vec2f(nth, shelf + dice * 91.0) + 20.0);
  let across = fract(p.x / 0.04) - 0.5;
  let isBook = up > 0.025 && up < 0.2 + 0.11 * own && own > 0.12;
  let cloth = ${chosen(L.cloths)}[i32(fract(own * 7.0) * 3.99)] * (0.5 + 0.7 * fract(own * 23.0));
  let gilt = step(abs(up - 0.07), 0.004) + step(abs(up - 0.15), 0.003);
  let spine = mix(cloth * (1.0 - 1.6 * across * across), ${vec3(L.brass)}, min(gilt, 1.0) * stillSeen(0.02, wide));
  let row = select(select(vec3f(0.02, 0.012, 0.008), spine, isBook), ${vec3(L.darkwood)} * 1.4, up < 0.025);
  return Paint(mix(row, vec3f(0.12, 0.07, 0.045), 1.0 - stillSeen(0.05, wide)), select(0.0, 0.012 * (1.0 - 4.0 * across * across), isBook), 0.2);
}

fn keysAt(p: vec2f, high: f32, wide: f32) -> Paint {
  let q = vec2f(fract(p.x / 0.17) - 0.5, fract((high - 1.35) / 0.2) - 0.5) * vec2f(0.17, 0.2);
  let edge = min(0.085 - abs(q.x), 0.1 - abs(q.y));
  let ring = abs(length(q - vec2f(0.0, 0.035)) - 0.014) - 0.004;
  let shaft = max(abs(q.x) - 0.003, abs(q.y + 0.01) - 0.034);
  let bit = max(abs(q.x - 0.009) - 0.008, abs(q.y + 0.035) - 0.007);
  let key = smoothstep(wide + 0.001, 0.0, min(ring, min(shaft, bit))) * stillSeen(0.02, wide);
  let niche = ${vec3(L.darkwood)} * mix(1.8, 0.5, smoothstep(0.006, 0.014, edge));
  return Paint(mix(niche, ${vec3(L.brass)} * 1.3, key), 0.01 * smoothstep(0.012, 0.004, edge) + 0.003 * key, 0.4 * key + 0.1);
}

fn pictureAt(p: vec2f, high: f32, dice: f32) -> Paint {
  let hills = high - 1.55 - 0.09 * sin(p.x * 7.0 + dice * 30.0) - 0.05 * grainAt(vec3f(p.x, dice, 0.2));
  let sky = mix(vec3f(0.62, 0.36, 0.16), vec3f(0.12, 0.2, 0.3), smoothstep(0.0, 0.35, hills));
  let land = mix(vec3f(0.05, 0.1, 0.07), vec3f(0.17, 0.2, 0.08), smoothstep(-0.25, 0.0, hills));
  return Paint(select(land, sky, hills > 0.0) * (0.75 + 0.5 * grainAt(vec3f(p * 3.0, dice))), 0.0006 * grainAt(vec3f(p * 9.0, dice)), 0.25);
}

fn planeOf(p: vec3f, n: vec3f) -> vec2f {
  let size = abs(n);
  if (size.y > size.x && size.y > size.z) {
    return p.xz;
  }
  return select(p.xy, p.zy, size.x > size.z);
}

fn alongHallway(cell: u32, p: vec3f) -> vec2f {
  let off = p - 0.5 * (lights[cell].low.xyz + lights[cell].high.xyz);
  let size = lights[cell].high.xyz - lights[cell].low.xyz;
  return select(off.xz, off.zx, size.z > size.x);
}

fn paintAt(paint: i32, cell: u32, p: vec3f, n: vec3f, dice: f32, grain: i32, within: vec2f, wide: f32) -> Paint {
  let q = planeOf(p, n);
  let high = p.y - lights[cell].low.y;
  let own = fract(dice + lights[cell].low.w);
  let wood = lights[cell].wood.rgb;
  let stone = lights[cell].stone.rgb;
  let cloth = lights[cell].cloth.rgb;
  switch (paint) {
    ${caseOf('boards')} { var laid = boardsAt(q, wide); laid.colour *= wood; return laid; }
    ${caseOf('parquet')} { var laid = parquetAt(q, wide); laid.colour *= wood; return laid; }
    ${caseOf('paving')} { if (n.y > 0.5) { return pavingAt(q, wide); } return ashlarAt(q, wide); }
    ${caseOf('runner')} {
      let r = alongHallway(cell, p);
      let away = abs(r.y);
      if (away > ${f(L.runner.half)}) { return marbleAt(p, q, stone, wide); }
      return rugAt(r, vec2f(${f(WITHIN_SPAN)}, ${f(L.runner.half)} - away), 0.4, cloth, wide);
    }
    ${caseOf('treads')} {
      let beside = p.z - 0.5 * (lights[cell].low.z + lights[cell].high.z);
      let isRunner = abs(abs(beside) - 0.8) < 0.45 && (n.y > 0.5 || n.x * beside < 0.0) && n.y > -0.5;
      if (isRunner) { return rugAt(q.yx, vec2f(${f(WITHIN_SPAN)}, 0.45 - abs(abs(beside) - 0.8)), 0.4, cloth, wide); }
      return marbleAt(p, q, stone, wide);
    }
    ${caseOf('plaster')} { return Paint(${vec3(L.plaster)} * (0.72 + 0.4 * grainAt(p * 1.1) + 0.16 * mix(0.5, grainAt(p * 9.0), stillSeen(0.05, wide))), 0.004 * grainAt(p * 2.3), 0.03); }
    ${caseOf('panels')} { return panelsAt(q, high, lights[cell].silk, wood, wide); }
    ${caseOf('beams')} {
      let every = ${f(L.beams.every)};
      let away = (abs(fract(p.x / every) - 0.5)) * every - ${f(L.beams.wide / 2)};
      if (away < 0.0) { return woodAt(vec2f(p.z, p.x), hashOf(vec2f(floor(p.x / every), 2.0)), ${vec3(L.beams.colour)} * wood, wide); }
      return Paint(${vec3(L.plaster)} * (0.5 + 0.35 * smoothstep(0.0, 0.16, away)) * (0.8 + 0.4 * grainAt(p * 1.3)), 0.0, 0.03);
    }
    ${caseOf('wood')} { return woodAt(select(q.yx, q, abs(n.y) > 0.5), dice, ${vec3(L.wood)} * wood, wide); }
    ${caseOf('darkwood')} { return woodAt(q.yx, dice, ${vec3(L.darkwood)} * wood, wide); }
    ${caseOf('linen')} { return Paint(${vec3(L.linen)} * (0.8 + 0.3 * grainAt(p * 2.0)), 0.01 * grainAt(p * vec3f(1.2, 1.2, 2.2)), 0.03); }
    ${caseOf('quilt')} { return clothAt(q, own, cloth, wide); }
    ${caseOf('rug')} {
      let edges = select(within, vec2f(${f(WITHIN_SPAN)}), within.x == 0.0 && within.y == 0.0);
      return rugAt(select(q.yx, q, grain == 0), edges, own, cloth, wide);
    }
    ${caseOf('books')} { return booksAt(q, high, dice, wide); }
    ${caseOf('keys')} { return keysAt(q, high, wide); }
    ${caseOf('picture')} { return pictureAt(q, high, dice); }
    ${caseOf('brass')} { return Paint(${vec3(L.brass)}, 0.0, 0.9); }
    ${caseOf('iron')} { return Paint(mix(${vec3(L.iron.colour)}, ${vec3(L.iron.rust)}, 0.45 * clamp(site.foot.w + 0.3, 0.0, 1.0) * smoothstep(0.45, 0.7, grainAt(p * 2.7))), 0.0, 0.55); }
    ${caseOf('stone')} { return Paint(stoneInPlace(${vec3(L.stone)}, site.foot.w, site.ahead.w) * (0.72 + 0.56 * dice) * mix(vec3f(1.03, 1.0, 0.94), vec3f(0.96, 1.0, 1.07), fract(dice * 7.7)), 0.0, 0.05 + 0.25 * max(site.foot.w, 0.0)); }
    ${caseOf('flag')} { return Paint(stoneInPlace(${vec3(L.flag)}, site.foot.w, site.ahead.w) * (0.78 + 0.44 * dice), 0.0, 0.14 + 0.35 * max(site.foot.w, 0.0)); }
    ${caseOf('mortar')} { return Paint(stoneInPlace(${vec3(L.mortar)}, site.foot.w, site.ahead.w), 0.0, 0.0); }
    ${caseOf('rubble')} { return Paint(stoneInPlace(${vec3(L.rubble)}, site.foot.w, site.ahead.w) * (0.7 + 0.6 * dice), 0.0, 0.06 + 0.3 * max(site.foot.w, 0.0)); }
    ${caseOf('plank')} { return Paint(${vec3(L.plank)} * select(wood, vec3f(1.0), cell == 0u) * (0.78 + 0.44 * dice), 0.0, 0.22); }
    ${caseOf('ashlar')} { return ashlarAt(q, wide); }
    ${caseOf('carved')} { return Paint(${vec3(L.carved)} * (0.6 + 0.8 * grainAt(p * 1.7)) * (0.8 + 0.4 * dice), 0.006 * grainAt(p * 4.0), 0.1); }
    ${caseOf('slate')} { return Paint(${vec3(L.slate)} * (0.6 + 0.9 * grainAt(p * 2.1)), 0.004 * grainAt(p * 3.0), 0.3); }
    ${caseOf('pottery')} { return Paint(${vec3(L.pottery)} * (0.7 + 0.6 * grainAt(p * 1.6)), 0.0, 0.45); }
    ${caseOf('marble')} { return marbleAt(p, q, stone, wide); }
    ${caseOf('mosaic')} { return mosaicAt(q, stone, lights[cell].silk.rgb, wide); }
    ${caseOf('velvet')} { return velvetAt(q, cloth, wide); }
    ${caseOf('gilt')} { return Paint(${vec3(L.gilt)} * (0.75 + 0.5 * grainAt(p * 4.0)), 0.0012 * grainAt(p * 7.0), 1.0); }
    ${caseOf('stars')} { return Paint(${vec3(L.stars.night)} * (0.6 + 0.8 * grainAt(p * 0.6)), 0.0, 0.1); }
    ${caseOf('water')} { return waterAt(q); }
    ${caseOf('tatami')} { return tatamiAt(q, wide); }
    ${caseOf('shoji')} { return shojiAt(q, high, wide); }
    ${caseOf('chequer')} { return chequerAt(p, q, stone, wide); }
    ${caseOf('rock')} { return rawRockAt(p, stone, wide); }
    ${caseOf('coffers')} { return coffersAt(p, lights[cell].silk.rgb, wide); }
    ${caseOf('lacquer')} { return Paint(${vec3(L.lacquer)} * (0.8 + 0.4 * grainAt(p * 2.0)), 0.0, 1.0); }
    ${caseOf('gem')} { return Paint(lights[cell].lamp.rgb * (0.2 + 0.3 * grainAt(p * 3.0)), 0.004 * grainAt(p * 5.0), 1.0); }
    ${caseOf('bottles')} { return bottlesAt(q, high, wide); }
    ${caseOf('chart')} { return chartAt(q, dice, wide); }
    ${caseOf('silk')} { return silkAt(q, lights[cell].silk, wide); }
    default: { return Paint(${vec3(L.leaf.paint)} * (1.0 + ${f(L.leaf.differs)} * (dice - 0.5)), 0.0, ${f(L.leaf.shines)}); }
  }
}

fn glowsAt(paint: i32, cell: u32, p: vec3f, n: vec3f, wide: f32) -> vec3f {
  switch (paint) {
    ${caseOf('stars')} { return vec3f(1.0, 0.82, 0.5) * starAt(p.xz, wide) * ${f(L.stars.glows)}; }
    ${caseOf('shoji')} { return lights[cell].lamp.rgb * shojiAt(planeOf(p, n), p.y - lights[cell].low.y, wide).colour * ${f(L.shoji.glows)}; }
    ${caseOf('gem')} { return lights[cell].lamp.rgb * (0.25 + pow(max(grainAt(p * 2.2), 0.0), 2.0) * 1.6) * ${f(L.gem.glows)} * flickers(p); }
    ${caseOf('bottles')} { let bottle = bottleAt(planeOf(p, n), p.y - lights[cell].low.y); return bottle.rgb * bottle.a * ${f(L.bottles.glows)}; }
    default: { return vec3f(0.0); }
  }
}

fn apartFrom(p: vec3f, low: vec3f, high: vec3f) -> f32 {
  let q = max(low - p, p - high);
  return length(max(q, vec3f(0.0))) + min(max(q.x, max(q.y, q.z)), 0.0);
}

fn openFrom(cell: u32, p: vec3f) -> f32 {
  var apart = -apartFrom(p, lights[cell].low.xyz, lights[cell].high.xyz);
  let count = i32(lights[cell].high.w);
  for (var nth = 0; nth < min(count, ${MOST_SHADES}); nth++) {
    apart = min(apart, apartFrom(p, lights[cell].shades[nth].low.xyz, lights[cell].shades[nth].high.xyz));
  }
  return max(apart, 0.0);
}

fn cornersDim(cell: u32, p: vec3f, n: vec3f) -> f32 {
  let near = openFrom(cell, p + n * ${f(L.corners.reach[0])}) / ${f(L.corners.reach[0])};
  let far = openFrom(cell, p + n * ${f(L.corners.reach[1])}) / ${f(L.corners.reach[1])};
  return (1.0 - ${f(L.corners.dark[0])} * (1.0 - clamp(near, 0.0, 1.0))) * (1.0 - ${f(L.corners.dark[1])} * (1.0 - clamp(far, 0.0, 1.0)));
}

fn passesTo(cell: u32, p: vec3f, toLamp: vec3f) -> f32 {
  let over = 1.0 / select(toLamp, vec3f(1e-5), abs(toLamp) < vec3f(1e-5));
  let far = length(toLamp);
  let count = i32(lights[cell].high.w);
  var passes = 1.0;
  for (var nth = 0; nth < min(count, ${MOST_SHADES}); nth++) {
    let one = (lights[cell].shades[nth].low.xyz - p) * over;
    let other = (lights[cell].shades[nth].high.xyz - p) * over;
    let enters = min(one, other);
    let leaves = max(one, other);
    let begins = max(max(max(enters.x, enters.y), enters.z), 0.0);
    let until = min(min(min(leaves.x, leaves.y), leaves.z), 1.0);
    passes *= 1.0 - smoothstep(0.004, 0.02 + 0.09 * clamp(begins * 3.0, 0.0, 1.0), (until - begins) * far);
  }
  return passes;
}

fn flickers(at: vec3f) -> f32 {
  let phase = dot(at, vec3f(3.1, 1.7, 2.3));
  return 0.94 + 0.04 * sin(frame.camera.w * 7.3 + phase * 5.0) + 0.03 * sin(frame.camera.w * 12.7 + phase * 9.0);
}

fn litInHotel(cell: u32, p: vec3f, n: vec3f, toEye: vec3f, paint: Paint) -> vec3f {
  var light = 0.0;
  var shines = 0.0;
  var round = 0.0;
  for (var nth = 0; nth < ${MOST_LAMPS}; nth++) {
    let lamp = lights[cell].lamps[nth];
    if (lamp.w <= 0.0) { break; }
    let toLamp = lamp.xyz - p;
    let square = dot(toLamp, toLamp);
    let way = toLamp / sqrt(max(square, 1e-6));
    let power = lamp.w * flickers(lamp.xyz) / (square + ${f(L.lamp.near)});
    round += lamp.w / (square + ${f(L.lamp.falls)});
    let faces = max(dot(n, way), 0.0);
    if (faces <= 0.0) { continue; }
    let passes = passesTo(cell, p + n * 0.006, toLamp) * select(1.0, pastCage(-toLamp), lights[cell].cages[nth] > 0.5);
    light += power * faces * passes;
    let halfway = normalize(way + toEye);
    let tight = mix(12.0, 180.0, paint.gloss);
    shines += power * passes * faces * pow(max(dot(n, halfway), 0.0), tight) * paint.gloss * (tight + 8.0) * 0.012;
  }
  let even = round * ${f(L.lamp.bounce * L.lamp.falls)} * (1.0 + 0.25 * n.y);
  return lights[cell].lamp.rgb * ${f(L.lamp.gain)} * (paint.colour * (light + even) + mix(vec3f(1.0), paint.colour * 2.0, 0.6) * shines);
}

@diagnostic(off, derivative_uniformity)
fn pottedLeaf(in: HotelOut, n: vec3f, chance: f32) -> LivingLeaf {
  return livingLeaf(leafPlaceOf(in.onLeaf, in.spot, n, chance), leafAge(chance, ${f(L.leaf.worn)}));
}

@fragment
fn hotelFragment(in: HotelOut) -> @location(0) vec4f {
  let wide = max(length(fwidth(in.painted)) * 0.6, 1e-5);
  let across = dpdx(in.painted);
  let down = dpdy(in.painted);
  let paint = i32(in.made.x + 0.5);
  let cell = in.cell;
  let isLeaf = ${isPaint('leaf')};
  let chance = select(fract(in.made.y), fract(in.made.y) / ${f(LEAF_CODE.chance)}, isLeaf);
  let grain = select(i32(in.made.y), 0, isLeaf);
  let eye = vec3f(dot(frame.camera.xyz - site.foot.xyz, site.ahead.xyz), dot(frame.camera.xyz - site.foot.xyz, site.up.xyz), dot(frame.camera.xyz - site.foot.xyz, site.aside.xyz));
  let toEye = normalize(eye - in.spot);
  let outward = normalize(in.normal);
  let flat = select(outward, outward * sign(dot(outward, toEye) + 1e-5), isLeaf);
  var laid = paintAt(paint, cell, in.painted, flat, chance, grain, in.within, wide);
  let movesAcross = dpdx(in.spot);
  let movesDown = dpdy(in.spot);
  let slopeAcross = clamp(dpdx(laid.height), -0.01, 0.01);
  let slopeDown = clamp(dpdy(laid.height), -0.01, 0.01);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  if ${isPaint('glow')} {
    return vec4f(lights[cell].lamp.rgb * ${f(L.lamp.shines)} * flickers(in.spot), 1.0);
  }
  if ${isPaint('glass')} {
    let middle = vec3f(in.spot.x - in.normal.x * ${f(GLASS_WIDE)}, in.spot.y - in.within.x, in.spot.z - in.normal.z * ${f(GLASS_WIDE)});
    return vec4f(lights[cell].lamp.rgb * behindGlass(in.spot - middle, toEye, outward, wide) * flickers(middle), 1.0);
  }
  if ${isPaint('fire')} {
    let off = in.spot - lights[cell].lamps[0].xyz;
    let beside = select(off.x, off.z, abs(flat.x) > 0.5);
    let high = in.spot.y - lights[cell].low.y;
    let q = vec2f(beside * 2.6, high * 1.1 - frame.camera.w * 0.75);
    let tongues = grainAt(vec3f(q, frame.camera.w * 0.12)) * 0.65 + grainAt(vec3f(q * 2.3, frame.camera.w * 0.2)) * 0.35;
    let hot = tongues - 1.5 * max(high - ${f(HOTEL_PIECES.hearth.embers)}, 0.0) - 1.1 * abs(beside);
    if (hot < 0.16) {
      discard;
      return vec4f(0.0);
    }
    return vec4f(mix(vec3f(5.0, 0.9, 0.1), vec3f(24.0, 11.0, 3.0), smoothstep(0.16, 0.5, hot)), 1.0);
  }
  let isOutside = cell == 0u;
  let one = cross(down, flat);
  let other = cross(flat, across);
  let whole = dot(across, one);
  let rises = sign(whole) * (one * slopeAcross + other * slopeDown);
  let bent = normalize(max(abs(whole), 1e-9) * flat - rises * stillSeen(0.02, wide));
  var n = select(flat, bent, abs(whole) > 1e-9);
  if (!isLeaf) {
    let damp = select(0.0, site.foot.w, isOutside);
    let thrift = thriftOf(wide);
    let spot = thriftily(pieceSpot(in.painted, across, down, turningsOf(flat, grain), chance), thrift);
    let mossy = select(0.0, mossOnStones(takesMoss(paint), site.up.w, in.painted, flat, wide), isOutside);
    if (mossy < 1.0) {
      let grown = skinnedAs(paint, spot, chance, damp, 0.0, max(site.ahead.w, 0.0));
      laid.colour *= grown.tone;
      n = tippedBy(grown.climbs * (1.0 - mossy) / thrift, n, movesAcross, movesDown);
    }
    if (mossy > 0.0) {
      let green = mossSkin(spot, threadsAlong(spot));
      laid.colour = mix(laid.colour, ${MOSS_PAINT} * green.tone, mossy);
      laid.gloss *= 1.0 - mossy;
      n = tippedBy(green.climbs * mossy / thrift, n, movesAcross, movesDown);
    }
  }
  if (isLeaf) {
    let skin = pottedLeaf(in, flat, chance);
    if (skin.aged.isEaten) {
      discard;
      return vec4f(0.0);
    }
    laid.colour = wornPaint(skin, laid.colour);
    laid.gloss *= 1.0 - skin.aged.dry;
    n = skin.normal;
  }
  let dim = select(cornersDim(cell, in.spot, flat), 1.0, isOutside);
  var seen = litInHotel(cell, in.spot, n, toEye, laid) * dim;
  let local = rootsWay(site.ahead.xyz * n.x + site.up.xyz * n.y + site.aside.xyz * n.z);
  if (isOutside) {
    let place = rootsLocal(in.world);
    seen += laid.colour * (litByMist(local, ${f(L.outside)}) + litFromAbove(local, place, ${f(L.outside)}, 0.0));
  } else {
    seen += laid.colour * litByMist(local, 0.4) * ${f(L.dusk.share)} * exp(-max(in.spot.x - lights[cell].low.x, 0.0) / ${f(L.dusk.metres)}) * max(0.25 - flat.x, 0.0) * dim * lights[cell].lamp.w;
  }
  seen += glowsAt(paint, cell, in.painted, flat, wide);
  let outBefore = (lights[cell].low.x - eye.x) * lights[cell].lamp.w;
  return vec4f(seen * mix(1.0, ${f(L.throughWindows.gain)}, smoothstep(${L.throughWindows.from.map(f).join(', ')}, outBefore)), 1.0);
}
`;
