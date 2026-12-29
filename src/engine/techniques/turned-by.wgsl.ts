/** @central How anything is turned by a quaternion: a boat on the water, a plank of a bridge, the glider and its shadow, the limbs of a figure. */
export const TURNED_BY_WGSL = `
fn turnedBy(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}
`;
