/** @central The white room as a side of the world that things can stand in. Its floor fills the depth of the picture, so brea lies on it and what rises from it is hidden until it is out, and its paper is a level grey the eye does not adapt to, marked by a negative alpha. Ink over a window has a mark of its own, for it stands before another world and never becomes paper. The white room pass turns that mark into the room itself once the picture is graded: whatever darkens the grey darkens the room, whatever is lighter than it glows there. Through a window the same side is plain white light. */
import { FRAME } from '../frame-layout.ts';
import { FINISH } from './finish.wgsl.ts';
import { COVER_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';

export const WHITE_SIDE = { paper: FINISH.eyeKey / FINISH.exposure, mark: -1, inkMark: -2, throughWindow: 2.6 } as const;

export const WHITE_FLOOR_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${SCREEN_WGSL}
struct FloorOut {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> FloorOut {
  let ndc = vec2f(clip.x / frame.screen.x * 2.0 - 1.0, 1.0 - clip.y / frame.screen.y * 2.0);
  let toward = normalize(unproject(ndc, 0.002) - frame.camera.xyz);
  let falls = -dot(toward, frame.whiteFloor.xyz);
  let above = dot(frame.camera.xyz, frame.whiteFloor.xyz) - frame.whiteFloor.w;
  let at = frame.viewProjection * vec4f(frame.camera.xyz + toward * max(above, 0.05) / max(falls, 1e-6), 1.0);
  return FloorOut(frame.whitePaper, select(0.0, at.z / at.w, falls > 0.0));
}
`;

export const WHITE_SHOWN_WGSL = `
@group(0) @binding(0) var scene: texture_2d<f32>;
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  return textureLoad(scene, vec2i(clip.xy), 0);
}
`;
