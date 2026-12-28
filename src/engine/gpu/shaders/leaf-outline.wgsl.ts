/** @central The outline of a leaf of the woods. A leaf is wide near its foot and runs out into a drawn point, a petal is wide near its tip, and a blade only narrows. Seen close a leaf is folded along its midrib and bends at every station. From farther on it is a loose hull, and the outline is cut out of it in the picture, until a leaf is only a few pixels wide. */
import { SHAPE } from '../../mesh/woodland/parts.ts';
import { f } from './wgsl-values.ts';

export const LEAF_OUTLINE = { stations: [0, 0.07, 0.22, 0.42, 0.64, 0.84, 1], loose: 1.1, cutFrom: 0.16, ripples: 0.22, rippleEvery: 13, midrib: 0.055, veins: 8, veinLeans: 2.6 } as const;
export const LEAF_POINTS = { close: 60, near: 12, far: 6 } as const;

const O = LEAF_OUTLINE;
const HALF = LEAF_POINTS.close / 2;

export const LEAF_OUTLINE_WGSL = `
fn leafHalf(along: f32, shape: u32) -> f32 {
  let x = clamp(along, 0.0, 1.0);
  if (shape == ${SHAPE.leaf}u) {
    return 1.745 * pow(x, 0.7) * pow(1.0 - x, 1.2);
  }
  if (shape == ${SHAPE.petal}u) {
    return 1.245 * pow(x, 0.9) * pow(1.0 - x, 0.5);
  }
  return 0.5 * (0.8 + 0.2 * smoothstep(0.0, 0.35, x)) * pow(1.0 - x, 0.6);
}

fn closeCorner(corner: u32, shape: u32) -> vec2f {
  var stations = array<f32, ${O.stations.length}>(${O.stations.map((along) => f(along)).join(', ')});
  let hand = select(1.0, -1.0, corner >= ${HALF}u);
  let face = (corner % ${HALF}u) / 3u;
  let turn = corner % 3u;
  let isOdd = face % 2u == 1u;
  let along = stations[(face + 1u) / 2u + select(0u, 1u, turn == 2u || (turn == 1u && !isOdd))];
  let isRim = turn == 1u || (turn == 2u && isOdd);
  return vec2f(along, select(0.0, hand * leafHalf(along, shape) * ${f(O.loose)}, isRim));
}

fn isOffLeaf(part: vec2f, pixel: vec2f, shape: u32) -> bool {
  let isCut = shape == ${SHAPE.leaf}u || shape == ${SHAPE.petal}u;
  return isCut && max(pixel.x, pixel.y) < ${f(O.cutFrom)} && abs(part.y) > leafHalf(part.x, shape);
}

fn leafRipple(part: vec2f, own: f32, shape: u32) -> f32 {
  return select(0.0, ${f(O.ripples)} * abs(part.y) * sin(part.x * ${f(O.rippleEvery)} + own), shape == ${SHAPE.leaf}u);
}

fn leafVeins(part: vec2f, pixel: vec2f) -> f32 {
  let aside = abs(part.y);
  let row = fract(part.x * ${f(O.veins)} - aside * ${f(O.veinLeans)}) - 0.5;
  let seen = 1.0 - smoothstep(0.02, 0.09, max(pixel.x, pixel.y));
  let side = 1.0 - smoothstep(0.03, 0.12, abs(row));
  let midrib = 1.0 - smoothstep(0.4, 1.0, aside / (${f(O.midrib)} * (1.15 - part.x)));
  let quilted = 0.9 + 0.2 * smoothstep(0.0, 0.5, abs(row));
  return mix(1.0, (0.92 + 0.24 * side) * quilted, seen) + 0.55 * midrib * max(seen, 0.3);
}
`;
