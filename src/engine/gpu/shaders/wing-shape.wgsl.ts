/** @central The outline of a butterfly's wing, shared by every butterfly that is cut out of a square: a fore wing and a hind wing as two leaning ovals. It is above zero inside the wing and grows toward its middle. */
export const WING_SHAPE_WGSL = `
fn insideOval(at: vec2f, centre: vec2f, lean: vec2f, reach: vec2f) -> f32 {
  let off = at - centre;
  return 1.0 - length(vec2f(dot(off, lean), dot(off, vec2f(-lean.y, lean.x))) / reach);
}

fn insideWing(wing: vec2f) -> f32 {
  let fore = insideOval(wing, vec2f(0.36, 0.5), vec2f(0.5, 0.866), vec2f(0.58, 0.36));
  let hind = insideOval(wing, vec2f(-0.42, 0.36), vec2f(-0.6, 0.8), vec2f(0.46, 0.36));
  return max(fore, hind);
}
`;

export const WING_CORNERS_WGSL = `
const CORNERS = array<vec2f, 6>(vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
`;
