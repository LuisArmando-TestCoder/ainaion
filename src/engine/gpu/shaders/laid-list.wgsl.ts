/** @central Reads the list of what stands where (world/laid-list.ts) on the card: `laidIn` says what the list has for a cell of the layer, its kind, where in the cell it stands and its one measure. The list lies in order of its cells, so a cell is found by halving. It needs the solid scatter shader it stands in. */
import { LAID_LIST, LAID_ROW_WORDS } from '../../world/laid-list.ts';

const { kindBits, cellBits } = LAID_LIST;

export const laidListWgsl = (rows: number): string => `
@group(1) @binding(3) var<uniform> laidWords: array<vec4u, ${Math.max(1, Math.ceil((rows * LAID_ROW_WORDS) / 4))}>;
const LAID_ROWS: u32 = ${rows}u;

struct LaidThing {
  kind: u32,
  measure: f32,
  direction: vec3f,
  stands: bool,
}

fn laidWord(row: u32, nth: u32) -> u32 {
  let word = row * ${LAID_ROW_WORDS}u + nth;
  return laidWords[word / 4u][word % 4u];
}

fn laidIn(cell: vec3i) -> LaidThing {
  let key = (u32(cell.z) << ${2 * cellBits}u) | (u32(cell.x) << ${cellBits}u) | u32(cell.y);
  var low = 0u;
  var high = LAID_ROWS;
  while (low < high) {
    let middle = (low + high) / 2u;
    if ((laidWord(middle, 0u) >> ${kindBits}u) < key) {
      low = middle + 1u;
    } else {
      high = middle;
    }
  }
  if (low == LAID_ROWS || (laidWord(low, 0u) >> ${kindBits}u) != key) {
    return LaidThing(0u, 0.0, vec3f(0.0), false);
  }
  return LaidThing(laidWord(low, 0u) & ${2 ** kindBits - 1}u, bitcast<f32>(laidWord(low, 2u)), placeIn(cell, unpack2x16unorm(laidWord(low, 1u))), true);
}
`;
