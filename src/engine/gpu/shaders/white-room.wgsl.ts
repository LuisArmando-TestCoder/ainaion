/** @central How the white room looks. The room is drawn by meeting each ray with a box that follows the being, so it needs no mesh; its tiles are fixed to the ground the being has walked. While it opens, a turned tile is a hole through which the finished world shows, and on tiles still white the being's black part and its golden line are painted from the mask the halo left. */
import { FIGURE_GATHERING, GATHERED_AFTER } from '../../world/figure-gathering.ts';
import { WHITE_ROOM, WHITE_ROOM_LOOK, WHITE_ROOM_OPENS, WHITE_ROOM_WGSL } from '../../world/white-room.ts';
import { defineStruct } from '../struct-layout.ts';
import { DARK_FRONT_WGSL } from './dark-front.wgsl.ts';
import { figureSkinWgsl } from './figure-skin.wgsl.ts';
import { COVER_WGSL } from './screen.wgsl.ts';
import { HALO_WGSL } from './void-figure.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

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
const CORNER = ${vec3(WHITE_ROOM_LOOK.corner)};
const LINE_INK = ${vec3(WHITE_ROOM_LOOK.line)};
const GLOW = ${vec3(WHITE_ROOM_LOOK.glow)};

fn rayThrough(pixel: vec2f) -> vec3f {
  let ndc = vec2f(pixel.x / room.screen.x * 2.0 - 1.0, 1.0 - pixel.y / room.screen.y * 2.0);
  let far = room.inverseViewProjection * vec4f(ndc, 0.002, 1.0);
  return inRoom(far.xyz / far.w - room.camera.xyz);
}

fn onSide(at: vec3f, side: u32) -> vec2f {
  return select(select(at.xy, at.xz, side == 1u), at.zy, side == 0u);
}

fn inkOf(uv: vec2f, wide: vec2f) -> f32 {
  let drawn = clamp(vec2f(LINE / TILE), wide, vec2f(0.5));
  let soft = wide * 1.5;
  let near = 1.0 - abs(fract(uv) * 2.0 - 1.0);
  let sharp = (1.0 - smoothstep(drawn - soft, drawn + soft, near)) * clamp(vec2f(LINE / TILE) / drawn, vec2f(0.0), vec2f(1.0));
  let ink = mix(sharp, vec2f(LINE / TILE), clamp(wide * 2.0 - 1.0, vec2f(0.0), vec2f(1.0)));
  return mix(ink.x, 1.0, ink.y);
}

fn isBeing(pixel: vec2i) -> bool {
  let size = vec2i(textureDimensions(being));
  return size.x > 1 && textureLoad(being, clamp(pixel, vec2i(0), size - vec2i(1)), 0).r > 0.5;
}

fn beingAround(pixel: vec2i, pixels: f32) -> f32 {
  var covered = 0.0;
  for (var bearing = 0; bearing < HALO_BEARINGS; bearing++) {
    covered += select(0.0, 1.0, isBeing(pixel + vec2i(round(HALO_OFFSETS[bearing] * pixels))));
  }
  return min(1.0, 2.0 * covered / f32(HALO_BEARINGS));
}

fn shadedBy(floorAt: vec3f, ball: vec4f) -> f32 {
  let away = ball.xyz - floorAt;
  let metres = max(length(away), 0.02);
  return 1.0 - 0.75 * clamp(max(away.y, 0.0) / metres * ball.w * ball.w / (metres * metres), 0.0, 1.0);
}

fn paperAt(at: vec3f, side: u32) -> vec3f {
  let edge = vec3f(HALF_WIDTH - abs(at.x), min(at.y, ROOM_HEIGHT - at.y), HALF_WIDTH - abs(at.z));
  let near = exp(-max(edge, vec3f(0.0)) / vec3f(3.2, 1.9, 3.2));
  let gathers = near.x + near.y + near.z - near[side];
  var paper = mix(PAPER, CORNER, clamp(gathers * 0.72, 0.0, 1.0));
  if (side == 1u && at.y < 1.0) {
    paper *= ${SHADOWS.map((name) => `shadedBy(at, room.${name})`).join(' * ')};
  }
  return paper;
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let toward = rayThrough(clip.xy);
  var eye = inRoom(room.camera.xyz - room.feet.xyz);
  eye = clamp(eye, vec3f(-HALF_WIDTH + 0.1, 0.05, -HALF_WIDTH + 0.1), vec3f(HALF_WIDTH - 0.1, ROOM_HEIGHT - 0.1, HALF_WIDTH - 0.1));
  let ahead = select(vec3f(-HALF_WIDTH, 0.0, -HALF_WIDTH), vec3f(HALF_WIDTH, ROOM_HEIGHT, HALF_WIDTH), toward > vec3f(0.0));
  let safe = select(toward, vec3f(1e-6), abs(toward) < vec3f(1e-6));
  let reaches = abs((ahead - eye) / safe);
  let reach = min(reaches.x, min(reaches.y, reaches.z));
  let side = select(select(2u, 1u, reaches.y == reach), 0u, reaches.x == reach);
  let walked = vec3f(room.walked.x, 0.0, room.walked.y);
  var at = eye + toward * reach;
  at[side] = ahead[side];
  let nextX = rayThrough(clip.xy + vec2f(1.0, 0.0));
  let nextY = rayThrough(clip.xy + vec2f(0.0, 1.0));
  let atX = eye + nextX * reach * toward[side] / select(nextX[side], 1e-6, abs(nextX[side]) < 1e-6);
  let atY = eye + nextY * reach * toward[side] / select(nextY[side], 1e-6, abs(nextY[side]) < 1e-6);
  let wide = min((abs(onSide(atX, side) - onSide(at, side)) + abs(onSide(atY, side) - onSide(at, side))) / TILE, vec2f(4.0));
  let uv = onSide(at + walked, side) / TILE;

  let centre2 = (floor(uv) + 0.5) * TILE;
  var centre = vec3f(centre2, at.z);
  if (side == 0u) {
    centre = vec3f(at.x, centre2.y, centre2.x);
  } else if (side == 1u) {
    centre = vec3f(centre2.x, at.y, centre2.y);
  }
  let own = ownOf(vec3f(floor(uv), f32(side) * 7.0 + sign(at[side]) * 3.0));
  centre -= select(vec3f(room.walked.z, 0.0, room.walked.w), vec3f(room.walked.z - room.walked.x, 0.0, room.walked.w - room.walked.y), vec3<bool>(side == 0u, false, side == 2u));
  let metres = unfoldedMetres(centre);

  let seconds = room.camera.w;
  let opening = room.feet.w;
  let since = select(-1.0, opening - turnsAt(metres, own), opening >= 0.0);
  let turned = clamp(since / ${f(WHITE_ROOM_OPENS.turning)}, 0.0, 1.0);
  let angle = turned * turned * (3.0 - 2.0 * turned) * 1.5708;
  let local = abs(fract(uv) - 0.5);
  let across = select(local.x, local.y, own > 0.5);
  let half = 0.5 * cos(angle) + 0.002;
  let soft = max(select(wide.x, wide.y, own > 0.5), 1e-4);
  let white = select(1.0 - smoothstep(half - soft, half + soft, across), 1.0, turned <= 0.0) * step(turned, 0.999);

  let drawnTo = seconds / ${f(WHITE_ROOM.linesDrawnIn)} * FARTHEST;
  let drawing = exp(-abs(drawnTo - metres) * 0.55);
  let pulse = fract(seconds / ${f(WHITE_ROOM.pulseEvery)}) * ${f(WHITE_ROOM.pulseEvery * WHITE_ROOM.pulseSpeed)} - metres;
  let lit = select(0.0, exp(-pulse * 0.5) * step(ownOf(vec3f(floor(uv), 11.0 + floor(seconds / ${f(WHITE_ROOM.pulseEvery)}))), 0.55), pulse > 0.0) * exp(-metres * 0.07) * room.screen.w;
  var paper = paperAt(at, side) * (0.988 + 0.012 * own) * (1.0 - 0.4 * sin(angle));
  paper = mix(paper, GLOW, 0.2 * lit + 0.1 * drawing);
  paper += (own - 0.5) / 255.0;

  let pixel = vec2i(clip.xy);
  let grown = room.screen.y / HALO_REFERENCE_HEIGHT;
  if (opening >= 0.0) {
    let rim = beingAround(pixel, max(1.0, HALO_RIM_PIXELS * grown));
    let glow = beingAround(pixel, max(1.0, HALO_GLOW_PIXELS * grown));
    paper = mix(paper, vec3f(1.0, 0.72, 0.18), max(rim, glow * 0.45));
    paper = select(paper, vec3f(0.0), isBeing(pixel));
  }

  let lingers = 1.0 - smoothstep(0.0, ${f(WHITE_ROOM_OPENS.linesLinger)}, since - ${f(WHITE_ROOM_OPENS.turning)});
  let hidden = select(0.0, 1.0, opening >= 0.0 && isBeing(pixel));
  let ink = inkOf(uv, wide) * smoothstep(0.0, 1.5, drawnTo - metres) * lingers * (1.0 - hidden);
  let inked = mix(LINE_INK, GLOW, max(0.7 * turned, drawing * 0.7));
  return vec4f(mix(paper * white, inked, ink * 0.9), mix(white, 1.0, ink * 0.9));
}
`;

export function whiteRoomFigureWgsl(boneCount: number): string {
  return `
${ROOM_WGSL}
${DARK_FRONT_WGSL}
${figureSkinWgsl(boneCount)}
const SEAM = vec3f(1.0, 0.66, 0.16);

struct Worn {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) colour: vec3f,
  @location(3) rest: vec3f,
}

fn litInRoom(colour: vec3f, normal: vec3f, height: f32) -> vec3f {
  let n = inRoom(normalize(normal));
  let sky = mix(0.42, 1.0, 0.5 + 0.5 * n.y);
  let key = max(dot(n, normalize(vec3f(-0.5, 0.75, -0.6))), 0.0);
  let grounded = mix(0.6, 1.0, smoothstep(0.0, 0.7, height));
  return pow(max(colour, vec3f(0.0)), vec3f(2.2)) * (sky * 0.75 * grounded + key * 0.65);
}

fn shown(linear: vec3f) -> vec4f {
  return vec4f(pow(clamp(linear, vec3f(0.0), vec3f(1.0)), vec3f(1.0 / 2.2)), 1.0);
}

@vertex
fn bodyVertex(in: VertexIn) -> Worn {
  let body = skinned(in);
  return Worn(room.viewProjection * vec4f(body.world, 1.0), body.world, body.normal, in.color.rgb, in.position);
}

@fragment
fn bodyFragment(in: Worn) -> @location(0) vec4f {
  let height = dot(in.world - room.feet.xyz, room.up.xyz);
  let closed = (room.ahead.w - ${f(FIGURE_GATHERING.closesFrom)}) / ${f(FIGURE_GATHERING.closesWithin)};
  let own = 0.65 * height / ${f(FIGURE_GATHERING.tall)} + 0.35 * ownOf(floor(in.rest * 70.0));
  let gap = select(1.0, aboveDarkFront(in.world, room.feet.xyz, room.screen.z), room.feet.w >= 0.0);
  if (own > closed || gap <= 0.0) {
    discard;
  }
  let knitting = 1.0 - smoothstep(0.0, 0.1, closed - own);
  let lit = mix(litInRoom(in.colour, in.normal, height), vec3f(0.55, 1.0, 0.75), knitting * 0.6);
  return shown(mix(lit, SEAM, exp(-gap * 22.0) * step(0.0, room.feet.w)));
}

struct Mote {
  @builtin(position) clip: vec4f,
  @location(0) colour: vec3f,
}

@vertex
fn moteVertex(in: VertexIn, @builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Mote {
  let body = skinned(in);
  let away = inRoom(body.world - room.feet.xyz);
  let own = vec3f(ownOf(vec3f(f32(index), 1.0, 2.0)), ownOf(vec3f(f32(index), 5.0, 3.0)), ownOf(vec3f(f32(index), 8.0, 13.0)));
  let starts = ${f(FIGURE_GATHERING.climbs)} * clamp(away.y / ${f(FIGURE_GATHERING.tall)}, 0.0, 1.0) + ${f(FIGURE_GATHERING.scatter)} * own.x;
  let flown = clamp((room.ahead.w - starts) / ${f(FIGURE_GATHERING.flight)}, 0.0, 1.0);
  let left = (1.0 - flown) * (1.0 - flown) * (1.0 - flown);
  let angle = left * ${f(FIGURE_GATHERING.swirlRadians)} * (0.6 + 0.8 * own.y);
  let bearing = own.z * 6.2832;
  let spread = vec3f(away.x + cos(bearing) * left * ${f(FIGURE_GATHERING.swarmMetres)} * (0.35 + own.x), mix(away.y, 0.02 + 2.6 * own.y, left), away.z + sin(bearing) * left * ${f(FIGURE_GATHERING.swarmMetres)} * (0.35 + own.x));
  let turned = vec3f(spread.x * cos(angle) - spread.z * sin(angle), spread.y, spread.x * sin(angle) + spread.z * cos(angle));
  let world = room.feet.xyz + room.right.xyz * turned.x + room.up.xyz * turned.y + room.ahead.xyz * turned.z;
  let settles = 1.0 - smoothstep(${f(FIGURE_GATHERING.closesFrom + 0.5)}, ${f(GATHERED_AFTER)}, room.ahead.w);
  let size = ${f(FIGURE_GATHERING.moteMetres)} * (0.7 + 1.1 * own.y * left + 0.3) * smoothstep(0.0, 0.12, flown) * settles;
  let corner = vec2f(f32(vertex & 1u), f32(vertex >> 1u)) - 0.5;
  let toward = normalize(room.camera.xyz - world);
  let aside = normalize(cross(room.up.xyz, toward));
  let over = cross(toward, aside);
  let placed = world + (aside * corner.x + over * corner.y) * size;
  let ink = mix(${vec3(WHITE_ROOM_LOOK.line)}, ${vec3(WHITE_ROOM_LOOK.glow)}, own.x);
  return Mote(room.viewProjection * vec4f(placed, 1.0), mix(litInRoom(in.color.rgb, body.normal, away.y), ink * ink, smoothstep(0.0, 0.5, left)));
}

@fragment
fn moteFragment(in: Mote) -> @location(0) vec4f {
  return shown(in.colour);
}
`;
}

export const ROOM_OVER_WGSL = `
${COVER_WGSL}
@group(0) @binding(0) var picture: texture_2d<f32>;

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  return textureLoad(picture, vec2i(clip.xy), 0);
}
`;
