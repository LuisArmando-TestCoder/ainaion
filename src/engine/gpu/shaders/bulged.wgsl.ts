/** @central A relief that exists only as a number per pixel, turned into a slope of the light: how much it rises toward the next pixel tilts the normal, so bark and moss get their depth without any coordinate of their own. `bulgedBy` takes the rise toward both next pixels from whoever has worked it out. */
export const BULGED_WGSL = `
@diagnostic(off, derivative_uniformity)
fn bulgedBy(world: vec3f, n: vec3f, rises: vec2f) -> vec3f {
  let across = dpdxFine(world);
  let down = dpdyFine(world);
  let r1 = cross(down, n);
  let r2 = cross(n, across);
  let area = dot(across, r1);
  let slope = sign(area) * (rises.x * r1 + rises.y * r2);
  return normalize(max(abs(area), 1e-9) * n - slope);
}

@diagnostic(off, derivative_uniformity)
fn bulged(world: vec3f, n: vec3f, relief: f32) -> vec3f {
  return bulgedBy(world, n, vec2f(dpdxFine(relief), dpdyFine(relief)));
}
`;
