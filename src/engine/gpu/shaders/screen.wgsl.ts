/** @central What every full-screen pass shares: the covering triangle and the way back from a pixel and its depth to a point in the world. */
export const COVER_WGSL = `
@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let corner = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const INTERLEAVED_WGSL = `
fn interleaved(pixel: vec2f, frameIndex: f32) -> f32 {
  return fract(52.9829189 * fract(dot(pixel + 5.588238 * frameIndex, vec2f(0.06711056, 0.00583715))));
}
`;

export const UNPROJECT_WGSL = `
fn unproject(ndc: vec2f, depth: f32) -> vec3f {
  let p = frame.inverseViewProjection * vec4f(ndc, depth, 1.0);
  return p.xyz / p.w;
}
`;

export const SCREEN_WGSL = `
${COVER_WGSL}
${UNPROJECT_WGSL}
`;
