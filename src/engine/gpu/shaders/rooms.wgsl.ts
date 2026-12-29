/** @central How the rooms in the thin roots look: pale clay that dried, one lamp for all their light, bare footprints pressed into the floor, a dry stain of ink, and a ceiling painted with evenings. The chosen evening is painted by the same formula that colours the sky of the world, so it stays the world's own. ROOM_LOOK holds the colours. */
import { FLAME_LIGHT_WGSL, WRITTEN_LINES_WGSL } from '../../techniques/index.ts';
import { ROOT_CLUE } from '../../world/clues/clue-walls.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { EVENING_SKY_WGSL } from '../../world/evening-sky.ts';
import { CARVING, carvingWallIn } from '../../world/roots/carving.ts';
import { EVENINGS, type Room, ROOM_THINGS } from '../../world/roots/rooms.ts';
import { CLUE_INK } from './clue-ink.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const ROOM_LOOK = {
  clay: [0.46, 0.39, 0.31],
  worn: [0.36, 0.295, 0.235],
  ink: [0.012, 0.012, 0.02],
  flame: [1.0, 0.44, 0.11],
  bowl: [0.2, 0.11, 0.07],
  lamp: { gain: 0.5, up: 0.42, fades: 4.5, flicker: 0.05, glows: 2.6 },
  skin: 0.9,
  evening: { gain: 0.24, fades: 0.3, sunHigh: 0.1, looksUp: 0.5, looksAside: 0.55 },
  print: { shade: 0.3, slope: 0.016 },
  cut: { fresh: [0.6, 0.51, 0.39], shade: 0.78, slope: 1.35 },
  chisel: { iron: [0.13, 0.13, 0.14], wood: [0.27, 0.14, 0.06], wide: 1.5 },
} as const;

export const ROOM_LAMP = { sides: 10, rings: 10 } as const;
export const ROOM_LAMP_VERTICES = ROOM_LAMP.sides * ROOM_LAMP.rings * 6;
const L = ROOM_LOOK;
const S = ROOM_THINGS;
const list = (type: string, name: string, items: readonly string[]): string => `const ${name} = array<${type}, ${Math.max(1, items.length)}>(${items.length > 0 ? items.join(', ') : `${type}()`});`;
const vec4 = (values: readonly number[]): string => `vec4f(${values.map(f).join(', ')})`;

export function roomsWgsl(rooms: readonly Room[]): string {
  const prints = rooms.flatMap((room) => room.prints);
  const evenings = rooms.flatMap((room) => room.evenings);
  const carvedIn = rooms.findIndex(({ bench }) => bench !== undefined);
  const { size, low, cells, deepest } = CARVING;
  const wall = carvingWallIn(rooms[Math.max(0, carvedIn)]!);
  return `
${EVENING_SKY_WGSL}
${list('vec4f', 'ROOM_HEARTS', rooms.map(({ hollow: { heart, radius } }) => vec4([...heart, radius])))}
${list('vec4f', 'ROOM_LAMPS', rooms.map(({ lamp, hollow }) => vec4([...lamp, hollow.tall])))}
${list('vec4f', 'ROOM_STAINS', rooms.map(({ stain, evenings: own }) => vec4([...stain, own.length > 0 ? 1 : 0])))}
${list('vec4f', 'PRINTS', prints.map(({ at, ahead }) => vec4([...at, ...ahead])))}
${list('f32', 'PRINT_SIDES', prints.map(({ side }) => f(side)))}
${list('vec4f', 'EVENING_WAYS', evenings.map(({ toward, strength }) => vec4([...toward, strength])))}
${list('vec4f', 'EVENING_TINTS', evenings.map(({ tint, isChosen, isUnfinished }) => vec4([...tint, isChosen ? 1 : isUnfinished ? 2 : 0])))}

fn handOn(p: vec3f) -> f32 {
  let a = sin(dot(p, vec3f(2.3, 1.1, -1.7)) + 1.9 * sin(dot(p, vec3f(-0.9, 1.6, 1.3))));
  let b = sin(dot(p, vec3f(-5.1, 3.7, 4.3)) + 1.4 * sin(dot(p, vec3f(3.1, -2.3, 4.9))));
  let c = sin(dot(p, vec3f(13.0, -9.0, 11.0)) + 1.7 * b);
  return a * 0.5 + b * 0.33 + c * 0.17;
}

struct RoomPlace {
  which: i32,
  share: f32,
  within: vec3f,
}

fn roomAt(p: vec3f) -> RoomPlace {
  for (var which = 0; which < ${rooms.length}; which++) {
    let heart = ROOM_HEARTS[which];
    let off = p - heart.xyz;
    let within = off / vec3f(heart.w, ROOM_LAMPS[which].w, heart.w);
    let out = length(vec3f(within.x, max(within.y, 0.0), within.z)) * heart.w - heart.w;
    if (out < ${f(L.skin)} && off.y > -1.3) {
      return RoomPlace(which, 1.0 - smoothstep(${f(L.skin * 0.35)}, ${f(L.skin)}, out), within);
    }
  }
  return RoomPlace(-1, 0.0, vec3f(0.0));
}

${FLAME_LIGHT_WGSL}
fn lampOn(p: vec3f, n: vec3f) -> f32 {
  var lit = 0.0;
  for (var which = 0; which < ${rooms.length}; which++) {
    let reach = ROOM_HEARTS[which].w + ${f(L.lamp.fades)};
    if (distance(p, ROOM_HEARTS[which].xyz) > reach) {
      continue;
    }
    let toward = ROOM_LAMPS[which].xyz + vec3f(0.0, ${f(L.lamp.up)}, 0.0) - p;
    let square = dot(toward, toward);
    let facing = max(dot(n, toward) / sqrt(square), 0.0) * 0.85 + 0.15 * smoothstep(-0.4, 0.4, dot(n, toward));
    let flicker = flameWavers(${f(L.lamp.flicker)}, frame.camera.w * 7.3 + f32(which) * 2.0, frame.camera.w * 3.1);
    lit += flameReaches(${f(L.lamp.gain)} * ROOM_HEARTS[which].w * ROOM_HEARTS[which].w * facing * flicker, square, 1.8) * (1.0 - smoothstep(reach - ${f(L.lamp.fades)}, reach, distance(p, ROOM_HEARTS[which].xyz)));
  }
  return lit;
}

fn blob(q: vec2f, middle: vec2f, size: vec2f) -> f32 {
  let r = (q - middle) / size;
  return 1.0 - dot(r, r);
}

fn soleAt(q: vec2f) -> f32 {
  var sole = max(blob(q, vec2f(-0.36, 0.0), vec2f(0.145, 0.12)), blob(q, vec2f(0.17, 0.0), vec2f(0.16, 0.19)));
  sole = max(sole, blob(q, vec2f(-0.1, 0.055), vec2f(0.34, 0.1)));
  sole = max(sole, blob(q, vec2f(0.42, -0.1), vec2f(0.075, 0.06)));
  for (var toe = 0; toe < 4; toe++) {
    let away = f32(toe);
    sole = max(sole, blob(q, vec2f(0.425 - 0.028 * away - 0.006 * away * away, -0.015 + 0.055 * away), vec2f(0.045, 0.027)));
  }
  return smoothstep(0.0, 0.55, sole);
}

fn pressedAt(p: vec2f) -> f32 {
  var pressed = 0.0;
  for (var mark = 0; mark < ${prints.length}; mark++) {
    let off = (p - PRINTS[mark].xy) / ${f(S.prints.long)};
    if (dot(off, off) > 0.4) {
      continue;
    }
    let ahead = PRINTS[mark].zw;
    pressed = max(pressed, soleAt(vec2f(dot(off, ahead), dot(off, vec2f(ahead.y, -ahead.x)) * PRINT_SIDES[mark])));
  }
  return pressed;
}

struct Painted {
  color: vec3f,
  glow: vec3f,
  normal: vec3f,
}

fn strokeAt(q: vec2f, start: vec2f, end: vec2f) -> f32 {
  let along = end - start;
  let share = clamp(dot(q - start, along) / dot(along, along), 0.0, 1.0);
  return 1.0 - smoothstep(0.035, 0.06, distance(q, start + along * share));
}

fn markAt(way: vec3f) -> f32 {
  let middle = EVENING_WAYS[${EVENINGS.chosen}].xyz;
  if (dot(way, middle) < ${f(Math.cos(EVENINGS.wide * 2))}) {
    return 0.0;
  }
  let aside = normalize(cross(vec3f(0.0, 1.0, 0.0), middle));
  let q = vec2f(dot(way, aside), dot(way, cross(middle, aside))) / ${f(EVENINGS.wide)};
  return max(strokeAt(q, vec2f(${f(EVENINGS.mark[0])}, ${f(EVENINGS.mark[1])}), vec2f(${f(EVENINGS.mark[0] - 0.1)}, ${f(EVENINGS.mark[1] - 0.14)})), strokeAt(q, vec2f(${f(EVENINGS.mark[0] - 0.1)}, ${f(EVENINGS.mark[1] - 0.14)}), vec2f(${f(EVENINGS.mark[0] - 0.32)}, ${f(EVENINGS.mark[1] + 0.2)})));
}

fn eveningOn(within: vec3f, p: vec3f) -> vec4f {
  let way = normalize(vec3f(within.x, max(within.y, 0.0), within.z));
  if (way.y < ${f(Math.cos(EVENINGS.lowest + EVENINGS.wide * 1.7))}) {
    return vec4f(0.0);
  }
  var nearest = 0;
  for (var patch_ = 1; patch_ < ${Math.max(1, evenings.length)}; patch_++) {
    if (dot(way, EVENING_WAYS[patch_].xyz) > dot(way, EVENING_WAYS[nearest].xyz)) {
      nearest = patch_;
    }
  }
  let middle = EVENING_WAYS[nearest];
  let tint = EVENING_TINTS[nearest];
  let aside = normalize(cross(vec3f(0.0, 1.0, 0.0), middle.xyz) + vec3f(1e-4, 0.0, 0.0));
  let rising = cross(middle.xyz, aside);
  let q = vec2f(dot(way, aside), dot(way, rising)) / ${f(EVENINGS.wide)};
  let hand = handOn(p * 1.5) * 0.09;
  let direction = normalize(vec3f(q.x * ${f(L.evening.looksAside)}, max(0.02, (q.y * 0.5 + 0.5) * ${f(L.evening.looksUp)}), 1.0));
  let sky = eveningSky(direction, vec3f(0.0, 1.0, 0.0), normalize(vec3f(0.0, ${f(L.evening.sunHigh)}, 1.0)));
  let gray = vec3f(dot(sky, vec3f(0.3, 0.5, 0.2)));
  let isSad = select(0.0, 0.7, tint.x == 0.5);
  var kept = 1.0 - smoothstep(0.9, 0.98, length(q * vec2f(0.94, 1.06)) + hand);
  if (tint.w == 2.0) {
    kept *= smoothstep(-0.08, 0.06, q.y * 0.6 + q.x + hand * 1.6);
  }
  let strokes = 0.86 + 0.28 * grainAt(vec3f(q.x * 0.35, q.y * 2.2, f32(nearest) * 0.37));
  let color = mix(mix(sky, gray, ${f(L.evening.fades)} * (1.0 - select(0.0, 1.0, tint.w == 1.0))), gray, isSad) * tint.xyz * middle.w * strokes;
  let tick = markAt(way) * (1.0 - kept);
  if (tick > 0.0) {
    return vec4f(0.0, 0.0, 0.0, -tick);
  }
  return vec4f(color, kept);
}

fn inkedAt(which: i32, p: vec3f) -> f32 {
  let off = p.xz - ROOM_STAINS[which].xz;
  let ragged = handOn(vec3f(p.x, 0.3, p.z) * 1.3) * 0.22;
  let pool = 1.0 - smoothstep(0.94, 1.0, length(off) / ${f(S.stain.wide)} + ragged);
  let drop = 1.0 - smoothstep(0.09, 0.1, length(off - vec2f(0.62, 0.31)));
  let speck = 1.0 - smoothstep(0.045, 0.055, length(off - vec2f(0.79, 0.12)));
  return max(pool, max(drop, speck)) * (0.8 + 0.2 * grainAt(p * 2.0));
}

fn carvedAt(p: vec3f) -> f32 {
  let off = p - ROOM_HEARTS[${Math.max(0, carvedIn)}].xyz;
  let ahead = vec2f(${f(wall.ahead[0])}, ${f(wall.ahead[1])});
  let across = atan2(dot(off.xz, vec2f(-ahead.y, ahead.x)), dot(off.xz, ahead)) * ${f(wall.radius)};
  let place = vec2f(across / ${f(size[0])} + 0.5, (off.y - ${f(low)}) / ${f(size[1])});
  if (any(place < vec2f(0.0)) || any(place > vec2f(1.0))) {
    return 0.0;
  }
  let at = place * vec2f(${f(cells[0])}, ${f(cells[1])}) - 0.5;
  let cell = floor(at);
  let part = at - cell;
  let last = vec2i(${cells[0] - 1}, ${cells[1] - 1});
  let a = textureLoad(carved, clamp(vec2i(cell), vec2i(0), last), 0).r;
  let b = textureLoad(carved, clamp(vec2i(cell) + vec2i(1, 0), vec2i(0), last), 0).r;
  let c = textureLoad(carved, clamp(vec2i(cell) + vec2i(0, 1), vec2i(0), last), 0).r;
  let d = textureLoad(carved, clamp(vec2i(cell) + vec2i(1, 1), vec2i(0), last), 0).r;
  return mix(mix(a, b, part.x), mix(c, d, part.x), part.y);
}

fn roomPainted(room: RoomPlace, p: vec3f, smoothed: vec3f) -> Painted {
  let mottle = 0.5 + 0.38 * handOn(p * 0.55) + 0.12 * handOn(p * 3.1) + 0.12 * (grainAt(p * 5.0) - 0.5);
  var color = mix(${vec3([...L.worn])}, ${vec3([...L.clay])}, mottle);
  var glow = vec3f(0.0);
  var normal = smoothed;
  let floorShare = smoothstep(0.7, 0.9, smoothed.y);
  if (floorShare > 0.0) {
    if (ROOM_STAINS[room.which].w == 0.0) {
      let pressed = pressedAt(p.xz);
      let e = 0.006;
      let slope = vec2f(pressedAt(p.xz + vec2f(e, 0.0)) - pressed, pressedAt(p.xz + vec2f(0.0, e)) - pressed) / e * ${f(L.print.slope)};
      normal = normalize(smoothed + vec3f(slope.x, 0.0, slope.y) * floorShare);
      color *= 1.0 - ${f(L.print.shade)} * pressed * floorShare;
    }
    color = mix(color, ${vec3([...L.ink])}, inkedAt(room.which, p) * floorShare);
  }
  if (room.which == ${carvedIn} && floorShare < 0.5) {
    let cut = carvedAt(p);
    let e = 0.013;
    let slope = vec3f(carvedAt(p + vec3f(e, 0.0, 0.0)), carvedAt(p + vec3f(0.0, e, 0.0)), carvedAt(p + vec3f(0.0, 0.0, e))) - cut;
    normal = normalize(smoothed + (slope - smoothed * dot(slope, smoothed)) * ${f((L.cut.slope * deepest) / 0.013)});
    color = mix(color, ${vec3([...L.cut.fresh])} * (0.8 + 0.4 * grainAt(p * 4.0)), smoothstep(0.02, 0.12, cut) * (1.0 - smoothstep(0.12, 0.5, cut))) * (1.0 - ${f(L.cut.shade)} * smoothstep(0.0, 0.8, cut));
  }
  if (ROOM_STAINS[room.which].w == 1.0 && room.within.y > 0.2) {
    let evening = eveningOn(room.within, p);
    let kept = max(evening.a, 0.0);
    color = mix(mix(color, evening.rgb * 0.12, kept), ${vec3([...L.ink])}, max(-evening.a, 0.0));
    glow = evening.rgb * kept * ${f(L.evening.gain)};
  }
  return Painted(color, glow, normal);
}
`;
}

export const roomLampWgsl = (rooms: readonly Room[]): string => `
${ROOTS_COMMON_WGSL}
${list('vec4f', 'ROOM_LAMPS', rooms.map(({ lamp }) => vec4([...lamp, 0])))}
const PROFILE = array<vec3f, 11>(vec3f(0.0, 0.0, 0.0), vec3f(0.08, 0.0, 0.0), vec3f(0.07, 0.03, 0.0), vec3f(0.15, 0.09, 0.0), vec3f(0.165, 0.13, 0.0), vec3f(0.13, 0.115, 0.0), vec3f(0.0, 0.1, 0.0), vec3f(0.0, 0.115, 1.0), vec3f(0.032, 0.17, 1.0), vec3f(0.02, 0.25, 1.0), vec3f(0.0, 0.34, 1.0));

struct LampOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) kind: f32,
  @location(2) high: f32,
}

@vertex
fn lampVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) which: u32) -> LampOut {
  let corner = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u))[vertex % 6u];
  let ring = PROFILE[vertex / 6u / ${ROOM_LAMP.sides}u + corner.y];
  let angle = f32(vertex / 6u % ${ROOM_LAMP.sides}u + corner.x) * ${f((2 * Math.PI) / ROOM_LAMP.sides)};
  let sway = ring.z * max(ring.y - 0.12, 0.0) * vec2f(sin(frame.camera.w * 5.1 + f32(which)), sin(frame.camera.w * 3.7 + 1.0)) * 0.12;
  let local = ROOM_LAMPS[which].xyz + vec3f(cos(angle) * ring.x + sway.x, ring.y, sin(angle) * ring.x + sway.y);
  let world = rootsWorld(local);
  return LampOut(frame.viewProjection * vec4f(world, 1.0), world, ring.z, ring.y);
}

@fragment
fn lampFragment(in: LampOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let flame = ${vec3([...L.flame])} * ${f(L.lamp.glows)} * (1.0 - 0.55 * smoothstep(0.18, 0.34, in.high));
  let bowl = ${vec3([...L.bowl])} * (0.25 + 3.0 * smoothstep(0.08, 0.13, in.high));
  return vec4f(select(bowl, flame, in.kind > 0.5), 1.0);
}
`;

export const ROOM_CHISEL_VERTICES = 8 * 7 * 6;

export const ROOM_CHISEL_WGSL = `
${ROOTS_COMMON_WGSL}
const CHISEL = array<vec3f, 8>(vec3f(0.013, 0.0, 0.0), vec3f(0.009, 0.05, 0.0), vec3f(0.008, 0.16, 0.0), vec3f(0.014, 0.165, 0.0), vec3f(0.014, 0.17, 1.0), vec3f(0.02, 0.21, 1.0), vec3f(0.018, ${f(CARVING.chisel.long - 0.01)}, 1.0), vec3f(0.0, ${f(CARVING.chisel.long)}, 1.0));

struct ChiselOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) wood: f32,
}

@vertex
fn chiselVertex(@builtin(vertex_index) vertex: u32) -> ChiselOut {
  let corner = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u))[vertex % 6u];
  let ring = CHISEL[vertex / 6u / 8u + corner.y];
  let angle = f32(vertex / 6u % 8u + corner.x) * ${f(Math.PI / 4)};
  let along = roots.chiselWay.xyz;
  let aside = normalize(cross(along, vec3f(0.31, 0.17, 0.93)));
  let flat_ = select(1.0, 0.35, ring.y < 0.04);
  let out = aside * cos(angle) + cross(along, aside) * sin(angle) * flat_;
  let world = rootsWorld(roots.chiselTip.xyz + along * ring.y + out * ring.x * ${f(L.chisel.wide)});
  return ChiselOut(frame.viewProjection * vec4f(world, 1.0), world, out, ring.z);
}

@fragment
fn chiselFragment(in: ChiselOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let n = normalize(in.normal);
  let color = mix(${vec3([...L.chisel.iron])}, ${vec3([...L.chisel.wood])}, smoothstep(0.4, 0.6, in.wood));
  return vec4f(color * (0.35 + 0.5 * max(n.y, 0.0) + 0.3 * abs(n.x)), 1.0);
}
`;

export const roomWritingWgsl = (shinesAt: Spot): string => `
${ROOTS_COMMON_WGSL}
@group(1) @binding(0) var signs: texture_2d<f32>;
@group(1) @binding(1) var signSampler: sampler;
${WRITTEN_LINES_WGSL}

struct WritingOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) place: vec2f,
  @location(2) world: vec3f,
}

@vertex
fn writingVertex(@location(0) at: vec3f, @location(1) place: vec2f) -> WritingOut {
  let world = rootsWorld(at);
  return WritingOut(frame.viewProjection * vec4f(world, 1.0), at, place, world);
}

@fragment
fn writingFragment(in: WritingOut) -> @location(0) vec4f {
  let line = writtenLine(writtenAt(in.place), 0.004, (grainAt(in.local * 0.9) - 0.5) * 0.06);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let paint = line * (0.72 + 0.28 * smoothstep(0.3, 0.6, grainAt(in.local * 2.3)));
  let shines = 1.0 - smoothstep(${f(ROOT_CLUE.reach)}, ${f(ROOT_CLUE.reach + 1)}, distance(in.local, ${vec3([...shinesAt])}));
  return vec4f(mix(${vec3([...L.ink])}, ${vec3(CLUE_INK.shines)}, shines) * paint, paint);
}
`;
