/** @central What every scatter compute shader needs to place things on the planet: a unit number from a hash, the direction of a cube-face cell, the ground point under a direction and a tangent basis there. */
export const SCATTER_HELPERS_WGSL = `
fn unitOf(h: u32) -> f32 {
  return f32(h & 0xffffu) / 65535.0;
}

fn faceDirection(face: u32, s: f32, t: f32) -> vec3f {
  return normalize(FACE_NORMALS[face] + FACE_RIGHTS[face] * tan(s * QUARTER_TURN) + FACE_DOWNS[face] * tan(t * QUARTER_TURN));
}

fn groundPoint(direction: vec3f) -> vec3f {
  return direction * (PLANET_RADIUS + terrainHeight(direction));
}

fn tangentBasis(up: vec3f) -> mat2x3f {
  var helper = vec3f(0.0, 1.0, 0.0);
  if (abs(up.y) > 0.9) {
    helper = vec3f(1.0, 0.0, 0.0);
  }
  let east = normalize(cross(helper, up));
  return mat2x3f(east, cross(up, east));
}
`;
