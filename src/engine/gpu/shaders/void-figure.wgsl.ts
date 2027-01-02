import { haloBearings, HIDDEN_BODY, hidingPatch, VOID_FIGURE as LOOK } from '../../world/void-figure.ts';

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export const VOID_MARK_WGSL = `
const VOID_MARK = ${f(LOOK.mark)};
const VOID_MARK_BELOW = ${f(LOOK.markBelow)};
const VOID_LINE_BELOW = ${f(LOOK.lineBelow)};
const BODY_MARK = ${f(LOOK.bodyMark)};

fn paintsOver(mark: f32) -> f32 {
  return smoothstep(BODY_MARK, VOID_MARK_BELOW, abs(mark));
}
`;

const PATCH = hidingPatch();

export const HIDDEN_BODY_WGSL = `
const HIDING_PATCH = array<vec2f, ${PATCH.length}>(${PATCH.map(([x, y]) => `vec2f(${f(x)}, ${f(y)})`).join(', ')});

fn beforeTheBody(world: vec3f) -> vec3f {
  let toEye = frame.camera.xyz - world;
  let metres = length(toEye);
  return world + toEye / max(metres, 1e-4) * min(${f(HIDDEN_BODY.metresBefore)}, 0.5 * metres);
}

fn isCoveredAt(pixel: vec2f, depth: f32) -> bool {
  let scale = max(1.0, frame.screen.y / ${f(LOOK.referenceHeight)});
  var covered = 0.0;
  for (var tap = 0; tap < ${PATCH.length}; tap++) {
    let at = clamp(pixel + HIDING_PATCH[tap] * scale, vec2f(0.0), frame.screen.xy - 1.0);
    covered += select(0.0, ${f(1 / PATCH.length)}, textureLoad(sceneDepth, vec2i(at), 0) > depth);
  }
  return covered >= ${f(HIDDEN_BODY.covers)};
}
`;

export const HALO_WGSL = `
const HALO_BEARINGS = ${LOOK.bearings};
const HALO_OFFSETS = array<vec2f, ${LOOK.bearings}>(${haloBearings()
  .map(([x, y]) => `vec2f(${f(x)}, ${f(y)})`)
  .join(', ')});
const HALO_REFERENCE_HEIGHT = ${f(LOOK.referenceHeight)};
const HALO_RIM_PIXELS = ${f(LOOK.rimPixels)};
const HALO_GLOW_PIXELS = ${f(LOOK.glowPixels)};
const HALO_GOLD = ${rgb(LOOK.gold)};
const HALO_EMBER = ${rgb(LOOK.ember)};
const HALO_RIM_GAIN = ${f(LOOK.rimGain)};
const HALO_GLOW_GAIN = ${f(LOOK.glowGain)};
const HALO_FLOW_PER_PIXEL = ${f(LOOK.flowPerPixel)};
const HALO_FLOW_PER_SECOND = ${f(LOOK.flowPerSecond)};
`;
