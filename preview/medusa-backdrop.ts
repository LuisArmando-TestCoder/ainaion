import { COVER_WGSL, createFullscreenPass, FRAME, type FullscreenPass, SCENE_FORMAT } from '../src/engine/gpu/index.ts';

const NIGHT_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${COVER_WGSL}
fn scattered(cell: vec3i) -> vec3f {
  var h = (bitcast<u32>(cell.x) * 0x8da6b343u) ^ (bitcast<u32>(cell.y) * 0xd8163841u) ^ (bitcast<u32>(cell.z) * 0xcb1ab31fu);
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return vec3f(f32(h & 0x3ffu), f32((h >> 10u) & 0x3ffu), f32((h >> 20u) & 0x3ffu)) / 1023.0;
}

fn starsAlong(direction: vec3f, scale: f32, share: f32) -> f32 {
  let at = direction * scale;
  let own = scattered(vec3i(floor(at)));
  let away = distance(fract(at), vec3f(0.3) + 0.4 * own);
  return step(own.x, share) * smoothstep(0.16, 0.0, away) * own.z * own.z;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let ndc = clip.xy / frame.screen.xy * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0);
  let far = frame.inverseViewProjection * vec4f(ndc, 0.0001, 1.0);
  let direction = normalize(far.xyz / far.w - frame.camera.xyz);
  let up = normalize(frame.camera.xyz);
  let high = 0.5 + 0.5 * dot(direction, up);
  let deep = mix(vec3f(0.0016, 0.0022, 0.007), vec3f(0.004, 0.009, 0.036), smoothstep(0.2, 0.95, high));
  let stars = starsAlong(direction, 90.0, 0.03) * 0.9 + starsAlong(direction, 170.0, 0.05) * 0.35;
  return vec4f(deep + vec3f(0.5, 0.68, 1.0) * stars, 1.0);
}
`;

export function createBackdrop(device: GPUDevice): FullscreenPass {
  return createFullscreenPass(device, 'night behind', NIGHT_WGSL, SCENE_FORMAT, ['uniform']);
}
