/** @central How whatever is sown over a planet finds its place: every thread of a scatter shader takes one cell of a lattice that lies still on the sphere, `sownCell` names it, `isSownBefore` tells that an earlier patch already holds it where two patches overlap, `placeIn` gives a spot within it, and `isOffFace` tells that the spot belongs to the next face, whose own cells sow it. The shader binds the patches round the walker as `params`. Grass, flowers, pillars, wings and furniture all stand by it, so the same cell means the same ground to each of them. */
import { GRASS } from '../world/grass-field.ts';

const MOST_PATCHES = GRASS.maxPatches * GRASS.beds;

export interface SownLattice {
  readonly patchSide: number;
  readonly cellUv: number;
}

export function sownCellWgsl({ patchSide, cellUv }: SownLattice): string {
  return `
const PATCH_SIDE: u32 = ${patchSide}u;
const CELL_UV = ${cellUv};

struct SownCell {
  at: vec3i,
  isSown: bool,
}

fn sownCell(thread: u32) -> SownCell {
  let perPatch = PATCH_SIDE * PATCH_SIDE;
  let patchIndex = thread / perPatch;
  if (patchIndex >= u32(params.reference.w)) {
    return SownCell(vec3i(0), false);
  }
  let tile = params.patches[patchIndex];
  let local = thread % perPatch;
  return SownCell(vec3i(tile.y + i32(local % PATCH_SIDE), tile.z + i32(local / PATCH_SIDE), tile.x), true);
}

fn isSownBefore(cell: vec3i, thread: u32) -> bool {
  let own = thread / (PATCH_SIDE * PATCH_SIDE);
  for (var nth = 0u; nth < min(own, ${MOST_PATCHES}u); nth++) {
    let tile = params.patches[nth];
    let local = cell.xy - tile.yz;
    if (tile.x == cell.z && all(local >= vec2i(0)) && all(local < vec2i(i32(PATCH_SIDE)))) {
      return true;
    }
  }
  return false;
}

fn placeIn(cell: vec3i, part: vec2f) -> vec3f {
  return faceDirection(u32(cell.z), (f32(cell.x) + part.x) * CELL_UV - 1.0, (f32(cell.y) + part.y) * CELL_UV - 1.0);
}

fn isOffFace(cell: vec3i, direction: vec3f) -> bool {
  return dominantFace(direction) != u32(cell.z);
}
`;
}
