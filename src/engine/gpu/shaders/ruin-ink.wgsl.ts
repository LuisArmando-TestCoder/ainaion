/** @central The writing on the walls of the ruins: the blue ink of the clues on old stone. It rises from the sea with its wall and takes the light of the day. RUIN_INK says how much it shines of itself by day and by night. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { clueInkWgsl } from './clue-ink.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { sanctuaryFrameWgsl } from './sanctuary-frame.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';

export const RUIN_INK = { shineByDay: 0.8, shineByNight: 0.45, night: [-0.08, 0.06] } as const;

export const ruinInkWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${sanctuaryFrameWgsl(plan)}
${clueInkWgsl(2)}

struct InkOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) place: vec2f,
  @location(2) phase: f32,
  @location(3) normal: vec3f,
}

@vertex
fn inkVertex(@location(0) at: vec3f, @location(1) place: vec2f, @location(2) phase: f32) -> InkOut {
  let world = worldOf(at + vec3f(0.0, lift(), 0.0));
  return InkOut(frame.viewProjection * vec4f(world, 1.0), world, place, phase, worldDirection(vec3f(-at.x, 0.0, -at.z)));
}

@fragment
fn inkFragment(in: InkOut) -> @location(0) vec4f {
  let cover = inkCover(in.place);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let day = smoothstep(${f(RUIN_INK.night[0])}, ${f(RUIN_INK.night[1])}, dot(normalize(in.world), frame.sun.xyz));
  let shine = mix(${f(RUIN_INK.shineByNight)}, ${f(RUIN_INK.shineByDay)}, day);
  return vec4f(drySurface(in.world, normalize(in.normal), INK_PAINT, 1.0) + inkShine(frame.camera.w, in.phase) * shine, cover);
}
`;
