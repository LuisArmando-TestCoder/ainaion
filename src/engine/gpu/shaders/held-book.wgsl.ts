/** @central The book in a hand. It takes the light of the place its bearer stands in and adds its own, so its pages can be read at night too; in the caves, where the sun means nothing, its own light is all it has. HELD_LOOK holds how much it brings along in the open. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { BOOK_SHAPE_WGSL, partWgsl } from './book-shape.wgsl.ts';
import { BOOK_LOOK, BOOK_SURFACE_WGSL } from './book-surface.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const HELD_LOOK = { ownInTheOpen: 0.3, keyFromAbove: 0.8 } as const;

export const heldBookWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${INTERLEAVED_WGSL}
fn stageWorld(local: vec3f) -> vec3f {
  return local;
}

fn stageEye() -> vec3f {
  return frame.camera.xyz;
}
${BOOK_SHAPE_WGSL}
${BOOK_SURFACE_WGSL}
fn isHidden(world: vec3f, clip: vec2f) -> bool {
  return cutAway(world) || interleaved(clip, frame.screen.z % 64.0) >= book.state.y;
}

@vertex
fn bookVertex(@location(0) place: vec3f, @location(1) kind: vec3f, @builtin(instance_index) index: u32) -> BookOut {
  return bookCorner(place, kind, index);
}

@vertex
fn textVertex(@location(0) on: vec2f, @location(1) place: vec2f, @builtin(instance_index) sheet: u32) -> TextOut {
  return textCorner(on, place, sheet);
}

@fragment
fn bookFragment(in: BookOut) -> @location(0) vec4f {
  let view = normalize(frame.camera.xyz - in.world);
  let faced = normalize(in.normal);
  let n = select(faced, -faced, dot(faced, view) < 0.0);
  let up = normalize(in.world);
  let paint = bookPaint(in);
  if (isHidden(in.world, in.clip.xy)) {
    discard;
    return vec4f(0.0);
  }
  let thin = select(0.0, 1.0, in.kind.x == ${partWgsl('leaf')});
  let own = ownLight(paint, n, view, up, normalize(up * ${f(HELD_LOOK.keyFromAbove)} + view), thin);
  let albedo = mix(paint.albedo, ${vec3(BOOK_LOOK.gold)}, paint.metal);
  let lit = litSurface(in.world, n, albedo, paint.shade);
  return vec4f(mix(lit + own * ${f(HELD_LOOK.ownInTheOpen)}, own, book.state.z), 1.0);
}

@fragment
fn textFragment(in: TextOut) -> @location(0) vec4f {
  let ink = inkOn(in);
  if (isHidden(in.world, in.clip.xy) || in.facing <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(${vec3(BOOK_LOOK.ink)} * ink, ink);
}
`;
