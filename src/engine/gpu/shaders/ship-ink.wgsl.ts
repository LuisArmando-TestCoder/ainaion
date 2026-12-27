/** @central The clues inside the great ship. SHIP_INK says how brightly they glow between the lamps and how high the ship must be before the words for a traveller come out. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { clueInkWgsl } from './clue-ink.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { ABOARD_WGSL } from './ship-interior.wgsl.ts';
import { f } from './wgsl-values.ts';

export const SHIP_INK = { shine: 1.8, comesOut: [4, 16] } as const;

export const shipInkWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${ABOARD_WGSL}
@group(1) @binding(0) var<uniform> aboard: Aboard;
${clueInkWgsl(2)}

struct InkOut {
  @builtin(position) clip: vec4f,
  @location(0) place: vec2f,
  @location(1) phase: f32,
  @location(2) @interpolate(flat) shown: f32,
  @location(3) world: vec3f,
}

@vertex
fn inkVertex(@location(0) at: vec3f, @location(1) place: vec2f, @location(2) phase: f32, @builtin(instance_index) inFlight: u32) -> InkOut {
  let world = aboard.worldFromShip * vec4f(at, 1.0);
  let inside = aboard.clipFromShip * vec4f(at, 1.0);
  let outside = frame.viewProjection * vec4f(world.xyz, 1.0);
  let risen = smoothstep(${f(SHIP_INK.comesOut[0])}, ${f(SHIP_INK.comesOut[1])}, aboard.flight.y);
  let shown = select(1.0, risen, inFlight == 1u) * step(aboard.passage.z, 0.5);
  return InkOut(select(outside, inside, aboard.eye.w > 0.5), place, phase, shown, world.xyz);
}

@fragment
fn inkFragment(in: InkOut) -> @location(0) vec4f {
  let cover = inkCover(in.place) * in.shown;
  if (aboard.eye.w < 0.5 && cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(INK_PAINT * 0.2 + inkShine(frame.camera.w, in.phase) * ${f(SHIP_INK.shine)}, cover);
}
`;
