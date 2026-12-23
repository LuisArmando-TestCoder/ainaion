/** @central A view through a portal starts at the exit's plane, not at its camera. Everything solid asks cutAway before it is drawn, and every ray into sea, cloud, mist or space starts at entryMetres. In the open the plane is OPEN_SPACE, which cuts nothing and starts every ray at the eye. */
export const CUT_WGSL = `
fn cutAway(world: vec3f) -> bool {
  return dot(world, frame.clip.xyz) + frame.clip.w < 0.0;
}

fn entryMetres(origin: vec3f, direction: vec3f) -> f32 {
  let short = -(dot(origin, frame.clip.xyz) + frame.clip.w);
  let closing = dot(direction, frame.clip.xyz);
  return select(0.0, short / max(closing, 1e-5), short > 0.0 && closing > 1e-5);
}
`;
