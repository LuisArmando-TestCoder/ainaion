/** @central Light that shines through something thin when the sun stands behind it: a leaf, a petal, a blade of grass, a veil of falling water. `againstSun` is the cosine between the look and the sun, `narrow` how closely the glow gathers around it. Whoever paints a thin thing multiplies this by its own glow, so every planet lights its green the same way. */
export const THROUGH_LIGHT_WGSL = `
fn shinesThrough(againstSun: f32, narrow: f32) -> f32 {
  return pow(clamp(againstSun, 0.0, 1.0), narrow);
}
`;
