/** @central How a stone that was laid as a shape (gpu/laid-walls.ts) comes to the card, the same for everything that is built of stone. `LaidCorner` is a corner as it is stored: `out` is the way out of the wall with a chance of the stone's own beside it, `past` how far it reaches round a corner of the building, `made` the code of its kind with the size of a flag above it. `settledStone` sinks it back into its bed of mortar by the rule of stands-out.ts, out of both walls at a corner, and turns its light back to the light of the wall; `kept` is how much of it still stands, `stands` how far it is out of the joint. `CUT_STONES_WGSL` is for walls of `ashlar` with stones of one piece among them: `settledCut` knows how far each of the two stands out, and `shareDrawn` how much of a pixel a joint fills, so a joint finer than a pixel still darkens it. */
import { CARVED, CORNER_SETTLES, LAID_SPAN, STANDS_OUT, STONE_SHAPES, type StoneShape, standsOf } from '../../mappings/geometry/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LAID_VERTEX_WGSL = `
struct LaidCorner {
  @location(0) at: vec3f,
  @location(1) on: vec2f,
  @location(2) facing: vec4f,
  @location(3) out: vec4f,
  @location(4) stands: vec2f,
  @location(5) made: u32,
  @location(6) past: vec4f,
}

struct SettledStone {
  local: vec3f,
  normal: vec3f,
  kept: f32,
  stands: f32,
}

fn settledStone(corner: LaidCorner, rises: vec3f, bed: f32, away: f32, arrisLit: f32) -> SettledStone {
  let pixels = rises / max(away * ${f(STANDS_OUT.pixel)}, 1e-6);
  let kept = smoothstep(vec2f(${f(STANDS_OUT.settles[0])}), vec2f(${f(STANDS_OUT.settles[1])}), pixels.xy);
  let lit = arrisLit * smoothstep(${CORNER_SETTLES.lit.map(f).join(', ')}, pixels.z) * kept.x;
  let high = corner.stands * ${f(LAID_SPAN)};
  let sunk = high.y * (1.0 - kept.y) + (high.x - high.y * (1.0 - kept.y)) * (1.0 - kept.x);
  return SettledStone(corner.at - (corner.out.xyz + corner.past.xyz) * sunk, mix(corner.out.xyz, corner.facing.xyz, lit), kept.x, saturate(2.0 * (high.x - sunk) / max(bed, 1e-3) - 1.0));
}
`;

export const SETTLED_CARVING_WGSL = `
fn settledCarving(corner: LaidCorner, away: f32) -> SettledStone {
  let pixels = vec2f(${f(CARVED.stands.proud)}, ${f(CARVED.stands.fine)}) / max(away * ${f(STANDS_OUT.pixel)}, 1e-6);
  let kept = smoothstep(vec2f(${f(STANDS_OUT.settles[0])}), vec2f(${f(STANDS_OUT.settles[1])}), pixels);
  let lit = smoothstep(vec2f(${f(CORNER_SETTLES.lit[0])}), vec2f(${f(CORNER_SETTLES.lit[1])}), pixels);
  let high = corner.stands * ${f(LAID_SPAN)};
  let sunk = high.y * (1.0 - kept.y) + (high.x - high.y * (1.0 - kept.y)) * (1.0 - kept.x);
  let carved = normalize(mix(corner.past.xyz, corner.facing.xyz, lit.y));
  return SettledStone(corner.at - corner.out.xyz * sunk, normalize(mix(corner.out.xyz, carved, lit.x)), lit.x, 1.0);
}
`;

const risesOf = (shape: StoneShape): string => vec3([standsOf(shape), 0, shape.arris]);
const { ashlar, paving } = STONE_SHAPES;

export const CUT_STONES_WGSL = `
fn settledCut(corner: LaidCorner, isOnePiece: bool, away: f32, arrisLit: f32) -> SettledStone {
  return settledStone(corner, select(${risesOf(ashlar)}, ${risesOf(paving)}, isOnePiece), select(${f(ashlar.deep)}, ${f(paving.deep)}, isOnePiece), away, arrisLit);
}

fn shareDrawn(gap: f32, metres: f32, pixel: f32) -> f32 {
  let wide = max(pixel, metres);
  return (1.0 - smoothstep(0.35 * wide, 1.25 * wide, gap)) * metres / wide;
}
`;
