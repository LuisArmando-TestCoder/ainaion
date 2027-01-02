/** @central The light of a lantern room, for whatever it falls on: the rock of the cave, the seats, the things of the room and its smoke all ask the same few functions. `lampOn` is what one lamp throws on a point: thinned by the way it went, kept back by the table it stands on and the tin behind it, and cut by the laths of every screen it has to pass or of the cage around it, with a shadow as soft as the flame is wide. `roomGlow` adds up the lamps and the lines of the lasers on a surface. Outside the room all of it costs one comparison. `LANTERN_ROOM_FRAME` is the room the eye is nearest to, written by lantern-room-pass.ts. */
import { LATTICE_OPEN_WGSL, lathsWay } from '../../mappings/geometry/index.ts';
import { FLAME_LIGHT_WGSL, LASER_FIGURE_WGSL, LASER_ROW } from '../../techniques/index.ts';
import { LANTERN_ROOM } from '../../world/cave/lantern-room.ts';
import { CAGE, LANTERN_LATTICE, SCREEN_LATTICE, SCREEN_SIZE } from '../../world/cave/lantern-things.ts';
import { defineStruct } from '../struct-layout.ts';
import { f } from './wgsl-values.ts';

export const ROOM_HOLDS = { lamps: 8, screens: 4, lasers: 2, smokes: 2, stirs: 6, rings: 7 } as const;
export const LAMP_VECTORS = 3;
export const ROOM_BINDING = 9;

export const LANTERN_LIGHT_LOOK = {
  gain: 2.6, reaches: 7.5, near: 0.6, wraps: 0.1,
  tin: { back: 0.1, from: -0.3, to: 0.15 },
  dishSoft: 0.03, leastBlur: 0.004,
  laser: 2.4, faintest: 0.01,
} as const;

export const LANTERN_ROOM_FRAME = defineStruct('LanternRoomFrame', [
  { name: 'heart', type: 'vec4f' },
  { name: 'counts', type: 'vec4f' },
  { name: 'lamps', type: `array<vec4f, ${ROOM_HOLDS.lamps * LAMP_VECTORS}>` },
  { name: 'screens', type: `array<vec4f, ${ROOM_HOLDS.screens * 2}>` },
  { name: 'lasers', type: `array<vec4f, ${ROOM_HOLDS.lasers * LASER_ROW.vectors}>` },
  { name: 'smokes', type: `array<vec4f, ${ROOM_HOLDS.smokes}>` },
  { name: 'stirs', type: `array<vec4f, ${ROOM_HOLDS.stirs * 2}>` },
  { name: 'rug', type: 'vec4f' },
  { name: 'rings', type: `array<vec4f, ${ROOM_HOLDS.rings}>` },
]);

const L = LANTERN_LIGHT_LOOK;
const [halfWide, halfTall] = SCREEN_SIZE.half;

export const LANTERN_ROOM_LIGHT_WGSL = `
${LANTERN_ROOM_FRAME.wgsl}
@group(0) @binding(${ROOM_BINDING}) var<uniform> room: LanternRoomFrame;
${LATTICE_OPEN_WGSL}${LASER_FIGURE_WGSL}${FLAME_LIGHT_WGSL}
struct RoomLamp {
  at: vec3f,
  power: f32,
  tint: vec3f,
  flame: f32,
  dish: vec2f,
  faces: vec2f,
}

struct LampLight {
  light: vec3f,
  way: vec3f,
}

fn roomLamp(nth: u32) -> RoomLamp {
  let first = room.lamps[nth * ${LAMP_VECTORS}u];
  let second = room.lamps[nth * ${LAMP_VECTORS}u + 1u];
  let third = room.lamps[nth * ${LAMP_VECTORS}u + 2u];
  return RoomLamp(first.xyz, first.w, second.rgb, second.w, third.xy, third.zw);
}

fn roomLaser(nth: u32) -> Laser {
  return Laser(room.lasers[nth * ${LASER_ROW.vectors}u], room.lasers[nth * ${LASER_ROW.vectors}u + 1u], room.lasers[nth * ${LASER_ROW.vectors}u + 2u]);
}

fn roomReaches(at: vec3f) -> f32 {
  if (room.heart.w <= 0.0) {
    return 0.0;
  }
  return 1.0 - smoothstep(0.75 * room.heart.w, room.heart.w, distance(at, room.heart.xyz));
}

fn blurredEdge(metres: f32, blur: f32) -> f32 {
  return smoothstep(-0.5 * blur, 0.5 * blur, metres);
}

fn pastScreens(at: vec3f, lamp: RoomLamp, pixel: f32) -> f32 {
  var passes = 1.0;
  for (var nth = 0u; nth < u32(room.counts.y); nth++) {
    let middle = room.screens[nth * 2u].xyz;
    let out = vec3f(room.screens[nth * 2u + 1u].x, 0.0, room.screens[nth * 2u + 1u].y);
    let before = dot(lamp.at - middle, out);
    let behind = dot(at - middle, out);
    if (before * behind >= 0.0) {
      continue;
    }
    let share = before / (before - behind);
    let met = mix(lamp.at, at, share) - middle;
    let on = vec2f(dot(met, vec3f(out.z, 0.0, -out.x)), met.y);
    let blur = max(lamp.flame * (1.0 - share) + pixel * share, ${f(L.leastBlur)});
    let inner = vec2f(${f(halfWide)}, ${f(halfTall)}) - abs(on);
    let toFrame = min(inner.x, inner.y);
    let inFrame = blurredEdge(toFrame + ${f(SCREEN_SIZE.post)}, blur);
    if (inFrame <= 0.0) {
      continue;
    }
    let open = lathsOpen(on, ${f(SCREEN_LATTICE.pitch)}, ${f(SCREEN_LATTICE.lath / SCREEN_LATTICE.pitch)}, ${lathsWay(SCREEN_LATTICE)}, blur);
    passes *= 1.0 - inFrame + inFrame * blurredEdge(toFrame, blur) * open;
  }
  return passes;
}

fn pastDish(at: vec3f, lamp: RoomLamp) -> f32 {
  let falls = lamp.at.y - at.y;
  if (lamp.dish.y <= 0.0 || falls <= lamp.dish.x) {
    return 1.0;
  }
  let out = distance(at.xz, lamp.at.xz) * lamp.dish.x / falls;
  let soft = lamp.flame + ${f(L.dishSoft)};
  return smoothstep(lamp.dish.y - soft, lamp.dish.y + soft, out);
}

fn pastCageOf(way: vec3f, metres: f32, lamp: RoomLamp, pixel: f32) -> f32 {
  let faces = normalize(lamp.faces);
  let turned = vec3f(dot(way.xz, faces), way.y, dot(way.xz, vec2f(faces.y, -faces.x)));
  let size = abs(turned);
  let most = max(size.x, max(size.y, size.z));
  if (turned.y == -most || metres * most < ${f(CAGE.half)}) {
    return select(1.0, 0.0, turned.y == -most);
  }
  let met = turned / most * ${f(CAGE.half)};
  let on = select(select(met.xy, met.zy, size.x == most), met.xz, size.y == most);
  let share = ${f(CAGE.half)} / (metres * most);
  let blur = max(lamp.flame * (1.0 - share) + pixel * share, ${f(L.leastBlur * 0.25)});
  let edge = ${f(CAGE.half - CAGE.post)} - max(abs(on.x), abs(on.y));
  return blurredEdge(edge, blur) * lathsOpen(on, ${f(LANTERN_LATTICE.pitch)}, ${f(LANTERN_LATTICE.lath / LANTERN_LATTICE.pitch)}, ${lathsWay(LANTERN_LATTICE)}, blur);
}

fn lampOn(nth: u32, at: vec3f, n: vec3f, pixel: f32) -> LampLight {
  let lamp = roomLamp(nth);
  let away = lamp.at - at;
  let square = dot(away, away);
  let metres = sqrt(square);
  let way = away / max(metres, 1e-3);
  let left = 1.0 - square * ${f(1 / L.reaches ** 2)};
  if (left <= 0.0) {
    return LampLight(vec3f(0.0), way);
  }
  let bare = flameReaches(lamp.power * ${f(L.gain)}, square, ${f(L.near)}) * left * left - ${f(L.faintest)};
  if (bare <= 0.0 || dot(n, way) <= ${f(-L.wraps)}) {
    return LampLight(vec3f(0.0), way);
  }
  let isCaged = lamp.dish.y < 0.0;
  var passes = pastDish(at, lamp);
  if (isCaged) {
    passes *= pastCageOf(-way, metres, lamp, pixel);
  } else if (dot(lamp.faces, lamp.faces) > 0.5) {
    passes *= mix(${f(L.tin.back)}, 1.0, smoothstep(${f(L.tin.from)}, ${f(L.tin.to)}, dot(-way.xz, lamp.faces)));
  }
  if (passes > 0.003) {
    passes *= pastScreens(at, lamp, pixel);
  }
  return LampLight(lamp.tint * bare * passes, way);
}

fn lasersOn(at: vec3f, pixel: f32) -> vec3f {
  var shone = vec3f(0.0);
  for (var nth = 0u; nth < u32(room.counts.z); nth++) {
    let laser = roomLaser(nth);
    shone += laser.tint.rgb * laserOn(laser, room.heart.xyz, at, pixel);
  }
  return shone * ${f(L.laser)};
}

fn lampsShone(at: vec3f, n: vec3f, pixel: f32) -> vec3f {
  var shone = vec3f(0.0);
  for (var nth = 0u; nth < u32(room.counts.x); nth++) {
    let lit = lampOn(nth, at, n, pixel);
    shone += lit.light * max((dot(n, lit.way) + ${f(L.wraps)}) * ${f(1 / (1 + L.wraps))}, 0.0);
  }
  return shone;
}

fn roomGlow(at: vec3f, n: vec3f, pixel: f32) -> vec3f {
  let share = roomReaches(at);
  if (share <= 0.0) {
    return vec3f(0.0);
  }
  let lamps = lampsShone(at, n, pixel);
  if (n.y <= 0.0) {
    return lamps * share;
  }
  return (lamps + lasersOn(at, pixel) * n.y) * share;
}
`;

export const ROOM_REACH = LANTERN_ROOM.reach;
