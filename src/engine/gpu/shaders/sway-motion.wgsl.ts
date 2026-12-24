/** @central How far a swaying thing moved on the screen since the last frame, carried in the spare channel of the scene's colour so the settle pass can follow it. One means still; the numbers between one and two hold a step across and a step down, finer for small moves. Below one is the mark of the being. */
import { f } from './wgsl-values.ts';

export const SWAY_MOTION = { farthestPixels: 24, steps: 31, parts: 1024 } as const;

const { farthestPixels, steps, parts } = SWAY_MOTION;
const middle = (steps - 1) / 2;

export const MOTION_WGSL = `
fn pixelsMoved(world: vec3f, moved: vec3f) -> vec2f {
  let now = frame.viewProjection * vec4f(world, 1.0);
  let before = frame.viewProjection * vec4f(world - moved, 1.0);
  return (now.xy / max(now.w, 1e-3) - before.xy / max(before.w, 1e-3)) * vec2f(0.5, -0.5) * frame.screen.xy;
}

fn motionMark(pixels: vec2f) -> f32 {
  let share = clamp(pixels / ${f(farthestPixels)}, vec2f(-1.0), vec2f(1.0));
  let step = round(sign(share) * sqrt(abs(share)) * ${f(middle)} + ${f(middle)});
  return 1.0 + (step.x * ${f(steps)} + step.y + 1.0) / ${f(parts)};
}
`;

export const MOTION_READ_WGSL = `
fn markedMotion(mark: f32) -> vec2f {
  let index = round((mark - 1.0) * ${f(parts)}) - 1.0;
  if (index < 0.0) {
    return vec2f(0.0);
  }
  let across = floor(index / ${f(steps)});
  let share = vec2f(across, index - across * ${f(steps)}) / ${f(middle)} - 1.0;
  return share * abs(share) * ${f(farthestPixels)};
}
`;
