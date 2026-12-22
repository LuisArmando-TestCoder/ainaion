/** @central Soft sun shadows cast by things that are not terrain. The being and the creatures are capsules, so the closest pass of a sun ray to each one is solved exactly; the ruin is a union of boxes and its distance field is ray marched. How closely a ray passes sets how soft the shadow is. */
export const CASTERS = {
  mostGroups: 16,
  mostCapsules: 256,
  mostBlocks: 12,
  sunSoftness: 0.035,
  contactSoftness: 0.012,
  farthest: 40,
  seenWithin: 90,
  marchSteps: 28,
  shortestStride: 0.04,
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

struct CasterBlock {
  centre: vec4f,
  half: vec4f,
}

struct Casters {
  counts: vec4f,
  ruinBounds: vec4f,
  ruinOrigin: vec4f,
  ruinRight: vec4f,
  ruinUp: vec4f,
  ruinForward: vec4f,
  blocks: array<CasterBlock, ${CASTERS.mostBlocks}>,
  groups: array<CasterGroup, ${CASTERS.mostGroups}>,
  capsules: array<CasterCapsule, ${CASTERS.mostCapsules}>,
}
`;

export const CASTER_SHADOW_WGSL = `
fn softened(gap: f32, travelled: f32) -> f32 {
  let width = ${f(CASTERS.contactSoftness)} + travelled * ${f(CASTERS.sunSoftness)};
  return smoothstep(-width, width, gap);
}

fn rayNears(origin: vec3f, direction: vec3f, bounds: vec4f) -> bool {
  let toward = bounds.xyz - origin;
  let along = dot(toward, direction);
  let reach = bounds.w + max(along, 0.0) * ${f(CASTERS.sunSoftness)};
  if (along < -bounds.w || along > ${f(CASTERS.farthest)}) {
    return false;
  }
  let across = toward - direction * along;
  return dot(across, across) < reach * reach;
}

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
  var lit = 1.0;
  for (var g = 0; g < i32(casters.counts.x); g++) {
    let group = casters.groups[g];
    if (!rayNears(origin, direction, group.bounds)) {
      continue;
    }
    let first = i32(group.span.x);
    for (var c = first; c < first + i32(group.span.y); c++) {
      lit = min(lit, capsulePass(origin, direction, casters.capsules[c]));
    }
  }
  return lit;
}

fn ruinDistance(local: vec3f) -> f32 {
  var nearest = 1e6;
  for (var b = 0; b < i32(casters.counts.y); b++) {
    let outside = abs(local - casters.blocks[b].centre.xyz) - casters.blocks[b].half.xyz;
    nearest = min(nearest, length(max(outside, vec3f(0.0))) + min(max(outside.x, max(outside.y, outside.z)), 0.0));
  }
  return nearest;
}

fn ruinShadow(origin: vec3f, direction: vec3f) -> f32 {
  if (!rayNears(origin, direction, casters.ruinBounds)) {
    return 1.0;
  }
  let frame3 = transpose(mat3x3f(casters.ruinRight.xyz, casters.ruinUp.xyz, casters.ruinForward.xyz));
  let start = frame3 * (origin - casters.ruinOrigin.xyz);
  let heading = frame3 * direction;
  var lit = 1.0;
  var travelled = ${f(CASTERS.shortestStride)};
  for (var i = 0; i < ${CASTERS.marchSteps}; i++) {
    let gap = ruinDistance(start + heading * travelled);
    lit = min(lit, softened(gap, travelled));
    if (lit <= 0.0 || travelled > ${f(CASTERS.farthest)}) {
      break;
    }
    travelled += max(gap, ${f(CASTERS.shortestStride)});
  }
  return lit;
}

fn casterShadow(origin: vec3f, sun: vec3f) -> f32 {
  let away = origin - frame.camera.xyz;
  if (dot(away, away) > ${f(CASTERS.seenWithin ** 2)}) {
    return 1.0;
  }
  let lit = bodiesShadow(origin, sun);
  if (lit <= 0.0) {
    return 0.0;
  }
  return lit * ruinShadow(origin, sun);
}

fn sunVisibility(origin: vec3f, sun: vec3f, steps: i32) -> f32 {
  let open = terrainShadow(origin, sun, steps);
  if (open <= 0.0) {
    return 0.0;
  }
  return open * casterShadow(origin, sun);
}
`;
