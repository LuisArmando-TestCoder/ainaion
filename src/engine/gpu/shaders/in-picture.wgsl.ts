/** @central Tells whether a ball around a place can show in the picture being drawn, so a shader can leave early for what no one would see. */
export const IN_PICTURE_WGSL = `
fn pictureRow(index: u32) -> vec4f {
  let m = frame.viewProjection;
  return vec4f(m[0][index], m[1][index], m[2][index], m[3][index]);
}

fn insideOf(side: vec4f, centre: vec3f, radius: f32) -> bool {
  return dot(side.xyz, centre) + side.w > -radius * length(side.xyz);
}

fn inPicture(centre: vec3f, radius: f32) -> bool {
  let across = pictureRow(0u);
  let along = pictureRow(1u);
  let ahead = pictureRow(3u);
  return insideOf(ahead + across, centre, radius) && insideOf(ahead - across, centre, radius) && insideOf(ahead + along, centre, radius) && insideOf(ahead - along, centre, radius);
}
`;
