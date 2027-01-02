/** @central How the temple is painted, outside and in. The place of a point decides which light it gets: beyond the glass it stands under the open sky, within it only what comes through the windows, the door, the lanterns and the candles reaches it. The floors are the ground of a prairie: dark between the near blades, and dotted with the colours of the flowers where these are too far off to be drawn. Beams carry the old blue and green patterns, and the walls hold a mountain landscape in ink. A point that is left out, such as the opening of a door or a window, returns at once: some browsers otherwise keep its depth without its colour, and the opening turns black. TEMPLE_LOOK holds the strengths. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { BOND_TILE, bondedPieceWgsl, CARVED_CODE, CODE_BITS, STONE_BONDS } from '../../mappings/geometry/index.ts';
import { laidStoneWgsl } from '../../mappings/textures/index.ts';
import { STONE_ORDER } from '../../mesh/bridges/index.ts';
import { UNFOLDED_NORMAL_WGSL } from '../../mesh/packed-work.ts';
import { SOILED_FOLDS } from '../../mesh/carvings.ts';
import { UNPACKED_PAINT_WGSL } from '../../mesh/packed-paint.ts';
import { BED_SPOT_WGSL } from '../../mesh/temple-stones.ts';
import { WORK_MATTERS, WORK_PIECE_WGSL, type WorkMatter } from '../../mesh/work-shapes.ts';
import { lampFlames } from '../../mesh/temple-courts.ts';
import { longestCloth } from '../../mesh/temple-hangings.ts';
import { HANGINGS } from '../../world/hangings.ts';
import { SHRINE } from '../../world/shrine.ts';
import { TEMPLE } from '../../world/temple.ts';
import { SOLIDS } from '../../world/solid-set.ts';
import { linearOf } from '../../world/colour.ts';
import { TEMPLE_FIELD, TEMPLE_FLOWERS, TEMPLE_FLOWERS_NEAR } from '../../world/temple-flowers.ts';
import { BONDED_PIECES_WGSL } from './baked-faces.wgsl.ts';
import { CUT_STONES_WGSL, LAID_VERTEX_WGSL, SETTLED_CARVING_WGSL } from './laid-vertex.wgsl.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { soddedWgsl } from './thatched.wgsl.ts';
import { TURF_SHADE } from './turf-ground.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { HALL_LIGHT, TEMPLE_LIGHT_WGSL } from './temple-light.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WORK_MATERIALS_WGSL } from './work-materials.wgsl.ts';

export const TEMPLE_LOOK = {
  emberGlow: 9,
  lanternGlow: 1.7,
  paperGlow: 2.4,
  underLamps: 2.2,
  nightGlass: 0.55,
  goldShine: 1.1,
  goldInTheOpen: 1.75,
  goldByNight: [0.05, 0.035, 0.02],
  underEaves: 0.42,
  indoors: 0.16,
  boards: 0.24,
  goneByLens: 1.7,
  clearOfLens: 3,
  laid: { tones: [0.84, 0.3], joint: 0.011, mortar: [0.5, 0.48, 0.44], stain: [0.5, 0.5, 0.47], soiled: { metres: 0.045, by: 0.34 }, moss: [0.052, 0.078, 0.018], mossy: -0.2, damp: 0.18, aged: 0.5, trodden: 0.7, arrisLit: 0.65 },
} as const;

const FAR_MEADOW = { lightens: [4, 26], apart: 0.34, average: 0.22, shows: 0.7 } as const;
const { hall, well } = SHRINE;
const { walk } = TEMPLE;
const L = TEMPLE_LOOK.laid;
const OF_ONE_PIECE = STONE_ORDER.indexOf('paving');
const matter = (name: WorkMatter): string => `${WORK_MATTERS.indexOf(name)}u`;

export function templeWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${ROCK_PLACEMENT_WGSL}
${INTERLEAVED_WGSL}
${WORK_MATERIALS_WGSL}
${UNFOLDED_NORMAL_WGSL}
${biomeWgsl(plan)}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@group(1) @binding(1) var stained: texture_2d_array<f32>;
@group(1) @binding(2) var clean: sampler;
${TEMPLE_LIGHT_WGSL}
${soddedWgsl(plan.recipe.pathEarth)}
@group(1) @binding(9) var grit: texture_3d<f32>;
@group(1) @binding(10) var gritSampler: sampler;
@group(1) @binding(11) var lumps: texture_3d<f32>;
${laidStoneWgsl()}
const TILE = ${f(BOND_TILE)};
${BONDED_PIECES_WGSL}
${LAID_VERTEX_WGSL}${CUT_STONES_WGSL}${SETTLED_CARVING_WGSL}
${BED_SPOT_WGSL}
${WORK_PIECE_WGSL}
${UNPACKED_PAINT_WGSL}
struct TempleOut {
  @invariant @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) at: vec3f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) @interpolate(flat) front: vec3f,
  @location(6) @interpolate(flat) side: vec3f,
  @location(7) @interpolate(flat) ground: vec3f,
  @location(8) @interpolate(flat) isHall: u32,
  @location(9) @interpolate(flat) along: vec3f,
  @location(10) on: vec2f,
  @location(11) shaped: vec2f,
  @location(12) @interpolate(flat) size: vec2f,
}

@vertex
fn templeVertex(@location(0) placeAndCode: vec4f, @location(1) folded: vec2f, @location(2) paint: vec4f, @builtin(instance_index) index: u32) -> TempleOut {
  let work = works[index];
  let at = placeAndCode.xyz;
  let code = placeAndCode.w;
  let made = matterOf(code);
  var p = at;
  if (made == ${matter('silk')} && at.y > 1.5) {
    p.x += 0.012 * sin(frame.camera.w * 0.7 + at.y * 2.3 + at.z * 3.0);
  }
  let ground = work.foot.xyz;
  let world = ground + rockTurned(work, p);
  let normal = unfoldedNormal(folded);
  let piece = workPieceOf(code);
  let isOnePiece = made == ${matter('stone')};
  return TempleOut(frame.viewProjection * vec4f(world, 1.0), world, normal, paint.rgb, at, made, rockTurned(work, vec3f(1.0, 0.0, 0.0)), rockTurned(work, vec3f(0.0, 0.0, 1.0)), ground, select(1u, 0u, work.ahead.w > 0.5), alongOf(code), select(bedSpot(at, normal), piece.on, isOnePiece), vec2f(0.0), select(vec2f(0.0), piece.size, isOnePiece));
}

@vertex
fn laidVertex(corner: LaidCorner, @builtin(instance_index) index: u32) -> TempleOut {
  let work = works[index];
  let ground = work.foot.xyz;
  let kind = corner.made & ${2 ** CODE_BITS - 1}u;
  let isCarved = kind == ${CARVED_CODE}u;
  let isOnePiece = isCarved || kind == ${OF_ONE_PIECE}u;
  let away = distance(ground + rockTurned(work, corner.at), frame.camera.xyz);
  var settled = settledCut(corner, isOnePiece, away, ${f(L.arrisLit)});
  if (isCarved) {
    settled = settledCarving(corner, away);
  }
  let world = ground + rockTurned(work, settled.local);
  return TempleOut(frame.viewProjection * vec4f(world, 1.0), world, settled.normal, unpackedPaint(corner.made >> ${CODE_BITS}u), settled.local, select(${matter('ashlar')}, ${matter('stone')}, isOnePiece), rockTurned(work, vec3f(1.0, 0.0, 0.0)), rockTurned(work, vec3f(0.0, 0.0, 1.0)), ground, 0u, vec3f(0.0, 1.0, 0.0), corner.on, select(vec2f(settled.kept, settled.stands), vec2f(1.0), isCarved), select(vec2f(0.0), vec2f(-1.0), isCarved));
}

fn courtStone(in: TempleOut, n: vec3f, paint: vec3f, pixel: Pixel) -> LaidStone {
  let body = Spot(in.at, pixel.right, pixel.down);
  let wide = max(length(pixel.right), length(pixel.down));
  var gap = 1.0;
  var tone = paint;
  var lies = body;
  if (in.matter == ${matter('ashlar')}) {
    let piece = ${bondedPieceWgsl(STONE_BONDS.ashlar, 'in.on')};
    gap = piece.edge;
    tone *= ${f(L.tones[0])} + ${f(L.tones[1])} * piece.chance.x;
    lies.at += piece.chance.w * 9.0;
  } else if (in.size.x > 0.0) {
    let inside = min(in.on, in.size - in.on);
    gap = min(inside.x, inside.y);
  } else if (in.size.x < 0.0) {
    tone *= ${f(1 - SOILED_FOLDS)} + ${f(SOILED_FOLDS)} * in.on.x;
  }
  let joint = mix(shareDrawn(gap, ${f(L.joint)}, wide), 1.0 - in.shaped.y, in.shaped.x);
  tone *= 1.0 - ${f(L.soiled.by)} * shareDrawn(gap, ${f(L.soiled.metres)}, wide);
  let trodden = select(0.0, ${f(L.trodden)}, in.matter == ${matter('stone')} && in.size.x >= 0.0) * smoothstep(0.7, 0.95, n.y);
  return laidStone(lies, body, false, LaidPaint(tone, tone * ${vec3([...L.mortar])}, tone * ${vec3([...L.stain])}, ${vec3([...L.moss])}, ${f(L.mossy)}),
    LaidStance(n, pixel.right, pixel.down, n.y, joint, 1.0, ${f(L.damp)}, 0.0, ${f(L.aged)}, trodden, max(in.at.y, 0.0)));
}

const BLOSSOMS = array<vec3f, ${TEMPLE_FLOWERS.length}>(${TEMPLE_FLOWERS.map(({ petal }) => vec3(linearOf(petal))).join(', ')});

fn sownFloor(world: vec3f, away: f32, pixel: f32) -> vec3f {
  let turf = meadowColor(world, Biome(0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0));
  let soil = mix(sodded(world, normalize(world), turf, pixel), turf, smoothstep(${FAR_MEADOW.lightens.map(f).join(', ')}, away)) * mix(${f(TURF_SHADE.near)}, ${f(TURF_SHADE.far)}, smoothstep(${FAR_MEADOW.lightens.map(f).join(', ')}, away));
  let cell = world * ${f(1 / FAR_MEADOW.apart)};
  let h = hash3(vec3i(floor(cell)), 471u);
  let company = gradientNoise3(world * ${f(1 / TEMPLE_FIELD.companyMetres)}, 472u) * 0.8 + 0.5;
  let kind = u32(fract(company + 0.3 * f32(h & 255u) / 255.0 + 1.0) * ${f(TEMPLE_FLOWERS.length - 0.01)});
  let round = 1.0 - smoothstep(0.24, 0.42, length(fract(cell) - 0.5));
  let share = mix(${f(FAR_MEADOW.average)}, round, keptAt(${f(FAR_MEADOW.apart)}, pixel)) * smoothstep(${[TEMPLE_FLOWERS_NEAR.fadeStart - 8, TEMPLE_FLOWERS_NEAR.fadeEnd].map(f).join(', ')}, away);
  return mix(soil, BLOSSOMS[min(kind, ${TEMPLE_FLOWERS.length - 1}u)], share * ${f(FAR_MEADOW.shows)});
}

fn underLamps(p: vec3f, n: vec3f) -> f32 {
  var light = 0.0;
  for (var lamp = 0; lamp < ${lampFlames.length}; lamp++) {
    let toward = hallNumbers.flames[lamp].xyz - p;
    let square = dot(toward, toward);
    if (square < 49.0) {
      let edge = 1.0 - square / 49.0;
      light += (0.35 + 0.65 * max(dot(n, toward) * inverseSqrt(square + 1e-4), 0.0)) * edge * edge / (0.6 + square);
    }
  }
  return light;
}

fn troddenAt(p: vec3f) -> f32 {
  let way = select(0.0, 1.0 - smoothstep(1.6, 3.0, abs(p.z)), p.x > 17.0);
  let court = 1.0 - smoothstep(9.5, 12.0, length(p.xz));
  return max(way, court);
}

fn walkHere(p: vec3f, soft: f32) -> f32 {
  let along = smoothstep(${f(walk.from - 0.6)} - soft, ${f(walk.from - 0.6)} + soft, p.x) * (1.0 - smoothstep(${f(walk.to + 0.6)} - soft, ${f(walk.to + 0.6)} + soft, p.x));
  let across = abs(p.z);
  return along * smoothstep(${f(walk.inner)} - soft, ${f(walk.inner)} + soft, across) * (1.0 - smoothstep(${f(walk.outer)} - soft, ${f(walk.outer)} + soft, across));
}

fn weatherAt(p: vec3f, n: vec3f, isHall: bool) -> f32 {
  let roofed = select(walkHere(p, 0.9) * (1.0 - smoothstep(5.7, 6.1, p.y)), 1.0 - smoothstep(${f(hall.front + 1.2)}, ${f(hall.front + 4.6)}, max(abs(p.x), abs(p.z) - ${f(hall.side - hall.front)})), isHall);
  return clamp((0.68 + 0.32 * n.y) * mix(1.0, ${f(TEMPLE_LOOK.underEaves)}, roofed), 0.0, 1.0);
}

fn wornAt(p: vec3f, n: vec3f, isHall: bool) -> f32 {
  if (n.y < 0.7 || isHall) {
    return 0.0;
  }
  let middle = walkHere(p, 0.9) * (1.0 - smoothstep(0.5, 2.0, abs(abs(p.z) - ${f((walk.inner + walk.outer) / 2)}) + 0.5 * gradientNoise3(p * 0.5, 451u)));
  return clamp(max(middle, 0.8 * troddenAt(p)), 0.0, 1.0);
}

fn roundel(q: vec2f, petals: f32) -> f32 {
  let turn = abs(fract(atan2(q.y, q.x) / 6.2831853 * petals) - 0.5) * 2.0;
  return length(q) - 0.2 - 0.2 * sqrt(max(1.0 - turn * turn, 0.0));
}

fn beamPaint(p: vec3f, ground: vec3f) -> vec3f {
  let along = (p.x + p.z) * 1.25;
  let q = vec2f(fract(along) - 0.5, fract(p.y * 2.6 + 0.13) - 0.5);
  let which = floor(along) % 2.0 == 0.0;
  let base = select(ground, ground.brg * 0.8 + 0.01, which);
  let petal = roundel(q * vec2f(1.0, 1.2), 5.0);
  let frame_ = max(abs(q.x) - 0.45, (abs(q.y) - 0.42) * 0.6);
  let line = abs(frame_) < 0.014 || abs(petal) < 0.022;
  let heart = select(mix(vec3f(0.55, 0.5, 0.42), vec3f(0.45, 0.06, 0.05), step(length(q), 0.12)), base, petal > 0.0);
  return select(heart, vec3f(0.85, 0.5, 0.12), line);
}

fn cofferPaint(p: vec3f) -> vec3f {
  let q = fract(p.xz / 1.1) - 0.5;
  let petal = roundel(q * 1.25, 7.0);
  let inner = roundel(q.yx * 2.4, 7.0);
  var colour = vec3f(0.02, 0.13, 0.12);
  colour = select(colour, vec3f(0.36, 0.05, 0.04), petal < 0.0);
  colour = select(colour, vec3f(0.62, 0.52, 0.36), inner < 0.0);
  let gold = abs(petal) < 0.025 || abs(inner) < 0.035 || length(q) < 0.06 || abs(max(abs(q.x), abs(q.y)) - 0.41) < 0.012;
  return select(colour, vec3f(0.9, 0.55, 0.13), gold);
}

fn inkLandscape(p: vec3f, paper: vec3f) -> vec3f {
  let along = p.x * 0.83 + p.z;
  var colour = paper * (0.94 + 0.12 * gradientNoise3(p * 1.7, 61u) + 0.05 * gradientNoise3(p * 23.0, 62u));
  for (var layer = 0; layer < 4; layer++) {
    let depth = f32(layer);
    let ridge = 3.9 - depth * 0.75 + 1.15 * gradientNoise3(vec3f(along * (0.75 + 0.2 * depth), depth * 3.7, 0.5), 63u) + 0.4 * gradientNoise3(vec3f(along * 3.1, depth, 4.0), 64u);
    let under = ridge - p.y;
    let wash = smoothstep(0.0, 0.03, under) * exp(-max(under, 0.0) * 1.5) * (0.22 + 0.13 * depth);
    let strokes = 0.6 + 0.8 * max(gradientNoise3(vec3f(along * 9.0, p.y * 2.2, depth), 65u), -0.5);
    colour = mix(colour, vec3f(0.05, 0.062, 0.07), clamp(wash * strokes, 0.0, 0.85));
  }
  return colour;
}

fn silkPaint(p: vec3f, ground: vec3f) -> vec3f {
  let q = vec2f(p.z + p.x * 0.37, p.y);
  let scale = 0.34;
  let cell = fract(q / scale) - 0.5;
  let petal = roundel(cell * 1.4, 7.0);
  let thread = 0.93 + 0.07 * sin(p.y * 900.0) * sin(q.x * 900.0);
  return select(ground, vec3f(0.92, 0.6, 0.18), abs(petal) < 0.03 || length(cell) < 0.05) * thread;
}

fn curlAt(at: vec2f, reach: f32, turns: f32) -> f32 {
  let away = length(at);
  let arm = away / reach * turns - atan2(at.y, at.x) / 6.2831853;
  return select(1.0, abs(fract(arm) - 0.5) * reach / turns - reach / turns * 0.27, away < reach);
}

fn hornsAt(q: vec2f) -> f32 {
  let at = vec2f(abs(q.x), q.y);
  let curl = curlAt(at - vec2f(0.17, 0.12), 0.155, 1.9);
  let stem = max(abs(at.x - 0.012 - 0.07 * smoothstep(-0.32, 0.0, at.y)) - 0.02, max(at.y - 0.03, -0.34 - at.y));
  let foot = length((at - vec2f(0.1, -0.27)) * vec2f(0.7, 1.4)) - 0.055;
  let bud = length((at - vec2f(0.0, 0.31)) * vec2f(1.5, 0.8)) - 0.05;
  return min(min(curl, stem), min(foot, bud));
}

fn whirlAt(q: vec2f) -> f32 {
  let away = length(q);
  let arms = abs(fract(atan2(q.y, q.x) / 6.2831853 * 5.0 + away * 3.4) - 0.5) * away * 1.2566;
  let ring = abs(away - 0.34) - 0.014;
  let swirl = select(1.0, arms - 0.016 - 0.03 * smoothstep(0.32, 0.06, away), away < 0.3 && away > 0.075);
  return min(min(ring, swirl), away - 0.05);
}

fn cloudsAt(at: vec2f) -> f32 {
  let row = floor(at.y / 0.24);
  let cell = vec2f((fract(at.x / 0.37 + 0.5 * (row % 2.0)) - 0.5) * 0.37, (fract(at.y / 0.24) - 0.4) * 0.24);
  return min(curlAt(cell, 0.085, 1.6), max(abs(cell.y + 0.085) - 0.006, abs(cell.x) - 0.13));
}

fn weavePaint(cloth: vec3f, near: f32) -> vec3f {
  let which = u32(floor(cloth.z + 0.0001));
  let whole = fract(cloth.z) * ${f(longestCloth)};
  let at = cloth.xy;
  var ground = vec3f(0.33, 0.022, 0.03);
  var pale = vec3f(0.88, 0.5, 0.13);
  var third = vec3f(0.03, 0.12, 0.27);
  if (which == 1u) {
    ground = vec3f(0.022, 0.055, 0.2);
    pale = vec3f(0.86, 0.74, 0.5);
    third = vec3f(0.55, 0.06, 0.05);
  } else if (which == 2u) {
    ground = vec3f(0.78, 0.36, 0.045);
    pale = vec3f(0.3, 0.02, 0.035);
    third = vec3f(0.02, 0.2, 0.2);
  } else if (which == 3u) {
    ground = vec3f(0.015, 0.17, 0.17);
    pale = vec3f(0.9, 0.62, 0.3);
    third = vec3f(0.42, 0.03, 0.07);
  }
  let edge = ${f(HANGINGS.wide / 2)} - abs(at.x);
  let fine = 0.004;
  let step_ = (at.y - 0.55) / 0.98;
  let q = vec2f(at.x, (fract(step_) - 0.5) * 0.98);
  let isWhirl = floor(step_) % 2.0 == 0.0;
  let motif = select(hornsAt(q * 0.86), whirlAt(q), isWhirl);
  let halo = select(length(q * vec2f(1.0, 0.9)) - 0.4, length(q) - 0.4, isWhirl);
  var colour = mix(mix(ground, ground * 1.7 + 0.02, 0.55), ground, smoothstep(-fine, fine, cloudsAt(at)));
  colour = mix(select(ground * 0.75, third, isWhirl), colour, smoothstep(-fine, fine, halo));
  colour = mix(pale, colour, smoothstep(-fine, fine, abs(halo) - 0.007));
  colour = mix(pale, colour, smoothstep(-fine, fine, motif));
  if (edge < 0.15) {
    let tooth = abs(fract(at.y / 0.11) - 0.5) * 2.0;
    colour = mix(third, pale, smoothstep(-0.05, 0.05, (edge - 0.03) / 0.09 - tooth));
    colour = select(colour, ground, edge < 0.022 || abs(edge - 0.142) < 0.008);
  }
  let end = min(at.y, whole - at.y);
  if (end < 0.42) {
    let band = u32(floor(end / 0.07));
    let stripes = array<vec3f, 6>(third, vec3f(0.75, 0.24, 0.1), vec3f(0.88, 0.62, 0.36), vec3f(0.62, 0.1, 0.09), vec3f(0.03, 0.27, 0.25), pale);
    colour = stripes[min(band, 5u)] * select(1.0, 0.45, fract(end / 0.07) < 0.1);
  }
  let threads = sin(at.x * 700.0) * sin(at.y * 700.0);
  let worn = 0.92 + 0.13 * gradientNoise3(vec3f(at * 2.3, cloth.z * 5.0), 91u);
  return colour * worn * (1.0 + 0.1 * threads * near);
}

fn worldOf(in: TempleOut, v: vec3f) -> vec3f {
  return in.front * v.x + normalize(in.ground) * v.y + in.side * v.z;
}

fn inHallSpace(in: TempleOut, v: vec3f) -> vec3f {
  return vec3f(dot(v, in.front), dot(v, normalize(in.ground)), dot(v, in.side));
}

fn paneHere(p: vec3f) -> vec2f {
  let half = select(WELL_HALF, HALL_HALF, p.y < ${f(hall.tall)});
  let isFront = abs(p.x) - half.x > abs(p.z) - half.z;
  let row = rowAt(p.y, isFront, p.x > 0.0);
  let along = select(p.x, p.z, isFront);
  return vec2f(roomInPane(nearestPane(row, along), along, p.y), f32(row));
}

fn paneGlass(p: vec3f, away: f32) -> vec4f {
  let half = select(WELL_HALF, HALL_HALF, p.y < ${f(hall.tall)});
  let isFront = abs(p.x) - half.x > abs(p.z) - half.z;
  let row = rowAt(p.y, isFront, p.x > 0.0);
  let along = select(p.x, p.z, isFront);
  return glassColour(nearestPane(row, along), along, p.y, away * 0.0011);
}

fn isOpening(p: vec3f, normal: vec3f, made: u32) -> bool {
  let isWall = made == ${matter('mural')} || (made == ${matter('plaster')} && abs(normal.y) < 0.01 && max(abs(normal.x), abs(normal.z)) > 0.999);
  let isFace = abs(p.x) > ${f(hall.front + hall.wall - 0.001)} || abs(p.z) > ${f(hall.side + hall.wall - 0.001)} || made == ${matter('mural')} || (p.y > ${f(hall.tall)} && (abs(p.x) > ${f(well.front + well.wall - 0.001)} || abs(p.z) > ${f(well.side + well.wall - 0.001)}));
  return isWall && isFace && paneHere(p).x > 0.0;
}

fn mayStepAside(p: vec3f, made: u32) -> bool {
  let isLow = p.y < ${f(hall.tall + 0.004)};
  return made == ${matter('silk')} || made == ${matter('weave')} || (length(abs(p.xz) - COLUMN_AT) < ${f(SHRINE.column.reach + 0.3)} && isLow && p.y > 0.02);
}

@fragment
fn templeDepth(in: TempleOut) -> @location(0) vec4f {
  if (cutAway(in.world) || (in.isHall == 1u && (isOpening(in.at, in.normal, in.matter) || mayStepAside(in.at, in.matter)))) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(0.0, 0.0, 0.0, 1.0);
}

fn goldInTheOpen(world: vec3f, n: vec3f, view: vec3f, gold: vec3f, rust: f32, burns: f32) -> vec3f {
  let sun = frame.sun.xyz;
  let up = normalize(world);
  let back = reflect(-view, n);
  let sunLight = sunLightAt(world, sun, frame.sun.w) * sunVisibility(world + n * 0.05, sun, SHADOW_STEPS_NEAR);
  let toSun = dot(n, normalize(sun + view));
  let height = dot(back, up);
  let sky = skyAmbient(normalize(back + up * max(0.05 - height, 0.0)), sun) * (0.75 + 0.9 * smoothstep(0.1, 0.9, height));
  let earth = vec3f(0.3, 0.27, 0.2) * (skyAmbient(up, sun) * 0.5 + 0.22 * sunLight);
  let around = mix(earth, sky, smoothstep(-0.18, 0.12, height)) + ${vec3(TEMPLE_LOOK.goldByNight)} * burns;
  let glints = sunLight * (0.16 * pow(max(toSun, 0.0), 14.0) + 1.1 * pow(max(toSun, 0.0), 110.0));
  let held = gold * vec3f(1.12, 0.88, 0.66);
  return held * ((around + glints) * (1.0 - rust) * ${f(TEMPLE_LOOK.goldInTheOpen)} + 0.3 * sunLight * max(dot(n, sun), 0.0) + 0.12 * skyAmbient(up, sun));
}

@fragment
fn templeFragment(in: TempleOut) -> @location(0) vec4f {
  let pixel = Pixel(dpdx(in.at), dpdy(in.at));
  let foot_ = max(length(pixel.right), length(pixel.down));
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let p = in.at;
  let made = select(in.matter, ${matter('planks')}, in.matter == ${matter('meadow')} && in.normal.y < 0.5);
  if (in.isHall == 1u && isOpening(p, in.normal, made)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let view = normalize(frame.camera.xyz - in.world);
  let near = 1.0 - smoothstep(8.0, 26.0, away);
  let isLow = p.y < ${f(hall.tall + 0.004)};
  let middle = select(WELL_HALF.xz + ${f(well.wall / 2)}, HALL_HALF.xz + ${f(hall.wall / 2)}, isLow);
  let eye = inHallSpace(in, frame.camera.xyz - in.ground);
  let isEyeIn = abs(eye.x) < HALL_HALF.x + ${f(hall.wall / 2)} && abs(eye.z) < HALL_HALF.z + ${f(hall.wall / 2)} && eye.y < ${f(well.tall + SHRINE.dome)} && eye.y > -0.3;
  let isInside = in.isHall == 1u && all(abs(p.xz) < middle + 0.001) && p.y > -0.02 && p.y < ${f(well.tall + SHRINE.dome + 0.05)} && (isLow || all(abs(p.xz) < WELL_HALF.xz + ${f(well.wall / 2)}));
  let sun = frame.sun.xyz;
  let sunLight = sunLightAt(in.world, sun, frame.sun.w);
  var n = normalize(in.normal);
  let look = inHallSpace(in, view);
  if (dot(n, look) < 0.0 && (made == ${matter('silk')} || made == ${matter('weave')} || made == ${matter('glass')})) {
    n = -n;
  }
  if (!isInside && made != ${matter('glass')}) {
    var albedo = in.paint;
    var worldNormal = worldOf(in, n);
    var rust = 0.0;
    var isDry = false;
    let isHall = in.isHall == 1u;
    if (made == ${matter('ashlar')} || (made == ${matter('stone')} && !isHall)) {
      let laid = courtStone(in, n, albedo, pixel);
      albedo = laid.paint;
      worldNormal = worldOf(in, laid.normal);
    } else if (made == ${matter('stone')}) {
      albedo = stoneAt(p, n, albedo, foot_);
      worldNormal = worldOf(in, stoneNormal(p, n, foot_));
    } else if (made == ${matter('plaster')}) {
      albedo *= 1.0 - 0.22 * smoothstep(0.0, 0.6, gradientNoise3(p * vec3f(3.4, 0.35, 3.4), 323u)) + 0.06 * gradientNoise3(p * 6.0, 324u) * near;
    } else if (made == ${matter('wood')} || made == ${matter('lacquer')} || made == ${matter('planks')}) {
      let weather = weatherAt(p, n, isHall);
      var aged: Aged;
      if (made == ${matter('lacquer')}) {
        aged = agedPaint(p, n, in.along, albedo, weather, pixel);
      } else if (made == ${matter('planks')}) {
        aged = agedBoards(p, n, in.along, albedo, ${f(TEMPLE_LOOK.boards)}, weather, wornAt(p, n, isHall), pixel);
      } else {
        aged = agedWood(p, n, in.along, albedo, weather, 0.0, pixel);
      }
      albedo = aged.colour;
      worldNormal = worldOf(in, aged.normal);
      isDry = true;
    } else if (made == ${matter('gold')} || made == ${matter('bronze')}) {
      rust = rustAt(p, foot_);
      let worn = select(vec3f(0.3, 0.14, 0.045), vec3f(0.07, 0.2, 0.15), made == ${matter('bronze')});
      albedo = mix(albedo * (1.0 + 0.12 * gradientNoise3(p * vec3f(60.0, 8.0, 60.0), 326u) * keptAt(0.03, foot_)), worn, rust);
    } else if (made == ${matter('painted')}) {
      albedo = mix(albedo, beamPaint(p, albedo), near);
    } else if (made == ${matter('meadow')}) {
      albedo = sownFloor(in.world, away, foot_);
      isDry = true;
    } else if (made == ${matter('bark')}) {
      let aged = agedBark(p, n, albedo, foot_);
      albedo = mossOver(aged.colour, p, n, 0.4 * gradientNoise3(p * 5.0, 85u) * near, 0.1, foot_);
      worldNormal = worldOf(in, aged.normal);
      isDry = true;
    } else if (made == ${matter('moss')}) {
      albedo = mossPaint(p, albedo, foot_);
      isDry = true;
    } else if (made == ${matter('rafters')}) {
      let isAcross = abs(n.x) > abs(n.z);
      let bar = fract(select(p.x, p.z, isAcross) / 0.34);
      let slope = normalize(select(vec3f(0.0, -n.z, n.y), vec3f(-n.y, n.x, 0.0), isAcross) + vec3f(1e-5));
      let isBar = mix(0.55, smoothstep(0.24, 0.29, abs(bar - 0.5)), near);
      let aged = agedWood(p, n, slope, mix(vec3f(0.32, 0.27, 0.2) * 0.4, albedo, isBar), 0.3, 0.0, pixel);
      albedo = aged.colour;
      worldNormal = worldOf(in, aged.normal);
      isDry = true;
    } else if (made == ${matter('gravel')}) {
      let out = length(p.xz);
      let ripple = out * 11.0 + 0.5 * gradientNoise3(p * 0.8, 88u);
      let raked = smoothstep(4.2, 4.6, out);
      albedo *= 0.94 + 0.12 * gradientNoise3(p * 26.0, 89u) * near + 0.1 * sin(ripple * 1.6) * near * raked;
      n = normalize(n + vec3f(p.x, 0.0, p.z) / max(out, 0.1) * 0.24 * cos(ripple * 1.6) * near * raked);
      worldNormal = worldOf(in, n);
    } else if (made == ${matter('tile')}) {
      let isAcross = abs(n.x) > abs(n.z);
      let rib = select(p.x, p.z, isAcross) / 0.26;
      let bend = cos(rib * 6.2831853) * 0.55 * near;
      albedo *= 0.72 + 0.4 * (0.5 + 0.5 * sin(rib * 6.2831853)) - 0.2 * step(0.92, fract(p.y * 3.1)) * near;
      n = normalize(n + select(vec3f(bend, 0.0, 0.0), vec3f(0.0, 0.0, bend), isAcross));
      worldNormal = worldOf(in, n);
    }
    var lit = surfaceLight(in.world, worldNormal, albedo, 1.0, select(1.0, 0.0, isDry));
    let burns = 1.0 - smoothstep(${f(SOLIDS.fullGlowBelowSun)}, ${f(SOLIDS.glowsBelowSun)}, dot(sun, normalize(in.world)));
    if (burns > 0.0 && in.isHall == 0u && away < 90.0 && p.y < 9.0 && p.y > 0.0) {
      lit += albedo * vec3f(1.0, 0.56, 0.24) * underLamps(p, n) * burns * ${f(TEMPLE_LOOK.underLamps)};
    }
    if (made == ${matter('gold')}) {
      lit = goldInTheOpen(in.world, worldNormal, view, albedo, rust, burns);
    } else if (made == ${matter('tile')} || made == ${matter('bronze')}) {
      let shine = select(0.35, 0.9, made == ${matter('bronze')}) * (1.0 - 1.6 * rust);
      lit += in.paint * shine * (pow(max(dot(worldNormal, normalize(sun + view)), 0.0), 34.0) * 0.9 * sunLight * sunVisibility(in.world + worldNormal * 0.05, sun, SHADOW_STEPS_NEAR) + skyAmbient(reflect(-view, worldNormal), sun) * 0.4);
    }
    if (made == ${matter('lantern')}) {
      let paper = paperLamp(p, dot(n, look), foot_);
      let through = 0.35 * sunLight * max(-dot(worldNormal, sun), 0.0) * sunVisibility(in.world - worldNormal * 0.4, sun, SHADOW_STEPS_NEAR);
      lit = litSurface(in.world, worldNormal, vec3f(0.62, 0.56, 0.44) * mix(0.8, 1.0, paper), 1.0) + vec3f(0.62, 0.5, 0.33) * through + mix(in.paint, vec3f(1.0, 0.74, 0.42), paper - 0.5) * paper * ${f(TEMPLE_LOOK.paperGlow)} * burns;
    }
    return vec4f(lit, 1.0);
  }
  let lit = Lit(look, inHallSpace(in, sun), hallDay.open.rgb);
  let up = normalize(in.ground);
  let dither = interleaved(in.clip.xy, frame.screen.z);
  let mayHide = mayStepAside(p, made);
  if (mayHide && isEyeIn && dither >= smoothstep(${f(TEMPLE_LOOK.goneByLens)}, ${f(TEMPLE_LOOK.clearOfLens)}, away)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  if (made == ${matter('glass')}) {
    let glass = paneGlass(p, away);
    let side = select(select(vec3f(0.0, 0.0, sign(p.z)), vec3f(sign(p.x), 0.0, 0.0), abs(p.x) - middle.x > abs(p.z) - middle.y), n, true);
    let outward = side * sign(dot(side, vec3f(p.x, 0.0, p.z)));
    if (dot(look, outward) < 0.0) {
      let facing = max(dot(lit.sun, outward), 0.0);
      let through = max(dot(-look, lit.sun), 0.0);
      let ripple = 0.85 + 0.3 * gradientNoise3(p * 9.0, 81u);
      let bright = skyFacing(worldOf(in, outward), up, sun) * ${f(HALL_LIGHT.windowGlow)} + lit.open * (facing * ${f(HALL_LIGHT.windowSun * 1.6)} + 0.9 * pow(max(through, 0.0), 24.0) + 6.0 * pow(max(through, 0.0), 900.0));
      return vec4f(glass.rgb * bright * ripple + hallGlow(p - outward * 0.3, -outward, lit) * 0.015 + hazeInHall(eye, p, lit, dither), 1.0);
    }
    let world = worldOf(in, outward);
    let within = ${vec3(HALL_LIGHT.lantern)} * ${f(TEMPLE_LOOK.nightGlass)} + lit.open * 0.02;
    return vec4f(glass.rgb * within + litSurface(in.world, world, mix(vec3f(0.02), glass.rgb * 0.12, glass.a), 1.0) + skyAmbient(reflect(-view, world), sun) * 0.12 * glass.a, 1.0);
  }
  var albedo = in.paint;
  var shine = 0.03;
  var metal = 0.0;
  var rough = 0.05;
  var glow = vec3f(0.0);
  if (made == ${matter('meadow')}) {
    albedo = sownFloor(in.world, away, foot_);
    shine = 0.0;
    rough = 0.5;
  } else if (made == ${matter('mural')}) {
    albedo = select(vec3f(0.42, 0.09, 0.045) * (0.95 + 0.1 * gradientNoise3(p * 3.0, 66u)), inkLandscape(p, in.paint), isLow);
  } else if (made == ${matter('lacquer')}) {
    let aged = agedPaint(p, n, in.along, albedo, ${f(TEMPLE_LOOK.indoors)}, pixel);
    albedo = aged.colour;
    n = aged.normal;
    shine = ${f(HALL_LIGHT.woodShine)};
    rough = 0.5;
  } else if (made == ${matter('painted')}) {
    albedo = beamPaint(p, in.paint);
  } else if (made == ${matter('coffer')}) {
    albedo = cofferPaint(p);
  } else if (made == ${matter('silk')}) {
    albedo = silkPaint(p, in.paint);
  } else if (made == ${matter('weave')}) {
    albedo = weavePaint(in.paint, near);
  } else if (made == ${matter('wood')}) {
    let panel = min(fract((p.x + p.z) / 0.62), 1.0 - fract((p.x + p.z) / 0.62));
    let aged = agedWood(p, n, in.along, albedo, ${f(TEMPLE_LOOK.indoors)}, 0.3, pixel);
    albedo = aged.colour * smoothstep(0.0, 0.03, panel);
    n = aged.normal;
    shine = ${f(HALL_LIGHT.woodShine)};
    rough = 0.5;
  } else if (made == ${matter('gold')} || made == ${matter('bronze')} || made == ${matter('chime')}) {
    metal = 1.0;
    rough = select(0.12, 0.2, made == ${matter('bronze')});
    n = normalize(n + 0.025 * vec3f(gradientNoise3(p * 9.0, 69u), gradientNoise3(p * 9.0 + 2.0, 74u), gradientNoise3(p * 9.0 + 5.0, 70u)));
    let rust = rustAt(p, foot_) * select(1.0, 0.25, made == ${matter('chime')});
    albedo = mix(albedo, select(vec3f(0.3, 0.14, 0.045), vec3f(0.07, 0.2, 0.15), made == ${matter('bronze')}), rust);
    metal = 1.0 - rust;
    rough += 0.3 * rust;
  } else if (made == ${matter('stone')}) {
    albedo = stoneAt(p, n, albedo, foot_);
    n = stoneNormal(p, n, foot_);
  } else if (made == ${matter('ember')}) {
    return vec4f(in.paint * ${f(TEMPLE_LOOK.emberGlow)} * (0.85 + 0.15 * sin(frame.camera.w * 11.0 + p.z * 9.0)), 1.0);
  } else if (made == ${matter('lantern')}) {
    let ribs = 0.72 + 0.28 * smoothstep(0.0, 0.12, abs(fract(p.y * 9.0) - 0.5));
    glow = mix(in.paint, vec3f(1.0, 0.5, 0.16), pow(max(dot(n, look), 0.0), 1.5)) * ${f(TEMPLE_LOOK.lanternGlow)} * ribs * paperLamp(p, dot(n, look), foot_);
  }
  let walls = select(WELL_HALF.xz, HALL_HALF.xz, isLow) - abs(p.xz);
  let corners = smoothstep(-0.1, 0.7, max(walls.x, 0.0) + 0.25 * abs(n.x)) * smoothstep(-0.1, 0.7, max(walls.y, 0.0) + 0.25 * abs(n.z));
  let foot = min(length(abs(p.xz) - COLUMN_AT), 2.0);
  let held = mix(0.55, 1.0, corners) * mix(0.7, 1.0, smoothstep(0.3, 0.75, foot)) * mix(0.6, 1.0, smoothstep(0.0, 0.5, abs(p.y - ${f(hall.tall)}) + 0.3 * abs(n.y)));
  let start = p + n * 0.02;
  var straight = lit.open * sunInHall(start, lit.sun) * ${f(HALL_LIGHT.sunThroughGlass)};
  if (max(straight.r, max(straight.g, straight.b)) > 0.001) {
    straight *= bodiesShadow(in.world, sun);
  }
  let around = (hallGlow(start, n, lit) + lanternGlow(start, n) + ${vec3(HALL_LIGHT.settled)}) * held;
  var colour = albedo * (1.0 - metal * 0.75) * (straight * max(dot(n, lit.sun), 0.0) + around) + glow;
  let back = reflect(-look, n);
  let fresnel = pow(1.0 - clamp(dot(n, look), 0.0, 1.0), 4.0);
  let mirrored = windowAhead(start, back, false);
  let window = mirrored.rgb * smoothstep(1.0, 0.0, rough * mirrored.w * 0.35) * clearOfColumns(start, back);
  let seen = window * (skyFacing(worldOf(in, back), up, sun) * ${f(HALL_LIGHT.windowGlow)} + lit.open * ${f(HALL_LIGHT.windowSun)} * max(dot(back, lit.sun), 0.0));
  let spark = straight * pow(max(dot(n, normalize(lit.sun + look)), 0.0), mix(120.0, 24.0, clamp(rough * 5.0, 0.0, 1.0)));
  var gleam = vec3f(0.0);
  if (metal > 0.0) {
    gleam = metal * (hallGlow(start, back, lit) + lanternGlow(start, back) * 0.6 + flameSparks(start, back)) * held;
  }
  colour += mix(vec3f(shine), in.paint * ${f(TEMPLE_LOOK.goldShine)}, metal) * mix(0.12 + 0.88 * fresnel, 1.0, metal) * (seen + spark + gleam);
  return vec4f(colour + hazeInHall(eye, p, lit, dither), 1.0);
}
`;
}
