/** @central Soft sun shadows cast by things that are not terrain. The being and the creatures are capsules, so the closest pass of a sun ray to each one is solved exactly; a sanctuary is a small volume of shade in its own frame, stone and leaves apart, that a sun ray is marched through; the meadow trees are a picture of their depth seen from the sun, in tree-shade.wgsl.ts. How closely a ray passes sets how soft the shadow is. A body wider than `largeFrom` throws its shadow farther and is looked for from farther away, and what is part of it starts its own ray `largeShadowStartsAt` metres out, so it shades itself without its own capsules swallowing it. Bodies move every frame, so anything that stores a shadow may only include STANDING_SHADOW_WGSL. */
import { SHADE_VOLUME } from '../../mesh/sanctuary/model.ts';
import { TREE_SHADE_WGSL } from './tree-shade.wgsl.ts';

export const CASTERS = {
  mostGroups: 16,
  mostCapsules: 256,
  sanctuaries: 2,
  sunSoftness: 0.035,
  contactSoftness: 0.012,
  farthest: 40,
  seenWithin: 90,
  largeFrom: 12,
  largeFarthest: 170,
  largeSeenWithin: 420,
  shadeSteps: 30,
  shadeStride: 0.32,
  shadeStrideGrows: 1.085,
  shadeStartsAt: 0.7,
  shadeBounds: 72,
  shadeReaches: 24,
  shadeSeenWithin: 170,
  stonePerMetre: 3.4,
  leavesPerMetre: 0.75,
} as const;

const f = (value: number): string => value.toFixed(4);

export const CASTER_STRUCT_WGSL = `
struct CasterCapsule {
  tail: vec4f,
  tip: vec4f,
}

struct CasterGroup {
  bounds: vec4f,
  span: vec4f,
}

struct Shade {
  up: vec4f,
  east: vec4f,
  north: vec4f,
}

struct Casters {
  counts: vec4f,
  shades: array<Shade, ${CASTERS.sanctuaries}>,
  groups: array<CasterGroup, ${CASTERS.mostGroups}>,
  capsules: array<CasterCapsule, ${CASTERS.mostCapsules}>,
}
`;

const NEARNESS_WGSL = `
fn softened(gap: f32, travelled: f32) -> f32 {
  let width = ${f(CASTERS.contactSoftness)} + travelled * ${f(CASTERS.sunSoftness)};
  return smoothstep(-width, width, gap);
}

fn rayNears(origin: vec3f, direction: vec3f, bounds: vec4f, farthest: f32) -> bool {
  let toward = bounds.xyz - origin;
  let along = dot(toward, direction);
  let reach = bounds.w + max(along, 0.0) * ${f(CASTERS.sunSoftness)};
  if (along < -bounds.w || along > farthest) {
    return false;
  }
  let across = toward - direction * along;
  return dot(across, across) < reach * reach;
}

`;

const BODIES_WGSL = `
var<private> largeShadowStartsAt: f32 = 0.0;

fn capsulePass(origin: vec3f, direction: vec3f, capsule: CasterCapsule) -> f32 {
  let axis = capsule.tip.xyz - capsule.tail.xyz;
  let offset = origin - capsule.tail.xyz;
  let axisSquared = max(dot(axis, axis), 1e-8);
  let lean = dot(axis, direction);
  let onAxis = dot(axis, offset);
  let onRay = dot(direction, offset);
  let spread = max(axisSquared - lean * lean, 1e-8);
  var share = clamp((onAxis - lean * onRay) / spread, 0.0, 1.0);
  let travelled = max(share * lean - onRay, 0.0);
  share = clamp((onAxis + travelled * lean) / axisSquared, 0.0, 1.0);
  let gap = length(offset + direction * travelled - axis * share) - mix(capsule.tail.w, capsule.tip.w, share);
  return softened(gap, travelled);
}

fn bodiesShadow(origin: vec3f, direction: vec3f) -> f32 {
  let away = distance(origin, frame.camera.xyz);
  var lit = 1.0;
  for (var g = 0; g < i32(casters.counts.x); g++) {
    let group = casters.groups[g];
    if (away > group.span.w || !rayNears(origin, direction, group.bounds, group.span.z)) {
      continue;
    }
    let start = origin + direction * select(0.0, largeShadowStartsAt, group.bounds.w > ${f(CASTERS.largeFrom)});
    let first = i32(group.span.x);
    for (var c = first; c < first + i32(group.span.y); c++) {
      lit = min(lit, capsulePass(start, direction, casters.capsules[c]));
    }
  }
  return lit;
}
`;

const V = SHADE_VOLUME;
const STANDING_WGSL = `
fn inSanctuary(shade: Shade, p: vec3f) -> vec3f {
  let spread = SEA_RADIUS / dot(p, shade.up.xyz);
  return vec3f(dot(p, shade.east.xyz) * spread, length(p) - SEA_RADIUS - shade.up.w, dot(p, shade.north.xyz) * spread);
}

fn shadeThrough(slot: i32, origin: vec3f, direction: vec3f) -> f32 {
  let shade = casters.shades[slot];
  let middle = shade.up.xyz * (SEA_RADIUS + ${f(V.high * V.cell / 2)});
  if (shade.north.w == 0.0 || distance(origin, middle) > ${f(CASTERS.shadeBounds + CASTERS.shadeReaches)}) {
    return 1.0;
  }
  let start = inSanctuary(shade, origin);
  let heading = inSanctuary(shade, origin + direction * 4.0) * 0.25 - start * 0.25;
  var travelled = ${f(CASTERS.shadeStartsAt)};
  var stride = ${f(CASTERS.shadeStride)};
  var thickness = 0.0;
  for (var i = 0; i < ${CASTERS.shadeSteps}; i++) {
    let p = start + heading * travelled;
    let at = vec3f(p.x / ${f(V.across * V.cell)} + 0.5, (p.y - ${f(V.lowest)}) / ${f(V.high * V.cell)}, p.z / ${f(V.across * V.cell)} + 0.5);
    if (at.y > 1.0 || thickness > 5.0) {
      break;
    }
    if (all(at > vec3f(0.0)) && all(at < vec3f(1.0))) {
      let held = textureSampleLevel(shadeVolume, lutSampler, vec3f(at.xy, (at.z + f32(slot)) / ${f(CASTERS.sanctuaries)}), 0.0).rg;
      thickness += stride * (held.r * ${f(CASTERS.stonePerMetre)} + held.g * ${f(CASTERS.leavesPerMetre)} * (1.0 - shade.east.w));
    }
    travelled += stride;
    stride *= ${f(CASTERS.shadeStrideGrows)};
  }
  return exp(-thickness);
}

fn sanctuaryShadow(origin: vec3f, direction: vec3f) -> f32 {
  if (distance(origin, frame.camera.xyz) > ${f(CASTERS.shadeSeenWithin)}) {
    return 1.0;
  }
  return shadeThrough(0, origin, direction) * shadeThrough(1, origin, direction);
}

fn groundVisibility(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  let open = terrainShadow(origin, sun, steps);
  if (open <= 0.0) {
    return 0.0;
  }
  return open * sanctuaryShadow(origin, sun);
}

${TREE_SHADE_WGSL}
fn standingVisibility(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  let leaves = treeShade(origin);
  if (leaves <= 0.0) {
    return 0.0;
  }
  return leaves * groundVisibility(origin, sun, steps);
}
`;

export const BODY_SHADOW_WGSL = `${NEARNESS_WGSL}${BODIES_WGSL}`;

export const STANDING_SHADOW_WGSL = `${NEARNESS_WGSL}${STANDING_WGSL}`;

export const CASTER_SHADOW_WGSL = `
${NEARNESS_WGSL}
${BODIES_WGSL}
${STANDING_WGSL}
fn sunVisibility(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  let standing = standingVisibility(origin, sun, steps);
  if (standing <= 0.0) {
    return 0.0;
  }
  return standing * bodiesShadow(origin, sun);
}
`;
