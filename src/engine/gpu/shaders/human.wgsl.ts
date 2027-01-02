/** @central A human being in the colours of its own skin and clothes, or in the colour by which others know it, lit by person-light.wgsl.ts. One run of bones per copy lets it stand on both sides of a portal and lets others stand beside it, and brea clings to it while it rises. People far away have no bones: `farVertex` reads their steps from the sheet of the players, and they are lit by the same `humanFragment`. A copy with bones has only its first two lines in its row. */
import { bakedMotionWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { coatWgsl } from './coat.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { PERSON_LIGHT_WGSL } from './person-light.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const HUMAN_COPIES = 14;
export const HUMAN_ROWS = HUMAN_COPIES + 16;
export const HUMAN_LOOK = { tallest: 1.9 } as const;

export function humanWgsl(plan: PlanetPlan, boneCount: number): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${PERSON_LIGHT_WGSL}
${figureSkinWgsl(boneCount, HUMAN_COPIES)}
${INTERLEAVED_WGSL}
${coatWgsl(HUMAN_LOOK.tallest)}

${bakedMotionWgsl(3)}
struct Copy {
  clip: vec4f,
  look: vec4f,
  place: vec4f,
  ahead: vec4f,
}

struct People {
  steps: Motion,
  copies: array<Copy, ${HUMAN_ROWS}>,
}

@group(1) @binding(1) var<uniform> people: People;

struct HumanOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) rest: vec3f,
  @location(4) @interpolate(flat) which: u32,
}


@vertex
fn humanVertex(in: VertexIn, @builtin(instance_index) which: u32) -> HumanOut {
  let skin = skinnedAs(in, which);
  return HumanOut(frame.viewProjection * vec4f(skin.world, 1.0), skin.world, skin.normal, albedoOf(in.color), in.position, which);
}

@vertex
fn farVertex(@builtin(vertex_index) corner: u32, @location(0) rest: vec3f, @location(2) color: vec4f, @builtin(instance_index) which: u32) -> HumanOut {
  let copy = people.copies[which];
  let up = normalize(copy.place.xyz);
  let stands = mat3x3f(cross(up, copy.ahead.xyz), up, copy.ahead.xyz);
  let moved = movedCorner(people.steps, corner, copy.look.y, copy.look.z);
  let world = copy.place.xyz + stands * moved.place;
  return HumanOut(frame.viewProjection * vec4f(world, 1.0), world, stands * moved.normal, albedoOf(color), rest, which);
}

@fragment
fn humanFragment(in: HumanOut) -> @location(0) vec4f {
  let copy = people.copies[in.which];
  if (dot(in.world, copy.clip.xyz) + copy.clip.w < 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  return vec4f(personLit(in.world, normalize(in.normal), inOwnColour(in.color, copy.look.w), interleaved(in.clip.xy, 0.0)) * (1.0 - coatOver(in.rest, copy.look.x)), 1.0);
}
`;
}
