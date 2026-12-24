/** @central The pictures in the temple's stained glass, painted once into a small stack of textures: pillars of stone under a gold sun above a lotus pond, lotus medallions on a field of lozenges, stars, and a rose of twelve petals. Every piece of glass has one clear colour of its own and is held by dark lead. The smaller sizes of each picture are what the sun throws on the floor from farther away. GLASS_COLOURS holds the glass, as the share of red, green and blue it lets through. */
import { SHRINE_WINDOWS } from '../../world/shrine.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GLASS_COLOURS = {
  ruby: [0.86, 0.035, 0.03],
  orange: [1, 0.3, 0.02],
  gold: [1, 0.66, 0.08],
  pale: [1, 0.93, 0.7],
  green: [0.05, 0.55, 0.14],
  teal: [0.03, 0.6, 0.62],
  sky: [0.16, 0.5, 1],
  blue: [0.03, 0.12, 0.92],
  violet: [0.42, 0.07, 0.8],
  pink: [1, 0.3, 0.5],
} as const;

export const STAINED_GLASS = { size: [512, 1024], sizes: 8, lead: 0.011, pieces: 0.15 } as const;

const [lotusPane, peaksPane, starPane] = [SHRINE_WINDOWS.aside[0], SHRINE_WINDOWS.aside[1], SHRINE_WINDOWS.well[0]];
const across = [peaksPane, lotusPane, starPane, SHRINE_WINDOWS.back[0]].map(({ half, tall }) => `vec2f(${f(half * 2)}, ${f(tall)})`).join(', ');

export const STAINED_GLASS_WGSL = `
override PICTURE: u32 = 0u;
const PANES = array<vec2f, 4>(${across});
${Object.entries(GLASS_COLOURS).map(([name, colour]) => `const ${name.toUpperCase()} = ${vec3(colour)};`).join('\n')}

struct Corner {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
}

struct Piece {
  colour: vec3f,
  lead: f32,
}

@vertex
fn paneVertex(@builtin(vertex_index) index: u32) -> Corner {
  let uv = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return Corner(vec4f(uv * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), uv);
}

fn chance(at: vec2f) -> f32 {
  let p = fract(at * vec2f(0.1031, 0.1137) + 0.317);
  let q = p + dot(p, p.yx + 33.33);
  return fract((q.x + q.y) * q.y * 7.31);
}

fn shards(at: vec2f, size: f32) -> vec3f {
  let p = at / size;
  let cell = floor(p);
  var nearest = 9.0;
  var second = 9.0;
  var own = 0.0;
  for (var dy = -1; dy <= 1; dy++) {
    for (var dx = -1; dx <= 1; dx++) {
      let here = cell + vec2f(f32(dx), f32(dy));
      let spot = here + 0.5 + 0.38 * (vec2f(chance(here), chance(here + 71.7)) * 2.0 - 1.0);
      let away = distance(p, spot);
      if (away < nearest) {
        second = nearest;
        nearest = away;
        own = chance(here + 13.1);
      } else if (away < second) {
        second = away;
      }
    }
  }
  return vec3f((second - nearest) * 0.5 * size, own, nearest);
}

fn chosen(share: f32, a: vec3f, b: vec3f, c: vec3f) -> vec3f {
  return select(select(c, b, share < 0.66), a, share < 0.33);
}

fn petalled(at: vec2f, count: f32, reach: f32) -> vec2f {
  let turn = atan2(at.y, at.x) / 6.2831853 * count;
  let across = abs(fract(turn) - 0.5) * 2.0;
  let away = length(at) / reach;
  let shape = away - 0.42 - 0.58 * sqrt(max(1.0 - across * across, 0.0));
  return vec2f(shape * reach * 0.7, across);
}

fn lotusOn(at: vec2f, reach: f32, ground: vec3f) -> Piece {
  let away = length(at);
  let outer = petalled(at, 8.0, reach);
  let turned = vec2f(at.x * 0.924 - at.y * 0.383, at.x * 0.383 + at.y * 0.924);
  let inner = petalled(turned, 8.0, reach * 0.66);
  var piece = Piece(ground, abs(outer.x));
  if (outer.x < 0.0) {
    piece = Piece(mix(PINK, PALE, smoothstep(0.35, 1.0, away / reach)), min(abs(outer.x), (1.0 - outer.y) * away * 0.36));
  }
  if (inner.x < 0.0) {
    piece = Piece(mix(RUBY, PINK, smoothstep(0.2, 0.7, away / reach)), min(abs(inner.x), (1.0 - inner.y) * away * 0.36));
  } else {
    piece.lead = min(piece.lead, abs(inner.x));
  }
  if (away < reach * 0.2) {
    return Piece(GOLD, reach * 0.2 - away);
  }
  piece.lead = min(piece.lead, abs(away - reach * 0.2));
  return piece;
}

fn peaks(at: vec2f, pane: vec2f) -> Piece {
  let shard = shards(at + 3.0, ${f(STAINED_GLASS.pieces)});
  let sun = at - vec2f(0.0, pane.y * 0.735);
  let away = length(sun);
  let rays = fract(atan2(sun.y, sun.x) / 6.2831853 * 18.0);
  var colour = chosen(shard.y, SKY, BLUE, mix(SKY, PALE, 0.35));
  var lead = shard.x;
  if (away < 0.85) {
    colour = select(chosen(shard.y, SKY, SKY * 0.8, PALE), select(GOLD, ORANGE, shard.y > 0.5), rays < 0.5);
    lead = min(min(abs(rays - 0.5), min(rays, 1.0 - rays)) * away * 0.349, min(shard.x + 0.02, abs(away - 0.85)));
  }
  if (away < 0.36) {
    let ring = abs(away - 0.25);
    colour = select(GOLD, PALE, away < 0.25);
    lead = min(0.36 - away, ring);
  }
  lead = min(lead, abs(away - 0.36));
  for (var layer = 0; layer < 3; layer++) {
    let depth = f32(layer);
    let width = 0.3 + 0.07 * depth;
    let column = (at.x + 1.7 + depth * 0.37) / width;
    let own = chance(vec2f(floor(column), depth * 9.0 + 4.0));
    let part = abs(fract(column) - 0.5) * 2.0;
    let top = pane.y * (0.66 - 0.13 * depth) * (0.72 + 0.42 * own) - 0.16 * part * part - 0.05 * step(0.6, part);
    if (at.y < top) {
      let green = shard.y > 0.62 - 0.12 * depth;
      let stone = select(select(ORANGE, GOLD, shard.y < 0.3), mix(VIOLET, SKY, shard.y), layer == 0);
      colour = select(stone, select(TEAL, GREEN, layer > 0), green);
      lead = min(min(shard.x, (1.0 - part) * width * 0.5), top - at.y);
    } else {
      lead = min(lead, at.y - top);
    }
  }
  let shore = pane.y * 0.2 + 0.03 * sin(at.x * 7.0);
  if (at.y < shore) {
    let wave = fract((at.y + 0.025 * sin(at.x * 11.0)) / 0.085);
    colour = chosen(chance(vec2f(floor((at.y + 0.025 * sin(at.x * 11.0)) / 0.085), floor(at.x * 3.2))), BLUE, TEAL, SKY);
    lead = min(min(wave, 1.0 - wave) * 0.085, min(shore - at.y, abs(fract(at.x * 3.2) - 0.5) * 0.31 + 0.004));
  }
  lead = min(lead, abs(at.y - shore));
  let flower = at - vec2f(0.0, pane.y * 0.165);
  if (length(flower) < 0.3) {
    let lotus = lotusOn(flower, 0.28, colour);
    return Piece(lotus.colour, min(lotus.lead, select(9.0, lead, petalled(flower, 8.0, 0.28).x > 0.0)));
  }
  return Piece(colour, lead);
}

fn medallions(at: vec2f, pane: vec2f) -> Piece {
  let gap = pane.y * 0.262;
  let which = clamp(round((at.y - 0.62) / gap), 0.0, 2.0);
  let origin = at - vec2f(0.0, 0.62 + which * gap);
  let away = length(origin);
  let ring = 0.47;
  if (away < ring) {
    if (away > ring - 0.075) {
      let bead = fract(atan2(origin.y, origin.x) / 6.2831853 * 20.0);
      return Piece(select(GOLD, RUBY, floor(atan2(origin.y, origin.x) / 6.2831853 * 20.0) % 2.0 == 0.0), min(min(ring - away, away - ring + 0.075), min(bead, 1.0 - bead) * 0.14));
    }
    let ground = select(BLUE, VIOLET, which == 1.0);
    let lotus = lotusOn(origin, 0.34, ground);
    return Piece(lotus.colour, min(lotus.lead, ring - 0.075 - away));
  }
  let lean = vec2f(at.x + at.y * 0.6, at.x - at.y * 0.6) / 0.2;
  let cell = floor(lean);
  let inside = min(fract(lean), 1.0 - fract(lean));
  let centre = length(fract(lean) - 0.5);
  var colour = select(select(BLUE, SKY, chance(cell) > 0.6), TEAL, chance(cell + 5.0) > 0.78);
  var lead = min(inside.x, inside.y) * 0.17;
  if (centre < 0.2) {
    colour = select(RUBY, GOLD, chance(cell + 9.0) > 0.6);
    lead = min(lead, (0.2 - centre) * 0.15);
  } else {
    lead = min(lead, (centre - 0.2) * 0.15);
  }
  return Piece(colour, min(lead, away - ring));
}

fn stars(at: vec2f) -> Piece {
  let size = 0.4;
  let cell = floor(at / size + 0.5);
  let q = at - cell * size;
  let folded = abs(q);
  let square = max(folded.x, folded.y);
  let tilted = (folded.x + folded.y) * 0.7071;
  let star = min(square, tilted) - size * 0.29;
  let edges = min(size * 0.5 - square, abs(star));
  if (star < 0.0) {
    let heart = length(q) - size * 0.14;
    let sector = fract(atan2(q.y, q.x) / 6.2831853 * 8.0);
    let colour = select(select(GOLD, ORANGE, (cell.x + cell.y) % 2.0 == 0.0), PALE, heart < 0.0);
    return Piece(colour, min(edges, select(min(abs(heart), min(sector, 1.0 - sector) * length(q) * 0.78), -heart, heart < 0.0)));
  }
  let corner = select(TEAL, BLUE, folded.x > size * 0.4 && folded.y > size * 0.4);
  return Piece(select(corner, RUBY, abs(folded.x - folded.y) < size * 0.1), min(edges, abs(abs(folded.x - folded.y) - size * 0.1) * 0.7));
}

fn rose(at: vec2f, half: f32) -> Piece {
  let away = length(at) / half;
  let turn = atan2(at.y, at.x) / 6.2831853 + 0.5;
  if (away < 0.25) {
    return lotusOn(at, half * 0.235, BLUE);
  }
  if (away < 0.62) {
    let sector = fract(turn * 12.0);
    let across = abs(sector - 0.5) * 2.0;
    let rim = 0.62 - 0.085 * across * across;
    let shard = shards(at + 7.0, 0.17);
    let edge = min(min((1.0 - across) * away * half * 0.26, (rim - away) * half), (away - 0.25) * half);
    if (away > rim) {
      return Piece(GOLD, min((away - rim) * half, (0.62 - away) * half));
    }
    let heart = smoothstep(0.3, 0.55, away);
    let even = floor(turn * 12.0) % 2.0 == 0.0;
    let inner = edge > 0.055;
    let colour = select(select(BLUE, RUBY, even), chosen(shard.y, select(SKY, ORANGE, even), select(VIOLET, PINK, even), select(TEAL, GOLD, even)), inner);
    return Piece(mix(colour, colour * 0.75, 1.0 - heart), min(min(edge, abs(edge - 0.055)), select(9.0, shard.x, inner)));
  }
  if (away < 0.9) {
    let sector = fract(turn * 12.0 + 0.5);
    let centre = vec2f((sector - 0.5) * 0.5236 * 0.76, away - 0.76) * half;
    let round = length(centre);
    let reach = half * 0.122;
    if (round < reach) {
      let six = fract(atan2(centre.y, centre.x) / 6.2831853 * 6.0);
      let petal = petalled(centre, 6.0, reach * 0.9);
      let colour = select(BLUE, select(GOLD, PALE, floor(turn * 12.0 + 0.5) % 2.0 == 0.0), petal.x < 0.0);
      return Piece(select(colour, RUBY, round < reach * 0.25), min(min(reach - round, abs(petal.x)), abs(round - reach * 0.25)));
    }
    let shard = shards(at + 1.0, 0.13);
    return Piece(chosen(shard.y, RUBY, VIOLET, BLUE), min(min(round - reach, shard.x), min(away - 0.62, 0.9 - away) * half));
  }
  let bead = fract(turn * 48.0);
  return Piece(chosen(chance(vec2f(floor(turn * 48.0), 3.0)), GREEN, GOLD, TEAL), min(min(bead, 1.0 - bead) * 0.22, min(away - 0.9, 1.0 - away) * half));
}

fn arched(at: vec2f, pane: vec2f) -> f32 {
  let half = pane.x * 0.5;
  let springs = pane.y - 1.7320508 * half;
  let sides = min(half - abs(at.x), at.y);
  return select(sides, 2.0 * half - length(vec2f(abs(at.x) + half, at.y - springs)), at.y > springs);
}

fn paneAt(uv: vec2f) -> vec4f {
  let pane = PANES[PICTURE];
  let at = vec2f((uv.x - 0.5) * pane.x, (1.0 - uv.y) * pane.y);
  var piece: Piece;
  if (PICTURE == 3u) {
    piece = rose(at - vec2f(0.0, pane.y * 0.5), pane.x * 0.5);
  } else {
    let room = arched(at, pane);
    let band = select(0.095, 0.06, PICTURE == 2u);
    if (room < band) {
      let along = fract((at.x * 0.6 + at.y) / 0.17);
      let step = floor((at.x * 0.6 + at.y) / 0.17);
      piece = Piece(select(select(GOLD, RUBY, step % 2.0 == 0.0), GREEN, chance(vec2f(step, 2.0)) > 0.8), min(min(room, band - room), min(along, 1.0 - along) * 0.16));
    } else {
      if (PICTURE == 0u) {
        piece = peaks(at, pane);
      } else if (PICTURE == 1u) {
        piece = medallions(at, pane);
      } else {
        piece = stars(at - vec2f(0.0, 0.3));
      }
      piece.lead = min(piece.lead, room - band);
    }
  }
  let handmade = 0.8 + 0.3 * chance(floor(at * 9.0) + 40.0) * chance(floor(at.yx * 23.0));
  let clear = smoothstep(${f(STAINED_GLASS.lead * 0.6)}, ${f(STAINED_GLASS.lead * 1.2)}, piece.lead);
  return vec4f(piece.colour * handmade * clear, clear);
}

@fragment
fn paneFragment(in: Corner) -> @location(0) vec4f {
  let texel = 0.25 / vec2f(${STAINED_GLASS.size.map(f).join(', ')});
  return 0.25 * (paneAt(in.uv + texel) + paneAt(in.uv - texel) + paneAt(in.uv + vec2f(texel.x, -texel.y)) + paneAt(in.uv + vec2f(-texel.x, texel.y)));
}

@group(0) @binding(0) var larger: texture_2d<f32>;
@group(0) @binding(1) var smooth_: sampler;

@fragment
fn halfFragment(in: Corner) -> @location(0) vec4f {
  return textureSampleLevel(larger, smooth_, in.uv, 0.0);
}
`;
