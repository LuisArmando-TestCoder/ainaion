/** @central The fibre of sawn wood, for planks, beams and boats: long noise laid along the plank, and a finer one inside it that is only drawn close by. The shader stretches `place` along the grain, `finer` says how much closer the inner fibre lies, `close` how much of it is seen, and `seed` sets one kind of wood apart from another. Bring `gradientNoise3` along. */
export const WOOD_FIBRE_WGSL = `
fn woodFibre(place: vec3f, finer: vec3f, close: f32, seed: u32) -> f32 {
  return gradientNoise3(place, seed) + close * gradientNoise3(place * finer, seed + 1u);
}

fn woodStreaks(fibre: f32, contrast: f32) -> f32 {
  return clamp(0.5 + fibre * contrast, 0.0, 1.0);
}
`;
