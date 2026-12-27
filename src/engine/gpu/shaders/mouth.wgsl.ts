/** @central The round mouth of a wormhole as it is seen. Every pixel follows its own ray: `follow` gives its impact, and from there either the place and direction in which it comes out of the other mouth or how far it is bent on this side, exactly as bentAt in world/wormhole.ts does it. What the ray then meets is looked up in the wide view through the middle where that view reaches, and in the globe around the mouth everywhere else. The being himself is never bent around the mouth: a second one beside the first would look like a mistake. Near the rim a pixel holds a great deal of world, so there it is the mean of several rays, and copies of the world thinner than a pixel (`finestSeen`) are not followed. The hole is cut before the land is drawn and given the depth of what is seen in it afterwards, as with every other portal. */
import { BENDING, RING, WORMHOLE } from '../../world/wormhole.ts';
import { FRAME } from '../frame-layout.ts';
import { defineStruct } from '../struct-layout.ts';

export const MOUTH = defineStruct('Mouth', [
  { name: 'front', type: 'mat4x4f' },
  { name: 'through', type: 'mat4x4f' },
  { name: 'middle', type: 'vec4f' },
  { name: 'exitMiddle', type: 'vec4f' },
  { name: 'entryRight', type: 'vec4f' },
  { name: 'entryUp', type: 'vec4f' },
  { name: 'entryNormal', type: 'vec4f' },
  { name: 'exitRight', type: 'vec4f' },
  { name: 'exitUp', type: 'vec4f' },
  { name: 'exitNormal', type: 'vec4f' },
  { name: 'known', type: 'vec4f' },
  { name: 'ring', type: 'vec4f' },
]);

const f = (value: number): string => value.toFixed(4);

export const MOUTH_WGSL = `
${FRAME.wgsl}
${MOUTH.wgsl}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> mouth: Mouth;
@group(0) @binding(2) var bending: texture_2d<f32>;
@group(1) @binding(0) var farFront: texture_2d<f32>;
@group(1) @binding(1) var farGlobe: texture_cube<f32>;
@group(1) @binding(2) var nearGlobe: texture_cube<f32>;
@group(1) @binding(3) var nearPicture: texture_2d<f32>;
@group(1) @binding(4) var nearDepth: texture_depth_2d;
@group(1) @binding(5) var smoothly: sampler;
@group(2) @binding(0) var sceneColor: texture_2d<f32>;

const ROWS = ${f(BENDING.rows)};
const BENDS_UNTIL = ${f(WORMHOLE.bendsUntil)};
const HOLE_MARK = vec4f(-0.0009765625, 0.0, 0.0, 1.0);
const JUST_BEHIND = 0.9999;
const SEEN_AT = 40.0;
const FAR_OFF = 1e6;
const MOVES_ON_ITS_OWN = 1.6;
const NOBODY_FROM = 0.98;
const HARDLY_TURNED = 0.0002;
const PLAINLY_TURNED = 0.06;
const BEFORE_THE_EYE = 0.06;
const ALL_AROUND = 3.14159265;

var<private> finest: f32 = 0.0;
var<private> ownPixel: vec2f = vec2f(0.0);

struct MouthOut {
  @builtin(position) clip: vec4f,
}

struct Followed {
  isThrough: bool,
  isBent: bool,
  impact: f32,
  rim: f32,
  metres: f32,
  turned: f32,
  start: vec3f,
  toward: vec3f,
}

@vertex
fn mouthVertex(@builtin(vertex_index) vertex: u32) -> MouthOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let offset = mouth.middle.xyz - frame.camera.xyz;
  let away = length(offset);
  let reach = mouth.middle.w * BENDS_UNTIL * 1.02;
  if (away < reach * 1.15 || mouth.ring.y > 0.0) {
    return MouthOut(vec4f(corners[vertex], 0.5, 1.0));
  }
  let ahead = offset / away;
  let across = normalize(cross(ahead, mouth.entryUp.xyz));
  let over = cross(across, ahead);
  let half = corners[vertex] * reach * away / sqrt(away * away - reach * reach);
  let at = frame.viewProjection * vec4f(mouth.middle.xyz + across * half.x + over * half.y, 1.0);
  return MouthOut(vec4f(at.xy, 0.5 * at.w, at.w));
}

fn rayThrough(pixel: vec2f) -> vec3f {
  let ndc = vec2f(pixel.x / frame.screen.x * 2.0 - 1.0, 1.0 - pixel.y / frame.screen.y * 2.0);
  let p = frame.inverseViewProjection * vec4f(ndc, 0.002, 1.0);
  return normalize(p.xyz / p.w - frame.camera.xyz);
}

fn bentBy(impact: f32) -> vec2f {
  let steep = sqrt(abs(1.0 - select(1.0 / (impact * impact), impact * impact, impact < 1.0)));
  let place = clamp(pow(max(steep, 0.0), 1.0 / 3.0) * ROWS - 0.5, 0.0, ROWS - 1.0);
  let row = min(floor(place), ROWS - 2.0);
  let here = textureLoad(bending, vec2i(i32(row), 0), 0).xy;
  let next = textureLoad(bending, vec2i(i32(row) + 1, 0), 0).xy;
  return mix(here, next, place - row);
}

fn glued(v: vec3f) -> vec3f {
  return mouth.exitUp.xyz * dot(v, mouth.entryUp.xyz) + mouth.exitNormal.xyz * dot(v, mouth.entryNormal.xyz) - mouth.exitRight.xyz * dot(v, mouth.entryRight.xyz);
}

fn ringTurn(rim: f32) -> f32 {
  let fromRim = min(abs(log(max(rim, 1e-4))) / ${f(RING.width)}, 1.0);
  return mouth.ring.x * ${f(RING.turnsAtRim)} * pow(max(1.0 - fromRim, 0.0), 3.0);
}

fn follow(ray: vec3f, landAt: f32) -> Followed {
  let radius = mouth.middle.w;
  let reach = mouth.exitMiddle.w;
  let offset = frame.camera.xyz - mouth.middle.xyz;
  let metresAway = length(offset);
  let outward = offset / metresAway;
  let away = max(metresAway / radius, 1.0);
  let falls = -dot(ray, outward);
  let aside = ray + outward * falls;
  let sine = length(aside);
  let across = aside / max(sine, 1e-6);
  let impact = select(away * sine, BENDS_UNTIL, falls <= 0.0);
  let angle = atan2(sine, falls);
  let ballRim = asin(1.0 / away);
  let shownRim = mix(ballRim, ALL_AROUND, mouth.ring.y * mouth.ring.y);
  let rim = tan(0.5 * min(angle, 3.1415)) / tan(0.5 * min(shownRim, 3.1415));
  let isOpening = mouth.ring.y > 0.0;
  if (isOpening && impact >= 1.0 && rim < 1.0) {
    let tangent = metresAway * cos(ballRim);
    let turned = angle + ringTurn(rim);
    let onward = (mouth.through * vec4f(sin(turned) * across - cos(turned) * outward, 0.0)).xyz;
    return Followed(true, true, impact, rim, mix(tangent, BEFORE_THE_EYE, mouth.ring.z), 0.0, (mouth.through * vec4f(frame.camera.xyz + ray * tangent, 1.0)).xyz, normalize(onward));
  }
  if (!isOpening && impact >= BENDS_UNTIL) {
    return Followed(false, false, impact, impact, 0.0, 0.0, frame.camera.xyz, ray);
  }
  let held = select(max(impact, 1.0 + finest), min(impact, 1.0 - finest), impact < 1.0);
  let bend = bentBy(held);
  if (impact < 1.0) {
    let meets = asin(held);
    let place = meets - angle + reach * (${f(WORMHOLE.tunnel)} * tan(meets) + bend.x);
    let share = mouth.known.w;
    let turn = mix(place + meets, angle, share);
    let axis = glued(outward);
    let side = glued(across);
    let surface = max(away * falls - sqrt(max(1.0 - impact * impact, 0.0)), 0.0) * radius;
    let start = mouth.exitMiddle.xyz + radius * (cos(place) * axis + sin(place) * side);
    let straightStart = (mouth.through * vec4f(frame.camera.xyz + ray * surface, 1.0)).xyz;
    let straightOn = (mouth.through * vec4f(sin(angle + ringTurn(rim)) * across - cos(angle + ringTurn(rim)) * outward, 0.0)).xyz;
    return Followed(true, true, impact, min(rim, impact), mix(surface, min(surface, BEFORE_THE_EYE), mouth.ring.z), 0.0, mix(start, straightStart, share), normalize(mix(cos(turn) * axis + sin(turn) * side, straightOn, share)));
  }
  let closest = max(metresAway * falls, 0.0) * (1.0 - mouth.ring.z);
  let passes = max(smoothstep(closest, closest + 3.0 * radius, landAt), mouth.ring.z);
  let pressed = angle - ALL_AROUND + (ALL_AROUND - angle) * (ALL_AROUND - ballRim) / max(ALL_AROUND - shownRim, 1e-3);
  let faces = smoothstep(0.0, ${f(WORMHOLE.facesFully)}, falls);
  let turnedBy = passes * pressed + faces * passes * mouth.known.y * (reach * (1.0 - smoothstep(${f(WORMHOLE.bendsLessFrom)}, BENDS_UNTIL, impact)) * bend.y + ringTurn(rim));
  let turned = angle - turnedBy;
  return Followed(false, turnedBy > HARDLY_TURNED, impact, select(impact, rim, isOpening), max(closest, BEFORE_THE_EYE), turnedBy, frame.camera.xyz + ray * closest, sin(turned) * across - cos(turned) * outward);
}

fn finestSeen(pixel: vec2f, ray: vec3f) -> f32 {
  let away = max(length(frame.camera.xyz - mouth.middle.xyz) / mouth.middle.w, 1.0);
  let wide = length(rayThrough(pixel + vec2f(1.0, 0.0)) - ray) * away;
  let circling = wide * ${f((Math.PI * Math.sqrt(WORMHOLE.flare)) / 4 / WORMHOLE.mostTurnPerPixel)};
  let slanting = pow(max(wide * ${f(WORMHOLE.tunnel / Math.sqrt(8) / WORMHOLE.mostTurnPerPixel)}, 0.0), 2.0 / 3.0);
  return min(0.5, circling + slanting);
}

fn metAlong(start: vec3f, toward: vec3f, middle: vec3f, up: vec3f) -> vec3f {
  let falls = -dot(toward, up);
  let above = dot(start - middle, up) + ${f(WORMHOLE.middleAbove)};
  let metres = select(SEEN_AT, clamp(above / max(falls, 1e-4), 0.3, SEEN_AT), falls > 1e-4);
  return start + toward * metres;
}

fn inGlobe(globe: texture_cube<f32>, at: vec3f, middle: vec3f) -> vec4f {
  return textureSampleLevel(globe, smoothly, normalize(at - middle) * vec3f(1.0, 1.0, -1.0), 0.0);
}

fn insideBy(uv: vec2f) -> f32 {
  let edge = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  return smoothstep(0.0, 0.05, edge);
}

fn mistBeyond(toward: vec3f) -> vec4f {
  let sky = textureSampleLevel(farFront, smoothly, vec2f(0.2, 0.15), 0.0) + textureSampleLevel(farFront, smoothly, vec2f(0.8, 0.15), 0.0);
  let land = textureSampleLevel(farFront, smoothly, vec2f(0.2, 0.85), 0.0) + textureSampleLevel(farFront, smoothly, vec2f(0.8, 0.85), 0.0);
  return 0.5 * mix(land, sky, smoothstep(-0.2, 0.2, dot(toward, mouth.exitUp.xyz)));
}

fn seenBeyond(seen: Followed) -> vec4f {
  let at = metAlong(seen.start, seen.toward, mouth.exitMiddle.xyz, mouth.exitUp.xyz);
  let shown = mouth.front * vec4f(at, 1.0);
  let uv = shown.xy / max(shown.w, 1e-3) * vec2f(0.5, -0.5) + 0.5;
  let globe = inGlobe(farGlobe, at, mouth.exitMiddle.xyz);
  let front = textureSampleLevel(farFront, smoothly, clamp(uv, vec2f(0.002), vec2f(0.998)), 0.0);
  let share = select(0.0, mix(insideBy(uv), 1.0, mouth.ring.z * f32(all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0)))), shown.w > 0.05);
  if (mouth.known.x >= 1.0) {
    return mix(globe, front, share);
  }
  return mix(mix(mistBeyond(seen.toward), globe, mouth.known.x), front, share);
}

fn isBeingsOwn(pixel: vec2f) -> bool {
  return textureLoad(nearPicture, vec2i(pixel), 0).a < NOBODY_FROM;
}

fn seenAround(seen: Followed) -> vec4f {
  let at = metAlong(seen.start, seen.toward, mouth.middle.xyz, mouth.entryUp.xyz);
  let shown = frame.viewProjection * vec4f(at, 1.0);
  let uv = shown.xy / max(shown.w, 1e-3) * vec2f(0.5, -0.5) + 0.5;
  let inside = clamp(uv, vec2f(0.0), vec2f(1.0));
  let size = vec2f(textureDimensions(nearDepth));
  let depth = textureLoad(nearDepth, vec2i(min(inside * size, size - 1.0)), 0);
  let back = frame.viewProjection * vec4f(mouth.middle.xyz, 1.0);
  let straight = normalize(at - frame.camera.xyz);
  let offset = frame.camera.xyz - mouth.middle.xyz;
  let clears = length(cross(straight, offset)) / mouth.middle.w;
  let isBehind = depth <= back.z / max((back.w - mouth.middle.w) * (1.0 - mouth.ring.z), 1e-3);
  let share = select(0.0, insideBy(uv) * smoothstep(1.0, 1.06, clears), shown.w > 0.05 && isBehind);
  let picture = textureSampleLevel(nearPicture, smoothly, inside, 0.0);
  let own = textureLoad(nearPicture, vec2i(ownPixel), 0);
  let globe = mix(own, inGlobe(nearGlobe, at, mouth.middle.xyz), smoothstep(HARDLY_TURNED, PLAINLY_TURNED, seen.turned));
  if (picture.a < NOBODY_FROM) {
    return mix(own, globe, mouth.known.y);
  }
  return mix(mix(picture, globe, mouth.known.y), picture, share);
}

fn colourOf(ray: vec3f, landAt: f32) -> vec4f {
  let seen = follow(ray, landAt);
  if (seen.isThrough) {
    return seenBeyond(seen);
  }
  return seenAround(seen);
}

fn depthAt(metres: f32, ray: vec3f) -> f32 {
  let at = frame.viewProjection * vec4f(frame.camera.xyz + ray * metres, 1.0);
  return clamp(at.z / max(at.w, 1e-4), 0.0, 1.0);
}

struct Hole {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@fragment
fn mouthHole(in: MouthOut) -> Hole {
  let ray = rayThrough(in.clip.xy);
  let seen = follow(ray, FAR_OFF);
  if (!seen.isThrough || seen.impact >= 1.0) {
    discard;
    return Hole(vec4f(0.0), 0.0);
  }
  return Hole(HOLE_MARK, depthAt(seen.metres, ray));
}

@fragment
fn mouthDepth(in: MouthOut) -> @builtin(frag_depth) f32 {
  let ray = rayThrough(in.clip.xy);
  let seen = follow(ray, FAR_OFF);
  if (!seen.isThrough || seen.impact >= 1.0 || textureLoad(sceneColor, vec2i(in.clip.xy), 0).r >= 0.0) {
    discard;
    return 0.0;
  }
  return depthAt(seen.metres + SEEN_AT * mouth.known.z, ray) * JUST_BEHIND;
}

fn metresToLand(pixel: vec2f, ray: vec3f) -> f32 {
  let depth = textureLoad(nearDepth, vec2i(pixel), 0);
  let ndc = vec2f(pixel.x / frame.screen.x * 2.0 - 1.0, 1.0 - pixel.y / frame.screen.y * 2.0);
  let p = frame.inverseViewProjection * vec4f(ndc, max(depth, 1e-5), 1.0);
  return select(FAR_OFF, dot(p.xyz / p.w - frame.camera.xyz, ray), depth > 0.0);
}

struct Shown {
  @location(0) color: vec4f,
  @builtin(frag_depth) depth: f32,
}

@fragment
fn mouthFragment(in: MouthOut) -> Shown {
  let ray = rayThrough(in.clip.xy);
  let landAt = metresToLand(in.clip.xy, ray);
  finest = finestSeen(in.clip.xy, ray);
  ownPixel = in.clip.xy;
  let seen = follow(ray, landAt);
  if (!seen.isBent || (!seen.isThrough && isBeingsOwn(ownPixel))) {
    discard;
    return Shown(vec4f(0.0), 0.0);
  }
  var colour = vec4f(0.0);
  if (abs(seen.rim - 1.0) > 0.25) {
    colour = colourOf(ray, landAt);
  } else {
    let beside = array<vec2f, 4>(vec2f(0.125, 0.375), vec2f(0.375, -0.125), vec2f(-0.125, -0.375), vec2f(-0.375, 0.125));
    var weight = 0.0;
    for (var each = 0; each < 4; each++) {
      let one = colourOf(rayThrough(in.clip.xy + beside[each]), landAt);
      let share = 1.0 / (1.0 + max(one.r, max(one.g, one.b)));
      colour += one * share;
      weight += share;
    }
    colour /= weight;
  }
  let mark = select(min(colour.a, 1.0), mix(1.0, MOVES_ON_ITS_OWN, max(1.0 - smoothstep(1.2, BENDS_UNTIL, seen.impact), mouth.ring.z)), colour.a > 0.98);
  return Shown(vec4f(max(colour.rgb, vec3f(0.0)), mark), depthAt(seen.metres, ray));
}
`;
