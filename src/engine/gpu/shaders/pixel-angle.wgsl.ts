/** @central How wide one pixel is, in radians: small far things use it to stay at least a pixel wide and thin their light instead. */
export const PIXEL_ANGLE_WGSL = `
fn pixelAngle() -> f32 {
  let right = frame.viewProjection;
  let zoom = length(vec3f(right[0].y, right[1].y, right[2].y));
  return 2.0 / (zoom * frame.screen.y);
}
`;
