/** @central The uneven hand of every picture in the gallery: a chance for each spot of a sheet, and the same chance flowing smoothly from spot to spot. The seed of the picture is `paint.look.y`, so each work has a hand of its own and keeps it. */
export const PAINTED_NOISE_WGSL = `
fn hashed(p: vec2f) -> f32 {
  let q = vec2u(vec2i(floor(p)) + 4096);
  var h = q.x * 374761393u + q.y * 668265263u + u32(paint.look.y) * 1274126177u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return f32((h ^ (h >> 16u)) & 0xffffffu) / 16777215.0;
}

fn smoothNoise(p: vec2f) -> f32 {
  let cell = floor(p);
  let t = fract(p);
  let s = t * t * (3.0 - 2.0 * t);
  return mix(mix(hashed(cell), hashed(cell + vec2f(1.0, 0.0)), s.x), mix(hashed(cell + vec2f(0.0, 1.0)), hashed(cell + vec2f(1.0)), s.x), s.y);
}
`;
