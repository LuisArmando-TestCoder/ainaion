/** @central Soft sun shadows cast by things that are not terrain. The being and the creatures are capsules, so the closest pass of a sun ray to each one is solved exactly; a sanctuary is a small volume of shade in its own frame, stone and leaves apart, that a sun ray is marched through; the meadow trees are a picture of their depth seen from the sun, in tree-shade.wgsl.ts. How closely a ray passes sets how soft the shadow is. A body wider than `largeFrom` throws its shadow farther and is looked for from farther away, and what is part of it starts its own ray `largeShadowStartsAt` metres out, so it shades itself without its own capsules swallowing it; `smallShadowStartsAt` does the same for the little giant. The staff glider is the one flat caster: a sun ray is met with the plane of each wing, and its distance from the wing's three fans sets the edge, so the shadow has the wings' shape and softens as they climb. Bodies move every frame, so anything that stores a shadow may only include STANDING_SHADOW_WGSL. */
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import { SHADE_VOLUME } from '../../mesh/sanctuary/model.ts';
import { FANS_A_SIDE, GLIDER } from '../../world/glider.ts';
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
  sailSoftness: 0.02,
  sailFarthest: 150,
  sailSeenWithin: 260,
  sailStartsAt: 0.3,
  sailDarkest: 0.9,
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

struct SailFan {
  seat: vec4f,
  spans: vec4f,
}

struct Sail {
  turn: vec4f,
  at: vec4f,
  look: vec4f,
  fans: array<SailFan, ${FANS_A_SIDE}>,
}

struct Casters {
  counts: vec4f,
  shades: array<Shade, ${CASTERS.sanctuaries}>,
  groups: array<CasterGroup, ${CASTERS.mostGroups}>,
  capsules: array<CasterCapsule, ${CASTERS.mostCapsules}>,
  sail: Sail,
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
var<private> smallShadowStartsAt: f32 = 0.0;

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

${TURNED_BY_WGSL}
fn intoSail(v: vec3f) -> vec3f {
  return turnedBy(vec4f(-casters.sail.turn.xyz, casters.sail.turn.w), v);
}

fn fanGap(p: vec2f, fan: SailFan) -> f32 {
  let v = p - fan.seat.xy;
  let q = vec2f(dot(v, vec2f(-fan.seat.w, fan.seat.z)), dot(v, fan.seat.zw));
  let away = length(q);
  let reach = fan.spans.z + fan.spans.w * q.x / max(away, 0.1);
  let half = vec2f(abs(q.x), q.y);
  let edge = length(half - fan.spans.xy * clamp(dot(half, fan.spans.xy), 0.0, reach));
  return max(away - reach, edge * sign(fan.spans.y * half.x - fan.spans.x * half.y));
}

fn wingGap(p: vec2f) -> f32 {
  let staff = max(abs(p.x) - ${f(GLIDER.casing)}, abs(p.y) - ${f(GLIDER.head)});
  return min(min(staff, fanGap(p, casters.sail.fans[0])), min(fanGap(p, casters.sail.fans[1]), fanGap(p, casters.sail.fans[2])));
}

fn sailShadow(origin: vec3f, direction: vec3f, away: f32) -> f32 {
  let at = casters.sail.at;
  if (at.w <= 0.0) {
    return 1.0;
  }
  let look = casters.sail.look;
  if (away > ${f(CASTERS.sailSeenWithin)} || !rayNears(origin, direction, vec4f(at.xyz, look.x), ${f(CASTERS.sailFarthest)})) {
    return 1.0;
  }
  let start = intoSail(origin - at.xyz);
  let heading = intoSail(direction);
  var covered = 0.0;
  for (var side = -1.0; side < 2.0; side += 2.0) {
    let facing = normalize(vec3f(-look.y * side, 1.0, 0.0));
    let toward = dot(heading, facing);
    let travelled = -dot(start, facing) / select(toward, 1e-4, abs(toward) < 1e-4);
    if (travelled < ${f(CASTERS.sailStartsAt)}) {
      continue;
    }
    let hit = start + heading * travelled;
    let gap = wingGap(vec2f(hit.x * side, hit.z)) * max(abs(toward), 0.2);
    let width = ${f(CASTERS.contactSoftness)} + travelled * ${f(CASTERS.sailSoftness)};
    covered += 1.0 - smoothstep(-width, width, gap);
  }
  return 1.0 - min(covered, 1.0) * at.w * ${f(CASTERS.sailDarkest)};
}

fn bodiesShadow(origin: vec3f, direction: vec3f) -> f32 {
  let away = distance(origin, frame.camera.xyz);
  var lit = 1.0;
  for (var g = 0; g < min(i32(casters.counts.x), ${CASTERS.mostGroups}); g++) {
    let group = casters.groups[g];
    if (away > group.span.w || !rayNears(origin, direction, group.bounds, group.span.z)) {
      continue;
    }
    let start = origin + direction * select(smallShadowStartsAt, largeShadowStartsAt, group.bounds.w > ${f(CASTERS.largeFrom)});
    let first = i32(group.span.x);
    for (var c = first; c < first + min(i32(group.span.y), ${CASTERS.mostCapsules}); c++) {
      lit = min(lit, capsulePass(start, direction, casters.capsules[c]));
    }
  }
  return min(lit, sailShadow(origin, direction, away));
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
  let middle = shade.up.xyz * (SEA_RADIUS + max(shade.up.w, 0.0) + ${f(V.high * V.cell / 2)});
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

export const STANDING_ONLY_WGSL = STANDING_WGSL;

export const STANDING_SHADOW_WGSL = `${NEARNESS_WGSL}${STANDING_WGSL}`;
