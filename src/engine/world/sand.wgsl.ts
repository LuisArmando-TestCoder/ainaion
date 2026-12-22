import { SAND, SAND_CELLS_PER_UNIT } from './sand-params.ts';

export const SAND_WGSL = `
const SAND_SIZE = ${SAND.size};
const SAND_HALF = ${SAND.size / 2};
const SAND_FACE_REACH = ${SAND.faceReach};
const SAND_CELLS = ${SAND_CELLS_PER_UNIT.toFixed(1)};

fn sandAxis(direction: vec3f) -> i32 {
  let size = abs(direction);
  if (size.x >= size.y && size.x >= size.z) {
    return 0;
  }
  if (size.y >= size.z) {
    return 1;
  }
  return 2;
}

fn sandCell(direction: vec3f) -> vec3f {
  let axis = sandAxis(direction);
  let major = direction[axis];
  let u = direction[(axis + 1) % 3] / abs(major);
  let v = direction[(axis + 2) % 3] / abs(major);
  return vec3f((u + 1.0) * SAND_CELLS, (v + 1.0) * SAND_CELLS, f32(axis * 2) + select(0.0, 1.0, major < 0.0));
}

fn sandCellOn(face: i32, direction: vec3f) -> vec3f {
  let axis = face / 2;
  let toward = direction[axis] * select(1.0, -1.0, face % 2 == 1);
  let major = max(toward, 1e-3);
  let u = direction[(axis + 1) % 3] / major;
  let v = direction[(axis + 2) % 3] / major;
  return vec3f((u + 1.0) * SAND_CELLS, (v + 1.0) * SAND_CELLS, select(-1.0, f32(face), toward > SAND_FACE_REACH));
}

fn sandDirection(face: i32, cell: vec2f) -> vec3f {
  let axis = face / 2;
  var direction = vec3f(0.0);
  direction[axis] = select(1.0, -1.0, face % 2 == 1);
  direction[(axis + 1) % 3] = cell.x / SAND_CELLS - 1.0;
  direction[(axis + 2) % 3] = cell.y / SAND_CELLS - 1.0;
  return normalize(direction);
}
`;
