/** @central The light of a flame that burns in a room, a cave or a window: how it wavers, as two waves that never beat together, and how it thins out with the square of the way it has gone, softened by `near` so that nothing beside the flame burns out. Every lamp that is painted by the shader of its own room takes both from here. */
export const FLAME_LIGHT_WGSL = `
fn flameWavers(by: f32, quick: f32, slow: f32) -> f32 {
  return 1.0 + by * sin(quick) * sin(slow);
}

fn flameReaches(power: f32, square: f32, near: f32) -> f32 {
  return power / (square + near);
}
`;
