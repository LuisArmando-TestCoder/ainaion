/** @central Where the best grass lies: in one bed round the being and in another under the lens, and both are the same grass. `fromBeds` is how many metres a root stands from the nearer of the two, and every stage of the grass is sown, thinned and handed over by it alone. The lens has no ground of its own here, so its bed is measured along the land and not through the air; how high it hangs is told by the fades of each layer. `bedSower` in sower.ts lays the ground of both beds, and sows ground they share only once. */
export const GRASS_BEDS_WGSL = `
fn underLens(root: vec3f, lens: vec3f) -> f32 {
  return length(root) * distance(normalize(root), normalize(lens));
}

fn fromBeds(root: vec3f, being: vec3f, lens: vec3f) -> f32 {
  return min(distance(root, being), underLens(root, lens));
}
`;
