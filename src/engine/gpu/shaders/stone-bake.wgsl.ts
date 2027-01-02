/** @central The faces of worked stone as repeating pictures, made once from nothing but numbers. Each kind of work has its own: coursed ashlar whose stones differ in length and height, bossed stones that swell out of a flat margin, dressed stone with the strokes of the chisel, worn paving, slates that lie over one another, and a grain with pits and lichen that covers them all from close by. A picture keeps the lean of the face, how high it stands, and a number of its own for every stone. STONE_RELIEF says how many metres lie between the deepest joint and the highest face. */
import { bondedPieceWgsl, STONE_BONDS } from '../../mappings/geometry/index.ts';
import { STONE_COURSES, STONE_TILE } from '../../mesh/bridges/masonry-mesh.ts';
import { faceHeightWgsl, faceLeanWgsl, PAVING_WGSL } from './baked-faces.wgsl.ts';
import { f } from './wgsl-values.ts';

export const STONE_LAYERS = ['ashlar', 'bossed', 'dressed', 'paving', 'slate', 'grain'] as const;
export const STONE_RELIEF = { ashlar: 0.03, bossed: 0.13, dressed: 0.01, paving: 0.026, slate: 0.035, grain: 0.012 } as const satisfies Readonly<Record<(typeof STONE_LAYERS)[number], number>>;
export const STONE_PICTURE = { grainTile: 1.1, joint: 0.009, worn: 0.034 } as const;

const LAYER = (name: (typeof STONE_LAYERS)[number]): string => `${STONE_LAYERS.indexOf(name)}u`;

export const STONE_BAKE_WGSL = faceHeightWgsl(STONE_TILE, `
${PAVING_WGSL}
fn ashlarAt(p: vec2f) -> vec2f {
  let piece = ${bondedPieceWgsl(STONE_BONDS.ashlar)};
  let face = faceOf(piece, p, ${f(STONE_PICTURE.joint)}, ${f(STONE_PICTURE.worn)});
  let hewn = 0.09 * layered(p, 22, 31u) + 0.05 * layered(p, 64, 35u) * piece.chance.w;
  return vec2f(face * (0.72 + leaning(piece, 0.13) + hewn), piece.chance.x);
}

fn heightAt(p: vec2f, layer: u32) -> vec2f {
  if (layer == ${LAYER('ashlar')}) {
    return ashlarAt(p);
  }
  if (layer == ${LAYER('bossed')}) {
    let piece = ${bondedPieceWgsl(STONE_BONDS.bossed)};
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
    return pavingAt(p);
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
`);

export const STONE_LEAN_WGSL = faceLeanWgsl(STONE_LAYERS.map((name) => ({ relief: STONE_RELIEF[name], metres: name === 'grain' ? STONE_PICTURE.grainTile : STONE_TILE })));
