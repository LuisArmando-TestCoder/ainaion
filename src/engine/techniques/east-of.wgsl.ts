/** @central Two small things every plant and stone needs: `eastOf` gives a level way at any spot of a sphere, the same one each time, and near the poles it turns to another axis so it never fails; `chancesOf` gives three chances to one piece of a thing, such as a petal, from the number of the piece and the seed of the thing. */
export const EAST_OF_WGSL = `
fn eastOf(up: vec3f) -> vec3f {
  return normalize(cross(select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(up.y) > 0.9), up));
}

fn chancesOf(piece: f32, seed: f32) -> vec3f {
  return fract(sin(vec3f(12.9898, 39.346, 73.156) * (piece + 1.0) + seed * 78.233) * 43758.5453);
}
`;
