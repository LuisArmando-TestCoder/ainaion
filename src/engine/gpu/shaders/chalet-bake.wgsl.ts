/** @central The faces of what a chalet is made of, as repeating pictures made once from nothing but numbers: sawn boards with their own grain, knots and nails, hewn timber with long cracks, linen whose threads pass over and under, the pile of fur and velvet, beaten metal, brushed metal, broken stones fitted into a wall with mortar between them, and the paving it shares with the bridges. A picture keeps the lean of the face, how high it stands, and the tone that runs between the two paints of a finish (world/chalet/chalet-finishes.ts). CHALET_FACES says for each how many metres one picture usually covers and how deep it is. */
import { STONE_TILE } from '../../mesh/bridges/masonry-mesh.ts';
import type { FinishFace } from '../../world/chalet/index.ts';
import { faceHeightWgsl, type FaceRelief, faceLeanWgsl, PAVING_WGSL } from './baked-faces.wgsl.ts';

export const CHALET_FACES = {
  boards: { metres: 2.6, relief: 0.011 },
  timber: { metres: 1.3, relief: 0.007 },
  weave: { metres: 0.24, relief: 0.0009 },
  pile: { metres: 0.4, relief: 0.012 },
  hammered: { metres: 0.3, relief: 0.0022 },
  brushed: { metres: 0.7, relief: 0.00035 },
  rubble: { metres: 2.4, relief: 0.06 },
  paving: { metres: 2.4, relief: 0.014 },
  grit: { metres: 0.6, relief: 0.003 },
} as const satisfies Readonly<Record<FinishFace | 'grit', FaceRelief>>;

export const FINER_FACE = { boards: 'timber', timber: 'timber', weave: 'grit', pile: 'pile', hammered: 'grit', brushed: 'grit', rubble: 'grit', paving: 'grit' } as const satisfies Readonly<Record<FinishFace, FinishFace | 'grit'>>;

export const CHALET_LAYERS = Object.keys(CHALET_FACES) as readonly (FinishFace | 'grit')[];
export const faceLayer = (face: FinishFace | 'grit'): number => CHALET_LAYERS.indexOf(face);

const isFace = (face: FinishFace | 'grit'): string => `layer == ${faceLayer(face)}u`;
const BOARDS = { rows: 14, threads: 52 } as const;

export const CHALET_BAKE_WGSL = faceHeightWgsl(STONE_TILE, `
${PAVING_WGSL}
fn fine(q: vec2f, cells: vec2i, salt: u32) -> f32 {
  return noise(q * TILE, cells, salt);
}

fn broad(q: vec2f, cells: i32, salt: u32) -> f32 {
  return layered(q * TILE, cells, salt);
}

fn fibresAt(p: vec2f, own: vec4f) -> vec2f {
  let slid = p + vec2f(own.x, 0.0);
  let bends = 0.011 * fine(slid, vec2i(3, 9), 611u) + 0.004 * fine(slid, vec2i(9, 24), 612u);
  let rings = 0.5 + 0.5 * sin((p.y + bends + 0.05 * own.y) * 6.2831853 * 74.0);
  let streaks = fine(vec2f(slid.x, p.y + bends), vec2i(5, 150), 613u);
  let pores = fine(slid, vec2i(26, 380), 614u);
  let cracks = smoothstep(0.42, 0.62, fine(vec2f(slid.x, p.y + 0.5 * bends), vec2i(4, 96), 615u)) * smoothstep(0.05, 0.4, fine(slid, vec2i(6, 60), 616u));
  return vec2f(0.5 + 0.22 * (rings - 0.5) + 0.42 * streaks + 0.2 * pores, cracks);
}

fn knotAt(p: vec2f, rows: i32, row: i32, own: vec4f) -> vec2f {
  if (own.w < 0.42) {
    return vec2f(1.0, 0.0);
  }
  let middle = vec2f(own.z, (f32(row) + 0.32 + 0.36 * fract(own.w * 7.0)) / f32(rows));
  let along = fract(p.x - middle.x + 0.5) - 0.5;
  let size = 0.0055 + 0.007 * fract(own.w * 13.0);
  let away = length(vec2f(along * 0.62, p.y - middle.y)) / size;
  return vec2f(away, 1.0);
}

fn boardAt(p: vec2f) -> vec2f {
  let row = i32(floor(p.y * ${BOARDS.rows}.0));
  let own = chances(vec2i(row, 5), 621u);
  let after = step(0.0, fract(p.x - own.z + 0.5) - 0.5);
  let half_ = chances(vec2i(row, i32(after) + 8), 622u);
  let across = fract(p.y * ${BOARDS.rows}.0);
  let edge = min(across, 1.0 - across) / ${BOARDS.rows}.0;
  let toEnd = abs(fract(p.x - own.z + 0.5) - 0.5);
  let end = min(toEnd, 0.5 - toEnd);
  let which = chances(vec2i(row, 31), 623u);
  let grained = fibresAt(p, vec4f(half_.x, own.y, 0.0, 0.0));
  let knot = knotAt(p, ${BOARDS.rows}, row, which);
  let heart = knot.y * (1.0 - smoothstep(0.75, 1.15, knot.x));
  let halo = knot.y * exp(-knot.x * 0.75) * (0.5 + 0.5 * sin(knot.x * 9.0));
  let ragged = 0.0007 * fine(p, vec2i(60, 40), 624u);
  let gap = smoothstep(0.0007, 0.0021, min(edge, end * 1.4) + ragged);
  let arris = smoothstep(0.0, 0.007, edge);
  let nail = length(vec2f(end - 0.014, abs(across - 0.5) / ${BOARDS.rows}.0 - 0.021));
  let nailed = 1.0 - smoothstep(0.0016, 0.0023, nail);
  let rust = 0.35 * (1.0 - smoothstep(0.0, 0.016, nail)) * half_.w;
  let worn = 0.5 * broad(p, 5, 625u);
  let tone = 0.12 + 0.62 * grained.x + 0.34 * (half_.y - 0.5) + 0.16 * worn - 0.4 * grained.y - 0.42 * heart - 0.24 * halo - 0.7 * nailed - rust;
  let height = (0.62 + 0.16 * (half_.z - 0.5) + 0.12 * (grained.x - 0.5) - 0.24 * grained.y + 0.05 * halo - 0.1 * nailed) * mix(0.8, 1.0, arris) * gap;
  return vec2f(height, tone * (0.25 + 0.75 * gap));
}

fn timberAt(p: vec2f) -> vec2f {
  let grained = fibresAt(p, vec4f(0.37, 0.2, 0.0, 0.0));
  let row = i32(floor(p.y * 5.0));
  let knot = knotAt(p, 5, row, chances(vec2i(row, 3), 631u) + vec4f(0.0, 0.0, 0.0, 0.12));
  let heart = knot.y * (1.0 - smoothstep(0.75, 1.2, knot.x * 0.6));
  let halo = knot.y * exp(-knot.x * 0.4) * (0.5 + 0.5 * sin(knot.x * 6.0));
  let split = smoothstep(0.985, 0.998, 1.0 - abs(fine(p, vec2i(2, 13), 632u))) * smoothstep(-0.1, 0.3, fine(p, vec2i(4, 7), 633u));
  let hewn = broad(p, 6, 634u);
  let tone = 0.14 + 0.64 * grained.x + 0.2 * hewn - 0.36 * grained.y - 0.4 * heart - 0.24 * halo - 0.5 * split;
  return vec2f(0.62 + 0.14 * (grained.x - 0.5) + 0.2 * hewn - 0.2 * grained.y - 0.5 * split, tone);
}

fn weaveAt(p: vec2f) -> vec2f {
  let slubs = vec2f(fine(p, vec2i(6, ${BOARDS.threads}), 641u), fine(p, vec2i(${BOARDS.threads}, 6), 642u));
  let at = p * ${BOARDS.threads}.0 + 0.16 * slubs.yx;
  let thread = vec2i(floor(at));
  let inside = fract(at) - 0.5;
  let isWarpOver = ((thread.x + thread.y) & 1) == 0;
  let across = select(inside.x, inside.y, isWarpOver);
  let along = select(inside.y, inside.x, isWarpOver);
  let own = chances(wrapped(select(vec2i(thread.x, 3), vec2i(thread.y, 9), isWarpOver), vec2i(${BOARDS.threads})), 643u);
  let round_ = sqrt(max(1.0 - 4.4 * across * across, 0.0));
  let over = cos(along * 3.1415927);
  let twist = 0.5 + 0.5 * sin((along + across * 1.6) * 22.0);
  let slub = select(slubs.y, slubs.x, isWarpOver);
  return vec2f(round_ * (0.35 + 0.6 * over) + 0.05 * twist, 0.3 + 0.36 * round_ * over + 0.24 * (own.x - 0.5) + 0.22 * slub + 0.07 * twist);
}

fn pileAt(p: vec2f) -> vec2f {
  let combed = p + 0.02 * vec2f(fine(p, vec2i(7), 651u), fine(p, vec2i(7), 652u));
  let locks = fine(combed, vec2i(16, 38), 653u) + 0.6 * fine(combed, vec2i(34, 90), 654u);
  let hairs = fine(combed, vec2i(70, 260), 655u) + 0.6 * fine(combed, vec2i(140, 420), 656u);
  return vec2f(0.5 + 0.3 * locks + 0.2 * hairs, 0.52 + 0.32 * locks + 0.3 * hairs);
}

fn hammeredAt(p: vec2f) -> vec2f {
  let at = p * 15.0;
  let cell = vec2i(floor(at));
  var nearest = 9.0;
  var second = 9.0;
  for (var step = 0; step < 9; step++) {
    let beside = cell + vec2i(step % 3 - 1, step / 3 - 1);
    let middle = vec2f(beside) + 0.5 + 0.7 * (chances(wrapped(beside, vec2i(15)), 661u).xy - 0.5);
    let away = distance(at, middle);
    second = select(min(second, away), nearest, away < nearest);
    nearest = min(nearest, away);
  }
  let dent = smoothstep(0.0, 0.5, second - nearest);
  let tarnish = broad(p, 6, 662u);
  return vec2f(0.35 + 0.5 * nearest * nearest + 0.04 * fine(p, vec2i(200), 663u), 0.62 + 0.25 * tarnish + 0.3 * (dent - 0.5));
}

fn rubbleAt(p: vec2f) -> vec2f {
  let at = (p + 0.006 * vec2f(fine(p, vec2i(18), 681u), fine(p, vec2i(18), 682u))) * vec2f(7.0, 11.0);
  let cell = vec2i(floor(at));
  var nearest = 9.0;
  var second = 9.0;
  var own = vec4f(0.0);
  var middle = vec2f(0.0);
  for (var step = 0; step < 25; step++) {
    let beside = cell + vec2i(step % 5 - 2, step / 5 - 2);
    let chance = chances(wrapped(beside, vec2i(7, 11)), 683u);
    let there = vec2f(beside) + 0.5 + 0.62 * (chance.xy - 0.5);
    let q = abs(at - there) / (0.78 + 0.44 * chance.z);
    let away = mix(max(q.x, q.y), length(q), 0.5);
    let isNearer = away < nearest;
    second = select(min(second, away), nearest, isNearer);
    own = select(own, chance, isNearer);
    middle = select(middle, there, isNearer);
    nearest = min(nearest, away);
  }
  let ragged = 0.05 * broad(p, 30, 684u);
  let edge = second - nearest + ragged;
  let face = smoothstep(0.045, 0.085, edge);
  let round_ = smoothstep(0.04, 0.4, edge);
  let hewn = broad(p, 9, 685u);
  let grit = broad(p, 60, 686u);
  let strata = fine(p + vec2f(0.0, 0.01 * hewn), vec2i(4, 70), 687u);
  let tilt = dot(at - middle, own.zw - 0.5) * 0.5;
  let mortar = 0.16 + 0.05 * grit;
  let height = mix(mortar, 0.42 + 0.3 * round_ + 0.13 * hewn + 0.05 * grit + 0.03 * strata + tilt * 0.4, face);
  let tone = mix(0.5 + 0.12 * grit, 0.1 + 0.62 * own.w + 0.2 * hewn + 0.16 * grit + 0.12 * strata, face);
  return vec2f(height, tone);
}

fn gritAt(p: vec2f) -> vec2f {
  let pits = smoothstep(0.3, 0.6, fine(p, vec2i(60), 691u)) + 0.6 * smoothstep(0.34, 0.6, fine(p, vec2i(150), 692u));
  let grain = broad(p, 40, 693u) + 0.7 * fine(p, vec2i(330), 697u);
  return vec2f(0.62 + 0.2 * grain - 0.3 * pits, 0.5 + 0.26 * grain - 0.26 * pits);
}

fn brushedAt(p: vec2f) -> vec2f {
  let lines = fine(p, vec2i(5, 420), 671u) + 0.7 * fine(p, vec2i(12, 210), 672u);
  let smudge = broad(p, 4, 673u);
  return vec2f(0.5 + 0.3 * lines, 0.6 + 0.1 * lines + 0.32 * smudge);
}

fn heightAt(metres: vec2f, layer: u32) -> vec2f {
  let p = metres / TILE;
  if (${isFace('boards')}) {
    return boardAt(p);
  }
  if (${isFace('timber')}) {
    return timberAt(p);
  }
  if (${isFace('weave')}) {
    return weaveAt(p);
  }
  if (${isFace('pile')}) {
    return pileAt(p);
  }
  if (${isFace('hammered')}) {
    return hammeredAt(p);
  }
  if (${isFace('brushed')}) {
    return brushedAt(p);
  }
  if (${isFace('rubble')}) {
    return rubbleAt(p);
  }
  if (${isFace('paving')}) {
    return pavingAt(metres);
  }
  return gritAt(p);
}
`);

export const CHALET_LEAN_WGSL = faceLeanWgsl(CHALET_LAYERS.map((face) => CHALET_FACES[face]));
