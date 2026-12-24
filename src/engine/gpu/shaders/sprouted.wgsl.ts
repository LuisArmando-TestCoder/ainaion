/** @central How plants, trees and rocks rise out of the ground while the world opens: each grows as the reach of its kind, held in frame.opening, passes over its foot. */
const FULLY_GROWN_WITHIN = 0.7;

export const SPROUTED_WGSL = `
fn sproutedWithin(foot: vec3f, reach: f32) -> f32 {
  return 1.0 - smoothstep(reach * ${FULLY_GROWN_WITHIN.toFixed(4)}, reach + 0.01, distance(foot, frame.centre.xyz));
}
`;
