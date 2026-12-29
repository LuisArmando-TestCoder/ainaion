/** @central How the hotel in the wall of the rift looks. Every surface has a paint of its own, with the relief of its boards, stones and joints, and each detail settles into its mean once a pixel is too wide to show it, so a floor gains its grain, its knots and its nails as one comes nearer. A room is lit by its own lamps, shaded by what stands in it, darker in its corners, and by the dusk of the rift that comes in at the windows. */
import { SEEN_FROM_AFAR_WGSL } from '../../techniques/seen-from-afar.wgsl.ts';
import { HOTEL_PAINTS, type HotelPaint } from '../../world/hotel/hotel-paints.ts';
import { HOTEL_HEARTH, MOST_LAMPS, MOST_SHADES } from '../../world/hotel/hotel-furniture.ts';
import { HOTEL } from '../../world/hotel/hotel-measures.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HOTEL_LOOK = {
  lamp: { gain: 0.6, colour: [1, 0.64, 0.36], near: 0.12, bounce: 0.07, shines: 20, falls: 9 },
  corners: { reach: [0.18, 0.7], dark: [0.45, 0.35] },
  dusk: { share: 0.5, metres: 1.8 },
  outside: 0.85,
  boards: { wide: 0.17, long: 2.3, gap: 0.0035, knot: 0.05, nail: 0.0045, colour: [0.34, 0.185, 0.085] },
  parquet: { wide: 0.09, long: 0.45, colour: [0.36, 0.2, 0.09] },
  paving: { wide: 0.72, joint: 0.009, colour: [0.27, 0.235, 0.2], inlay: [0.1, 0.13, 0.13] },
  ashlar: { wide: 0.78, tall: 0.36, joint: 0.012, colour: [0.15, 0.135, 0.115] },
  plaster: [0.66, 0.55, 0.41],
  panels: { upTo: 0.95, every: 0.42, colour: [0.25, 0.13, 0.062], papers: [[0.13, 0.22, 0.17], [0.23, 0.075, 0.07], [0.12, 0.16, 0.26], [0.34, 0.27, 0.17]] },
  beams: { every: 0.8, wide: 0.17, colour: [0.2, 0.115, 0.06] },
  cloths: [[0.42, 0.08, 0.06], [0.09, 0.2, 0.28], [0.15, 0.25, 0.11], [0.27, 0.17, 0.075]],
  wood: [0.34, 0.185, 0.09],
  darkwood: [0.15, 0.078, 0.038],
  linen: [0.72, 0.66, 0.56],
  brass: [0.62, 0.4, 0.14],
  carved: [0.24, 0.215, 0.18],
  slate: [0.06, 0.066, 0.072],
  shingle: { wide: 0.24, tall: 0.2, colour: [0.075, 0.115, 0.13] },
  timber: { every: 3.717, wide: 0.1, plaster: [0.36, 0.3, 0.215] },
  pottery: [0.36, 0.15, 0.075],
  leaf: [0.055, 0.15, 0.045],
} as const;

export const HOTEL_LIGHT_FLOATS = 8 + MOST_LAMPS * 4 + MOST_SHADES * 8;
export const HOTEL_SITE_FLOATS = 16;

const L = HOTEL_LOOK;
const isPaint = (paint: HotelPaint): string => `(paint == ${HOTEL_PAINTS.indexOf(paint)})`;
const caseOf = (paint: HotelPaint): string => `case ${HOTEL_PAINTS.indexOf(paint)}:`;
const chosen = (colours: readonly (readonly number[])[]): string => `array<vec3f, ${colours.length}>(${colours.map(vec3).join(', ')})`;

export const HOTEL_WGSL = `
${ROOTS_COMMON_WGSL}
${SEEN_FROM_AFAR_WGSL}
struct HotelSite { foot: vec4f, ahead: vec4f, up: vec4f, aside: vec4f }
struct HotelShade { low: vec4f, high: vec4f }
struct HotelLight { low: vec4f, high: vec4f, lamps: array<vec4f, ${MOST_LAMPS}>, shades: array<HotelShade, ${MOST_SHADES}> }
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
}

@vertex
fn hotelVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) made: vec2f, @location(3) turned: vec4f) -> HotelOut {
  let turn = vec2f(cos(turned.z), sin(turned.z));
  let arm = at.xz - turned.xy;
  let flat = turned.xy + vec2f(arm.x * turn.x - arm.y * turn.y, arm.x * turn.y + arm.y * turn.x);
  let spot = vec3f(flat.x, at.y, flat.y);
  let facing = vec3f(normal.x * turn.x - normal.z * turn.y, normal.y, normal.x * turn.y + normal.z * turn.x);
  let world = site.foot.xyz + site.ahead.xyz * spot.x + site.up.xyz * spot.y + site.aside.xyz * spot.z;
  return HotelOut(frame.viewProjection * vec4f(world, 1.0), spot, facing, at, made, u32(turned.w), world);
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

fn frontAt(p: vec3f, q: vec2f, wide: f32) -> Paint {
  if (p.y < ${f(HOTEL.storey * 2 - HOTEL.slab)}) {
    return ashlarAt(q, wide);
  }
  let every = ${f(L.timber.every)};
  let panel = floor(q.x / every);
  let away = q - vec2f((panel + 0.5) * every, 0.0);
  let up = fract((p.y + ${f(HOTEL.slab)}) / ${f(HOTEL.storey)}) * ${f(HOTEL.storey)};
  let post = every * 0.5 - abs(away.x) - ${f(L.timber.wide)};
  let side = abs(abs(away.x) - 0.86) - ${f(L.timber.wide * 0.7)};
  let rail = min(abs(up - 0.17) - 0.17, abs(up - 1.12) - ${f(L.timber.wide * 0.7)});
  let brace = max(abs(abs(away.x) - 0.95 - (up - 0.34) * 0.95) * 0.72 - ${f(L.timber.wide * 0.7)}, up - 1.1);
  let beam = min(min(post, side), min(rail, brace));
  let isBeam = smoothstep(wide * 0.5, -wide * 0.5, beam);
  let wood = woodAt(vec2f(q.y, q.x), hashOf(vec2f(panel, 3.0)), ${vec3(L.darkwood)} * 1.5, wide);
  let plaster = ${vec3(L.timber.plaster)} * (0.65 + 0.6 * grainAt(p * 0.9)) * (0.75 + 0.25 * smoothstep(0.0, 0.12, beam));
  return Paint(mix(plaster, wood.colour, isBeam), 0.03 * smoothstep(0.01, -0.01, beam) + 0.004 * grainAt(p * 2.0), 0.08);
}

fn slateAt(p: vec3f, q: vec2f, wide: f32) -> Paint {
  let row = floor(p.y / ${f(L.shingle.tall)});
  let along = q.x / ${f(L.shingle.wide)} + 0.5 * row;
  let own = hashOf(vec2f(floor(along), row) + 30.0);
  let down = fract(p.y / ${f(L.shingle.tall)}) * ${f(L.shingle.tall)};
  let across = (fract(along) - 0.5) * ${f(L.shingle.wide)};
  let round = down - ${f(L.shingle.tall * 0.35)} * (4.0 * across * across / ${f(L.shingle.wide ** 2)});
  let edge = min(round, ${f(L.shingle.wide / 2)} - abs(across));
  let gap = jointAt(edge, 0.008, wide);
  return Paint(${vec3(L.shingle.colour)} * (0.55 + 0.9 * own) * (0.7 + 0.6 * grainAt(p * 1.6)) * (1.0 - 0.7 * gap), 0.02 * (1.0 - down / ${f(L.shingle.tall)}) + 0.006 * smoothstep(0.0, 0.02, edge), 0.35);
}

fn clothAt(p: vec2f, dice: f32, wide: f32) -> Paint {
  let weave = 0.5 + 0.25 * (sin(p.x * 1500.0) + sin(p.y * 1500.0)) * stillSeen(0.0042, wide);
  let nth = i32(dice * ${f(L.cloths.length - 0.01)});
  let main = ${chosen(L.cloths)}[nth];
  let other = ${chosen(L.cloths)}[(nth + 1) % ${L.cloths.length}];
  let q = abs(fract(p / 0.34) - 0.5) * 2.0;
  let star = smoothstep(0.03, 0.0, abs(q.x + q.y - 0.75) - 0.09) + smoothstep(0.03, 0.0, max(q.x, q.y) - 0.18);
  return Paint(mix(main, other * 1.4, 0.75 * min(star, 1.0) * stillSeen(0.17, wide)) * (0.7 + 0.6 * weave), 0.0012 * weave, 0.02);
}

fn rugAt(p: vec2f, dice: f32, wide: f32) -> Paint {
  var rug = clothAt(p, dice, wide);
  let tuft = grainAt(vec3f(p * 24.0, dice));
  rug.colour *= 0.7 + 0.6 * mix(0.5, tuft, stillSeen(0.01, wide));
  rug.height = 0.003 * tuft;
  return rug;
}

fn paperAt(p: vec2f, dice: f32, wide: f32) -> Paint {
  let paper = ${chosen(L.panels.papers)}[i32(dice * ${f(L.panels.papers.length - 0.01)})];
  let row = floor(p.y / 0.3);
  let q = vec2f(fract(p.x / 0.26 + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5, fract(p.y / 0.3) - 0.5) * vec2f(0.26, 0.3);
  let stem = smoothstep(0.004 + wide, 0.0, abs(q.x - 0.012 * sin(q.y * 26.0)) - 0.0015);
  let petal = length(vec2f(abs(q.x) - 0.03, q.y - 0.045)) - 0.02 - 0.008 * sin(atan2(q.y - 0.045, abs(q.x) - 0.03) * 5.0);
  let drawn = max(stem, smoothstep(0.003 + wide, 0.0, petal)) * stillSeen(0.05, wide);
  return Paint(mix(paper, ${vec3(L.brass)} * 0.75, 0.6 * drawn) * (0.85 + 0.3 * grainAt(vec3f(p * 2.0, 0.6))), 0.0, 0.06 + 0.2 * drawn);
}

fn panelsAt(p: vec2f, high: f32, dice: f32, wide: f32) -> Paint {
  let upTo = ${f(L.panels.upTo)};
  if (high > upTo) {
    return paperAt(p, dice, wide);
  }
  let every = ${f(L.panels.every)};
  let q = vec2f(abs(fract(p.x / every) - 0.5) * every, high);
  let inset = min(every * 0.5 - 0.055 - q.x, min(high - 0.2, upTo - 0.13 - high));
  let own = hashOf(vec2f(floor(p.x / every), 5.0));
  var wood = woodAt(vec2f(high, p.x), own, ${vec3(L.panels.colour)}, wide);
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

fn paintAt(paint: i32, p: vec3f, n: vec3f, dice: f32, ground: f32, roomDice: f32, wide: f32) -> Paint {
  let q = planeOf(p, n);
  let high = p.y - ground;
  switch (paint) {
    ${caseOf('boards')} { return boardsAt(q, wide); }
    ${caseOf('parquet')} { return parquetAt(q, wide); }
    ${caseOf('paving')} { if (n.y > 0.5) { return pavingAt(q, wide); } return ashlarAt(q, wide); }
    ${caseOf('runner')} {
      let away = abs(p.x - 6.3);
      if (away > 0.62) { return boardsAt(p.zx, wide); }
      var rug = rugAt(q, 0.1, wide);
      rug.colour = mix(rug.colour, ${vec3(L.brass)} * 0.6, smoothstep(0.012 + wide, 0.0, abs(away - 0.53) - 0.012));
      rug.height += 0.01 * smoothstep(0.62, 0.6, away);
      return rug;
    }
    ${caseOf('treads')} {
      let isRunner = abs(abs(p.z) - 1.56) < 0.85 && (n.y > 0.5 || n.x * p.z < 0.0) && n.y > -0.5;
      if (isRunner) { return rugAt(q, 0.1, wide); }
      return woodAt(select(q.yx, q, n.y < 0.5), dice, ${vec3(L.wood)}, wide);
    }
    ${caseOf('plaster')} { return Paint(${vec3(L.plaster)} * (0.72 + 0.4 * grainAt(p * 1.1) + 0.16 * mix(0.5, grainAt(p * 9.0), stillSeen(0.05, wide))), 0.004 * grainAt(p * 2.3), 0.03); }
    ${caseOf('panels')} { return panelsAt(q, high, roomDice, wide); }
    ${caseOf('beams')} {
      let every = ${f(L.beams.every)};
      let away = (abs(fract(p.x / every) - 0.5)) * every - ${f(L.beams.wide / 2)};
      if (away < 0.0) { return woodAt(vec2f(p.z, p.x), hashOf(vec2f(floor(p.x / every), 2.0)), ${vec3(L.beams.colour)}, wide); }
      return Paint(${vec3(L.plaster)} * (0.5 + 0.35 * smoothstep(0.0, 0.16, away)) * (0.8 + 0.4 * grainAt(p * 1.3)), 0.0, 0.03);
    }
    ${caseOf('wood')} { return woodAt(select(q.yx, q, abs(n.y) > 0.5), dice, ${vec3(L.wood)}, wide); }
    ${caseOf('darkwood')} { return woodAt(q.yx, dice, ${vec3(L.darkwood)}, wide); }
    ${caseOf('linen')} { return Paint(${vec3(L.linen)} * (0.8 + 0.3 * grainAt(p * 2.0)), 0.01 * grainAt(p * vec3f(1.2, 1.2, 2.2)), 0.03); }
    ${caseOf('quilt')} { return clothAt(q, fract(dice + roomDice), wide); }
    ${caseOf('rug')} { return rugAt(q, fract(dice + roomDice), wide); }
    ${caseOf('books')} { return booksAt(q, high, dice, wide); }
    ${caseOf('keys')} { return keysAt(q, high, wide); }
    ${caseOf('picture')} { return pictureAt(q, high, dice); }
    ${caseOf('brass')} { return Paint(${vec3(L.brass)} * (0.7 + 0.6 * grainAt(p * 3.0)), 0.0, 1.0); }
    ${caseOf('ashlar')} { return ashlarAt(q, wide); }
    ${caseOf('carved')} { return Paint(${vec3(L.carved)} * (0.6 + 0.8 * grainAt(p * 1.7)) * (0.8 + 0.4 * dice), 0.006 * grainAt(p * 4.0), 0.1); }
    ${caseOf('front')} { return frontAt(p, q, wide); }
    ${caseOf('slate')} { if (p.y > 9.0) { return slateAt(p, select(vec2f(p.z, p.y), vec2f(p.x, p.y), abs(n.z) > 0.6), wide); } return Paint(${vec3(L.slate)} * (0.6 + 0.9 * grainAt(p * 2.1)), 0.004 * grainAt(p * 3.0), 0.3); }
    ${caseOf('pottery')} { return Paint(${vec3(L.pottery)} * (0.7 + 0.6 * grainAt(p * 1.6)), 0.0, 0.45); }
    default: { return Paint(${vec3(L.leaf)} * (0.5 + 1.1 * grainAt(p * 5.0)), 0.02 * grainAt(p * 6.0), 0.25); }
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
    let passes = passesTo(cell, p + n * 0.006, toLamp);
    light += power * faces * passes;
    let halfway = normalize(way + toEye);
    let tight = mix(12.0, 180.0, paint.gloss);
    shines += power * passes * faces * pow(max(dot(n, halfway), 0.0), tight) * paint.gloss * (tight + 8.0) * 0.012;
  }
  let even = round * ${f(L.lamp.bounce * L.lamp.falls)} * (1.0 + 0.25 * n.y);
  return ${vec3(L.lamp.colour)} * ${f(L.lamp.gain)} * (paint.colour * (light + even) + vec3f(shines));
}

@fragment
fn hotelFragment(in: HotelOut) -> @location(0) vec4f {
  let wide = max(length(fwidth(in.painted)) * 0.6, 1e-5);
  let across = dpdx(in.painted);
  let down = dpdy(in.painted);
  let paint = i32(in.made.x + 0.5);
  let cell = in.cell;
  let isHall = lights[cell].high.y - lights[cell].low.y > ${f(HOTEL.storey)} && lights[cell].low.x < 1.0;
  let ground = select(floor((in.painted.y + 0.02) / ${f(HOTEL.storey)}) * ${f(HOTEL.storey)}, 0.0, isHall);
  let flat = normalize(in.normal);
  let laid = paintAt(paint, in.painted, flat, in.made.y, ground, lights[cell].low.w, wide);
  let slopeAcross = clamp(dpdx(laid.height), -0.01, 0.01);
  let slopeDown = clamp(dpdy(laid.height), -0.01, 0.01);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  if ${isPaint('glow')} {
    return vec4f(${vec3(L.lamp.colour)} * ${f(L.lamp.shines)} * flickers(in.spot), 1.0);
  }
  if ${isPaint('fire')} {
    let q = vec2f(in.spot.x * 2.6, in.spot.y * 1.1 - frame.camera.w * 0.75);
    let tongues = grainAt(vec3f(q, frame.camera.w * 0.12)) * 0.65 + grainAt(vec3f(q * 2.3, frame.camera.w * 0.2)) * 0.35;
    let hot = tongues - 1.5 * max(in.spot.y - ${f(HOTEL_HEARTH.embers)}, 0.0) - 1.1 * abs(in.spot.x - ${f(HOTEL_HEARTH.ahead)});
    if (hot < 0.16) {
      discard;
      return vec4f(0.0);
    }
    return vec4f(mix(vec3f(5.0, 0.9, 0.1), vec3f(24.0, 11.0, 3.0), smoothstep(0.16, 0.5, hot)), 1.0);
  }
  let isOutside = cell == 0u;
  let eye = vec3f(dot(frame.camera.xyz - site.foot.xyz, site.ahead.xyz), dot(frame.camera.xyz - site.foot.xyz, site.up.xyz), dot(frame.camera.xyz - site.foot.xyz, site.aside.xyz));
  let toEye = normalize(eye - in.spot);
  let one = cross(down, flat);
  let other = cross(flat, across);
  let whole = dot(across, one);
  let rises = sign(whole) * (one * slopeAcross + other * slopeDown);
  let bent = normalize(max(abs(whole), 1e-9) * flat - rises * stillSeen(0.02, wide));
  let n = select(flat, bent, abs(whole) > 1e-9);
  let dim = select(cornersDim(cell, in.spot, flat), 1.0, isOutside);
  var seen = litInHotel(cell, in.spot, n, toEye, laid) * dim;
  let local = vec3f(-n.x, n.y, n.z);
  if (isOutside) {
    let place = rootsLocal(in.world);
    seen += laid.colour * (litByMist(local, ${f(L.outside)}) + litFromAbove(local, place, ${f(L.outside)}, 0.0));
  } else {
    seen += laid.colour * litByMist(local, 0.4) * ${f(L.dusk.share)} * exp(-max(in.spot.x - 0.5, 0.0) / ${f(L.dusk.metres)}) * max(0.25 - flat.x, 0.0) * dim;
  }
  return vec4f(seen, 1.0);
}
`;
