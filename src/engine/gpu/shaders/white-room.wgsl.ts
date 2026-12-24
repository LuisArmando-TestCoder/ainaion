/** @central How the white room looks. The room is drawn by meeting each ray with a box that follows the being, so it needs no mesh; its tiles are fixed to the ground the being has walked. The being is painted from a mask of where it stands, black with its golden line: before there is a world from its own mask, glitching, and while the room opens from the one the halo left. A turned tile is a hole through which the finished world shows. */
import { FIGURE_GLITCH } from '../../world/figure-glitch.ts';
import { WHITE_ROOM, WHITE_ROOM_LOOK, WHITE_ROOM_OPENS, WHITE_ROOM_WGSL } from '../../world/white-room.ts';
import { defineStruct } from '../struct-layout.ts';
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
const GLITCH_TALL = ${f(FIGURE_GLITCH.tall)};
const GLITCH_WIDE = ${f(FIGURE_GLITCH.strayWide)};
const TORN_METRES = ${f(FIGURE_GLITCH.tornMetres)};
const SLICE = ${f(FIGURE_GLITCH.slice)};
const STRAY_SHARE = ${f(FIGURE_GLITCH.strayShare)};
const BLOCKS = ${vec3(FIGURE_GLITCH.blocks)};
const FINER_FROM = ${vec3(FIGURE_GLITCH.finerFrom)};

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

fn maskAt(pixel: vec2f) -> f32 {
  let size = vec2i(textureDimensions(being));
  let at = vec2i(floor(pixel));
  return select(0.0, textureLoad(being, clamp(at, vec2i(0), size - vec2i(1)), 0).r, size.x > 1 && all(at >= vec2i(0)) && all(at < size));
}

struct Stage {
  feet: vec2f,
  pixelsEach: f32,
}

fn onScreen(world: vec3f) -> vec2f {
  let clip = room.viewProjection * vec4f(world, 1.0);
  return (clip.xy / max(clip.w, 0.01) * vec2f(0.5, -0.5) + 0.5) * room.screen.xy;
}

fn stageOf() -> Stage {
  let feet = onScreen(room.feet.xyz);
  return Stage(feet, max(1.0, distance(feet, onScreen(room.feet.xyz + room.up.xyz * GLITCH_TALL)) / GLITCH_TALL));
}

fn glitched(pixel: vec2f, stage: Stage) -> f32 {
  let presence = room.right.w;
  let tear = room.up.w;
  if (presence >= 1.0 && tear <= 0.0) {
    return maskAt(pixel);
  }
  let beat = room.ahead.w;
  var metres = vec2f(pixel.x - stage.feet.x, stage.feet.y - pixel.y) / stage.pixelsEach;
  if (abs(metres.x) > GLITCH_WIDE + TORN_METRES * tear || metres.y < -0.3 || metres.y > GLITCH_TALL + 0.3) {
    return 0.0;
  }
  let slice = floor(metres.y / SLICE + ownOf(vec3f(beat, 3.0, 1.0)));
  metres.x -= step(ownOf(vec3f(slice, beat, 5.0)), tear * 0.6) * (ownOf(vec3f(slice, beat, 9.0)) - 0.5) * 2.0 * TORN_METRES * tear;
  let whole = floor(metres / BLOCKS.x);
  let ready = presence * 1.3 - 0.3 * ownOf(vec3f(whole, 17.0));
  var block = 0.0;
  if (ready < FINER_FROM.x) {
    block = BLOCKS.x;
  } else if (ready < FINER_FROM.y) {
    block = BLOCKS.y;
  } else if (ready < FINER_FROM.z) {
    block = BLOCKS.z;
  }
  let toPixel = vec2f(stage.pixelsEach, -stage.pixelsEach);
  if (block == 0.0) {
    return maskAt(stage.feet + metres * toPixel);
  }
  let cell = floor(metres / block);
  let chance = ownOf(vec3f(cell, beat + block * 100.0));
  let covered = max(step(0.5, maskAt(stage.feet + (cell + 0.5) * block * toPixel)), step(chance, STRAY_SHARE * (1.0 - presence)) * step(abs(metres.x), GLITCH_WIDE) * step(0.0, metres.y));
  let local = abs(fract(metres / block) - 0.5);
  return covered * step(ownOf(vec3f(cell, beat + 31.0)), 0.18 + ready * 1.1) * step(max(local.x, local.y), 0.5 * mix(0.62, 1.0, clamp(ready, 0.0, 1.0)));
}

fn beingAround(pixel: vec2f, pixels: f32, stage: Stage) -> f32 {
  var covered = 0.0;
  for (var bearing = 0; bearing < HALO_BEARINGS; bearing++) {
    covered += glitched(pixel + round(HALO_OFFSETS[bearing] * pixels), stage);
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

  let stage = stageOf();
  let grown = room.screen.y / HALO_REFERENCE_HEIGHT;
  let shown = glitched(clip.xy, stage);
  let rim = beingAround(clip.xy, max(1.0, HALO_RIM_PIXELS * grown), stage);
  let glow = beingAround(clip.xy, max(1.0, HALO_GLOW_PIXELS * grown), stage);
  paper = mix(mix(paper, vec3f(1.0, 0.72, 0.18), max(rim, glow * 0.45)), vec3f(0.0), shown);

  let lingers = 1.0 - smoothstep(0.0, ${f(WHITE_ROOM_OPENS.linesLinger)}, since - ${f(WHITE_ROOM_OPENS.turning)});
  let ink = inkOf(uv, wide) * smoothstep(0.0, 1.5, drawnTo - metres) * lingers * (1.0 - shown);
  let inked = mix(LINE_INK, GLOW, max(0.7 * turned, drawing * 0.7));
  return vec4f(mix(paper * white, inked, ink * 0.9), mix(white, 1.0, ink * 0.9));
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
