/** @central Reads the kept grain at a spot, for every shader that binds it as `grain` with `grainSampler`. */
export const GRAIN_AT_WGSL = `
fn grainAt(p: vec3f) -> f32 {
  return textureSampleLevel(grain, grainSampler, p, 0.0).r;
}
`;
