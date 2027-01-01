/** @central The outline of a leaf of the woods. A leaf is wide near its foot and runs out into a drawn point, a petal is wide near its tip, and a blade only narrows. Seen close a leaf is folded along its midrib and bends at every station. From farther on it is a loose hull, and the outline is cut out of it in the picture, until a leaf is only a few pixels wide. */
import { SHAPE } from '../../mesh/woodland/parts.ts';
import { f } from './wgsl-values.ts';

export const LEAF_OUTLINE = { stations: [0, 0.07, 0.22, 0.42, 0.64, 0.84, 1], loose: 1.1, far: { behind: 0.2, widest: 0.38, wide: 0.72 }, cutFrom: 0.3, ripples: 0.22, rippleEvery: 13 } as const;
export const LEAF_POINTS = { close: 60, near: 12, far: 6 } as const;

const O = LEAF_OUTLINE;
const HALF = LEAF_POINTS.close / 2;

export const LEAF_OUTLINE_WGSL = `
fn leafHalf(along: f32, shape: u32) -> f32 {
  let x = clamp(along, 0.0, 1.0);
  if (shape == ${SHAPE.leaf}u) {
    return 1.745 * pow(max(x, 0.0), 0.7) * pow(max(1.0 - x, 0.0), 1.2);
  }
  if (shape == ${SHAPE.petal}u) {
    return 1.245 * pow(max(x, 0.0), 0.9) * pow(max(1.0 - x, 0.0), 0.5);
  }
  return 0.5 * (0.8 + 0.2 * smoothstep(0.0, 0.35, x)) * pow(max(1.0 - x, 0.0), 0.6);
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

fn farCorner(corner: u32, shape: u32) -> vec2f {
  let isLoose = shape == ${SHAPE.leaf}u;
  let root = vec2f(select(0.0, ${f(-O.far.behind)}, isLoose), 0.0);
  let rim = select(vec2f(0.5, 0.5), vec2f(${f(O.far.widest)}, ${f(O.far.wide)}), isLoose);
  let corners = array<vec2f, 6>(root, rim, vec2f(rim.x, -rim.y), rim, vec2f(1.0, 0.0), vec2f(rim.x, -rim.y));
  return corners[corner];
}

fn isOffLeaf(part: vec2f, pixel: vec2f, shape: u32) -> bool {
  let isCut = shape == ${SHAPE.leaf}u || shape == ${SHAPE.petal}u;
  return isCut && max(pixel.x, pixel.y) < ${f(O.cutFrom)} && abs(part.y) > leafHalf(part.x, shape);
}

fn leafRipple(part: vec2f, own: f32, shape: u32) -> f32 {
  return select(0.0, ${f(O.ripples)} * abs(part.y) * sin(part.x * ${f(O.rippleEvery)} + own), shape == ${SHAPE.leaf}u);
}
`;
