/** @central The floating book among the caves, lit by its own light alone, with the soft shadow under it and the signs that rise from it while it is open. FLOATING_LOOK holds how they rise. */
import { BOOK_MESH } from '../../mesh/cave/book-mesh.ts';
import { BOOK_SHAPE_WGSL, partWgsl } from './book-shape.wgsl.ts';
import { BOOK_LOOK, BOOK_SURFACE_WGSL } from './book-surface.wgsl.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FLOATING_LOOK = { rises: 1.15, risingSize: 0.085, risingSeconds: 9, shadow: 0.42 } as const;
export const BOOK_RISING = BOOK_MESH.rising;

export const FLOATING_BOOK_WGSL = `
${CAVE_COMMON_WGSL}
fn stageWorld(local: vec3f) -> vec3f {
  return caveWorld(local);
}

fn stageEye() -> vec3f {
  return cave.eye.xyz;
}
${BOOK_SHAPE_WGSL}
${BOOK_SURFACE_WGSL}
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
  let view = normalize(cave.eye.xyz - in.local);
  let faced = normalize(in.normal);
  let n = select(faced, -faced, dot(faced, view) < 0.0);
  let thin = select(0.0, 1.0, in.kind.x == ${partWgsl('leaf')});
  let color = ownLight(bookPaint(in), n, view, vec3f(0.0, 1.0, 0.0), normalize(vec3f(0.35, 0.85, -0.3)), thin);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(color, 1.0);
}

@fragment
fn textFragment(in: TextOut) -> @location(0) vec4f {
  let ink = inkOn(in);
  if (cutAway(in.world) || in.facing <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(${vec3(BOOK_LOOK.ink)} * ink, ink);
}

@vertex
fn risingVertex(@location(0) place: vec4f, @location(1) own: vec2f, @builtin(vertex_index) corner: u32) -> TextOut {
  let square = array(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0))[corner];
  let passed = frame.camera.w / ${f(FLOATING_LOOK.risingSeconds)} + own.y;
  let life = fract(passed);
  let turn = own.y * 61.0 + floor(passed) * 2.4;
  let drift = 0.05 + 0.24 * life;
  let start = spun(vec3f(sin(turn) * 0.3, cos(turn * 1.7) * 0.2, 0.1));
  let centre = book.at.xyz + start + vec3f(sin(turn + life * 3.0) * drift, life * ${f(FLOATING_LOOK.rises)}, cos(turn + life * 2.3) * drift);
  let toEye = normalize(cave.eye.xyz - centre);
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), toEye));
  let size = ${f(FLOATING_LOOK.risingSize)} * mix(0.55, 1.0, life);
  let world = caveWorld(centre + (right * (square.x - 0.5) * own.x + cross(toEye, right) * (square.y - 0.5)) * size);
  let shown = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.55, life) * smoothstep(0.5, 0.95, book.state.x);
  return TextOut(frame.viewProjection * vec4f(world, 1.0), vec2f(mix(place.x, place.z, square.x), mix(place.w, place.y, square.y)), shown, world, 1.0);
}

@fragment
fn risingFragment(in: TextOut) -> @location(0) vec4f {
  let known = textureSample(signs, signSampler, in.place).r - 0.5;
  let soft = max(fwidth(known), 0.02);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let ink = smoothstep(-soft, soft, known) * in.strength;
  return vec4f(vec3f(0.16, 0.5, 1.0) * ink * 1.7, ink * 0.6);
}

@vertex
fn shadowVertex(@location(0) at: vec3f, @location(1) place: vec2f) -> TextOut {
  let world = caveWorld(at);
  return TextOut(frame.viewProjection * vec4f(world, 1.0), place, mix(0.55, 1.0, book.state.x), world, 1.0);
}

@fragment
fn shadowFragment(in: TextOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let off = length(in.place - vec2f(0.5)) * 2.0;
  let dark = smoothstep(1.0, 0.0, off);
  return vec4f(0.0, 0.0, 0.0, dark * dark * ${f(FLOATING_LOOK.shadow)} * in.strength);
}
`;
