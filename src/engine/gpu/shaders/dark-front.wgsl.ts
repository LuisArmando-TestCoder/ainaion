/** @central Where the being is already its black self while the world opens: below a front that climbs from its feet. The world draws what is below, the white room paints what is still above, and both ask here, so not a pixel falls between them. */
export const DARK_FRONT_WGSL = `
fn aboveDarkFront(world: vec3f, foot: vec3f, front: f32) -> f32 {
  let up = normalize(foot);
  let ripple = 0.05 * sin(world.x * 31.0 + world.y * 17.0) * sin(world.z * 29.0 - world.y * 23.0);
  return dot(world - foot, up) + ripple - front;
}
`;
