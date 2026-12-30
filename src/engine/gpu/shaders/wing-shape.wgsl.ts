/** @central How every butterfly of every world is built and flies, by day, by night, in the rays of the sun and in the far caves. `wingsToward` turns the body the way it moves, `wingBeat` is how many beats it has made, `onWings` carries a corner of the baked beat (mesh/motions/wings.ts) into the frame of the body, and `wingVein` draws the veins. The outline is a fore wing and a hind wing as two leaning ovals: `insideWing` is above zero inside the wing and grows toward its middle. What differs between butterflies is where they live, their colours and their size, and that stays in their own files. */
import { WING_CORNERS } from '../../mesh/motions/wings.ts';
import { f } from './wgsl-values.ts';

export const WING_SHAPE_WGSL = `
fn insideOval(at: vec2f, centre: vec2f, lean: vec2f, reach: vec2f) -> f32 {
  let off = at - centre;
  return 1.0 - length(vec2f(dot(off, lean), dot(off, vec2f(-lean.y, lean.x))) / reach);
}

fn insideWing(wing: vec2f) -> f32 {
  let fore = insideOval(wing, vec2f(0.36, 0.5), vec2f(0.5, 0.866), vec2f(0.58, 0.36));
  let hind = insideOval(wing, vec2f(-0.42, 0.36), vec2f(-0.6, 0.8), vec2f(0.46, 0.36));
  return max(fore, hind);
}
`;

export const WING_CORNERS_WGSL = `
const CORNERS = array<vec2f, ${WING_CORNERS.length}>(${WING_CORNERS.map((corner) => `vec2f(${corner.map(f).join(', ')})`).join(', ')});
`;

export const WING_FLIGHT_WGSL = `
struct Wings {
  ahead: vec3f,
  aside: vec3f,
  over: vec3f,
}

fn wingsToward(motion: vec3f, up: vec3f) -> Wings {
  let ahead = normalize(motion);
  let aside = normalize(cross(ahead, up));
  return Wings(ahead, aside, cross(aside, ahead));
}

fn wingBeat(seconds: f32, pace: f32, own: f32, startsApart: f32) -> f32 {
  return seconds * pace * (0.8 + 0.4 * own) + own * startsApart;
}

fn onWings(wings: Wings, place: vec3f) -> vec3f {
  return wings.aside * place.x + wings.over * place.y + wings.ahead * place.z;
}

fn wingVein(wing: vec2f, veins: f32, thin: f32, wide: f32) -> f32 {
  return smoothstep(thin, wide, abs(fract(atan2(wing.x, wing.y + 0.05) * veins) - 0.5));
}
`;
