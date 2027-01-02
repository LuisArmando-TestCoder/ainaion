/** @central The golden line around the being. Only the part of it that something hides has one. First the pixels where the finished picture shows that part are marked, whether they were drawn here or seen through a portal, and where something see-through stands in front only the greater part of each small patch counts; then one line is laid around everything marked. A body that fades from its own sight loses the line before it turns into loose dots. A being that is halfway through a portal is one shape with one outline. */
import { FRAME } from '../frame-layout.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { HALO_WGSL, VOID_MARK_WGSL } from './void-figure.wgsl.ts';

export const HALO_MASK = { filledFrom: 0.52, keptFrom: 0.3, goneBelow: 0.6 } as const;

export const VOID_MASK_WGSL = `
${VOID_MARK_WGSL}
@group(0) @binding(0) var picture: texture_2d<f32>;
${COVER_WGSL}
fn voidAt(pixel: vec2i) -> f32 {
  return step(abs(textureLoad(picture, clamp(pixel, vec2i(0), vec2i(textureDimensions(picture)) - vec2i(1)), 0).a), VOID_LINE_BELOW);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let own = voidAt(vec2i(clip.xy));
  var share = 0.0;
  for (var x = -2; x <= 2; x++) {
    for (var y = -2; y <= 2; y++) {
      share += voidAt(vec2i(clip.xy) + vec2i(x, y)) / 25.0;
    }
  }
  return vec4f(step(mix(${HALO_MASK.filledFrom}, ${HALO_MASK.keptFrom}, own), share));
}
`;

export const BLACKEN_WGSL = `
${VOID_MARK_WGSL}
@group(0) @binding(0) var scene: texture_2d<f32>;
${COVER_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  if (textureLoad(scene, vec2i(clip.xy), 0).a >= VOID_MARK_BELOW) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(0.0);
}
`;

export const HALO_LINE_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var mask: texture_2d<f32>;
${COVER_WGSL}
${HALO_WGSL}
fn isVoid(pixel: vec2i) -> bool {
  return textureLoad(mask, clamp(pixel, vec2i(0), vec2i(textureDimensions(mask)) - vec2i(1)), 0).r > 0.5;
}

fn voidAround(pixel: vec2i, pixels: f32) -> f32 {
  var covered = 0.0;
  for (var bearing = 0; bearing < HALO_BEARINGS; bearing++) {
    covered += select(0.0, 1.0, isVoid(pixel + vec2i(round(HALO_OFFSETS[bearing] * pixels))));
  }
  return min(1.0, 2.0 * covered / f32(HALO_BEARINGS));
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let pixel = vec2i(clip.xy);
  if (isVoid(pixel)) {
    return vec4f(0.0);
  }
  let scale = frame.screen.y / HALO_REFERENCE_HEIGHT;
  let shown = smoothstep(${HALO_MASK.goneBelow}, 1.0, min(frame.ownBody.x, frame.ownBody.z));
  let rim = voidAround(pixel, max(1.0, HALO_RIM_PIXELS * scale)) * shown;
  let glow = voidAround(pixel, max(1.0, HALO_GLOW_PIXELS * scale)) * shown;
  let flow = 0.5 + 0.5 * sin((clip.y + 3.0 * sin(clip.x * HALO_FLOW_PER_PIXEL / scale)) * HALO_FLOW_PER_PIXEL / scale - frame.camera.w * HALO_FLOW_PER_SECOND);
  let lava = mix(HALO_EMBER, HALO_GOLD, 0.35 + 0.65 * flow);
  return vec4f(lava * (HALO_RIM_GAIN * rim + glow * HALO_GLOW_GAIN * (1.0 - rim)), rim);
}
`;
