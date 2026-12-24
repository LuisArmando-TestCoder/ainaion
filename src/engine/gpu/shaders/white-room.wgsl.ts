/** @central How the white room looks. The endless floor is drawn by meeting each ray with a plane under the being, so it needs no mesh; its lines are fixed to the ground the being has walked, stay finer than a pixel, and fade into the haze before they could flicker. The being is painted from a mask of where it stands, black with its golden line: before there is a world from its own mask, and while the room opens from the one the halo left. A turned tile is a hole through which the finished world shows. */
import { WHITE_ROOM_LOOK, WHITE_ROOM_WGSL } from '../../world/white-room.ts';
import { defineStruct } from '../struct-layout.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { HALO_WGSL } from './void-figure.wgsl.ts';
import { vec3 } from './wgsl-values.ts';

export const MOST_ROOM_SHADOWS = 8;
const SHADOWS = Array.from({ length: MOST_ROOM_SHADOWS }, (_, index) => `shadow${index}`);

export const ROOM = defineStruct('Room', [
  { name: 'viewProjection', type: 'mat4x4f' },
  { name: 'inverseViewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'feet', type: 'vec4f' },
  { name: 'right', type: 'vec4f' },
  { name: 'up', type: 'vec4f' },
  { name: 'ahead', type: 'vec4f' },
  { name: 'walked', type: 'vec4f' },
  { name: 'screen', type: 'vec4f' },
  ...SHADOWS.map((name) => ({ name, type: 'vec4f' as const })),
]);

const ROOM_WGSL = `
${ROOM.wgsl}
@group(0) @binding(0) var<uniform> room: Room;

fn inRoom(direction: vec3f) -> vec3f {
  return vec3f(dot(direction, room.right.xyz), dot(direction, room.up.xyz), dot(direction, room.ahead.xyz));
}

fn ownOf(cell: vec3f) -> f32 {
  let folded = fract(cell * vec3f(0.1031, 0.1030, 0.0973) + 0.37);
  let mixed = folded + dot(folded, folded.yxz + 33.33);
  return fract((mixed.x + mixed.y) * mixed.z);
}
`;

export const WHITE_ROOM_BOX_WGSL = `
${ROOM_WGSL}
${COVER_WGSL}
${HALO_WGSL}
${WHITE_ROOM_WGSL}
@group(0) @binding(1) var being: texture_2d<f32>;

const PAPER = ${vec3(WHITE_ROOM_LOOK.paper)};
const HAZE = ${vec3(WHITE_ROOM_LOOK.haze)};
const ZENITH = ${vec3(WHITE_ROOM_LOOK.zenith)};
const LINE_INK = ${vec3(WHITE_ROOM_LOOK.line)};
const GLOW = ${vec3(WHITE_ROOM_LOOK.glow)};
const FARTHEST_SEEN = 4000.0;

fn rayThrough(pixel: vec2f) -> vec3f {
  let ndc = vec2f(pixel.x / room.screen.x * 2.0 - 1.0, 1.0 - pixel.y / room.screen.y * 2.0);
  let far = room.inverseViewProjection * vec4f(ndc, 0.002, 1.0);
  return normalize(inRoom(far.xyz / far.w - room.camera.xyz));
}

fn onFloor(eye: vec3f, toward: vec3f) -> vec2f {
  return eye.xz + toward.xz * min(FARTHEST_SEEN, eye.y / max(-toward.y, 1e-5));
}

fn inkOf(uv: vec2f, pixel: vec2f) -> f32 {
  let drawn = min(vec2f(LINE / TILE), HAIR * pixel);
  let away = 0.5 - abs(fract(uv) - 0.5);
  let line = max(vec2f(0.0), 1.0 - away / pixel) * drawn / pixel;
  let ink = mix(line, drawn, smoothstep(vec2f(0.2), vec2f(0.5), pixel));
  return mix(ink.x, 1.0, ink.y);
}

fn maskAt(pixel: vec2f) -> f32 {
  let size = vec2i(textureDimensions(being));
  let at = vec2i(floor(pixel));
  return select(0.0, textureLoad(being, clamp(at, vec2i(0), size - vec2i(1)), 0).r, size.x > 1 && all(at >= vec2i(0)) && all(at < size));
}

fn beingAround(pixel: vec2f, pixels: f32) -> f32 {
  var covered = 0.0;
  for (var bearing = 0; bearing < HALO_BEARINGS; bearing++) {
    covered += maskAt(pixel + round(HALO_OFFSETS[bearing] * pixels));
  }
  return min(1.0, 2.0 * covered / f32(HALO_BEARINGS));
}

fn shadedBy(floorAt: vec3f, ball: vec4f) -> f32 {
  let away = ball.xyz - floorAt;
  let metres = max(length(away), 0.02);
  return 1.0 - 0.75 * clamp(max(away.y, 0.0) / metres * ball.w * ball.w / (metres * metres), 0.0, 1.0);
}

fn painted(paper: vec3f, pixel: vec2f, shown: f32) -> vec3f {
  let grown = room.screen.y / HALO_REFERENCE_HEIGHT;
  let rim = beingAround(pixel, max(1.0, HALO_RIM_PIXELS * grown));
  let glow = beingAround(pixel, max(1.0, HALO_GLOW_PIXELS * grown));
  return mix(mix(paper, vec3f(1.0, 0.72, 0.18), max(rim, glow * 0.45)), vec3f(0.0), shown);
}

fn sinceTurning(spread: f32, own: f32) -> f32 {
  return select(-1.0, room.feet.w - turnsAt(spread, own), room.feet.w >= 0.0);
}

fn angleOf(since: f32) -> f32 {
  return smoothstep(0.0, 1.0, since / TURNING) * 1.5708;
}

fn skySeen(toward: vec3f, pixel: vec2f, shown: f32) -> vec4f {
  let white = cos(angleOf(sinceTurning(skySpread(toward.y), 0.5)));
  let grain = (ownOf(vec3f(pixel, 1.0)) - 0.5) / 255.0;
  return vec4f(painted(mix(HAZE, ZENITH, sqrt(toward.y)) + grain, pixel, shown) * white, white);
}

fn floorSeen(eye: vec3f, toward: vec3f, clip: vec2f, shown: f32) -> vec4f {
  let at = onFloor(eye, toward);
  let along = onFloor(eye, rayThrough(clip + vec2f(1.0, 0.0))) - at;
  let down = onFloor(eye, rayThrough(clip + vec2f(0.0, 1.0))) - at;
  let pixel = max(sqrt(along * along + down * down) / TILE, vec2f(1e-5));
  let uv = (at + room.walked.xy) / TILE;
  let blurred = smoothstep(0.2, 0.6, max(pixel.x, pixel.y));
  let turnsWith = ownOf(vec3f(floor(uv), 7.0));
  let own = mix(turnsWith, 0.5, blurred);
  let centre = mix((floor(uv) + 0.5) * TILE, at + room.walked.xy, blurred) - room.walked.zw;
  let metres = length(centre);

  let since = sinceTurning(floorSpread(metres), own);
  let angle = angleOf(since);
  let local = abs(fract(uv) - 0.5);
  let across = select(local.x, local.y, turnsWith > 0.5);
  let half = 0.5 * cos(angle) + 0.002;
  let soft = select(pixel.x, pixel.y, turnsWith > 0.5);
  let turned = mix(1.0 - smoothstep(half - soft, half + soft, across), cos(angle), blurred) * step(since, TURNING * 0.999);
  let white = select(turned, 1.0, since <= 0.0);

  let drawnTo = room.camera.w * LINES_PER_SECOND - metres;
  let drawing = exp(-abs(drawnTo) * 0.3) * step(room.feet.w, 0.0);
  let shade = ${SHADOWS.map((name) => `shadedBy(vec3f(at.x, 0.0, at.y), room.${name})`).join(' * ')};
  let haze = 1.0 - exp(-length(at - eye.xz) / HAZE_METRES);
  let grain = (ownOf(vec3f(clip, 1.0)) - 0.5) / 255.0;
  let paper = mix(mix(PAPER, HAZE, haze) * shade * (1.0 - 0.4 * sin(angle) * (1.0 - blurred)), GLOW, 0.08 * drawing) + grain;

  let lingers = 1.0 - smoothstep(0.0, LINES_LINGER, since - TURNING);
  let ink = inkOf(uv, pixel) * smoothstep(0.0, 6.0, drawnTo) * (1.0 - haze) * lingers * (1.0 - shown);
  let inked = mix(LINE_INK, GLOW, max(0.7 * clamp(since / TURNING, 0.0, 1.0), 0.6 * drawing));
  return vec4f(mix(painted(paper, clip, shown) * white, inked, ink), mix(white, 1.0, ink));
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let toward = rayThrough(clip.xy);
  let shown = maskAt(clip.xy);
  if (toward.y >= 0.0) {
    return skySeen(toward, clip.xy, shown);
  }
  var eye = inRoom(room.camera.xyz - room.feet.xyz);
  eye.y = max(eye.y, 0.05);
  return floorSeen(eye, toward, clip.xy, shown);
}
`;

export function whiteRoomFigureWgsl(boneCount: number): string {
  return `
${ROOM_WGSL}
${figureSkinWgsl(boneCount)}
@vertex
fn vertexMain(in: VertexIn) -> @builtin(position) vec4f {
  return room.viewProjection * vec4f(skinned(in).world, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
  return vec4f(1.0);
}
`;
}
