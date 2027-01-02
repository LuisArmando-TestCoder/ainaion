/** @central What one sees through a window in the wall of the rift, and the light that comes out of it. Behind every window lies a room of its own, found by following the look through the thickness of the wall, past the frame and the glass, to walls, boards, table, bed and books, all lit by the one lantern that hangs there and shaded from it by what stands between. The same lantern, room and frame decide what shines outside, so a bar that hides the lantern from a spot also shades that spot. All places are seen from the window: x along the wall, y up from the sill, z into the wall. */
import { SHUT_SIZE } from '../../world/cave/book-measures.ts';
import { ROOM_BEHIND, WINDOW_SHAPE } from '../../world/roots/window-shape.ts';
import { CUT_STONE_GRAMMAR, layeredWgsl, PLASTER_GRAMMAR, TIMBER_GRAMMAR } from '../../mappings/textures/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WINDOW_ROOM = {
  frame: { edge: 0.05, bar: 0.02, thick: 0.045, crossesAt: 0.52, wood: [0.13, 0.075, 0.04] },
  glass: { ripples: 0.012, tint: [0.96, 0.93, 0.82], headOn: 0.04 },
  lamp: { power: 9.5, round: 0.085, shines: 24, near: 0.12, colour: [1, 0.6, 0.29], cord: 0.007, glows: 0.9 },
  bounce: 0.13,
  plaster: [0.66, 0.55, 0.41],
  panels: { upTo: 0.95, every: 0.24, colour: [0.27, 0.15, 0.075] },
  boards: { every: 0.19, colour: [0.32, 0.19, 0.1] },
  beams: { every: 0.8, wide: 0.17, colour: [0.2, 0.115, 0.06] },
  rug: { reach: [0.95, 0.75], colours: [[0.42, 0.09, 0.06], [0.1, 0.2, 0.27], [0.16, 0.24, 0.1]] },
  curtains: { share: 0.62, behind: 0.09, passes: 0.34, colours: [[0.62, 0.2, 0.12], [0.66, 0.56, 0.4], [0.22, 0.33, 0.28]] },
  books: { every: SHUT_SIZE.thick + 0.002 },
  wood: [0.36, 0.2, 0.1],
  linen: [0.68, 0.62, 0.52],
  reveal: [0.2, 0.18, 0.15],
  layers: { finest: 0.0015, deepens: 1.4 },
  blurs: [0.05, 0.4],
  mean: [6.6, 3, 1],
} as const;

const W = WINDOW_ROOM;
const S = WINDOW_SHAPE;
const R = ROOM_BEHIND;
const three = (colours: readonly (readonly number[])[]): string => `array<vec3f, 3>(${colours.map(vec3).join(', ')})`;

export const WINDOW_ROOM_WGSL = `
${layeredWgsl('roomTimberGrown', TIMBER_GRAMMAR)}${layeredWgsl('roomPlasterGrown', PLASTER_GRAMMAR)}${layeredWgsl('roomCutGrown', CUT_STONE_GRAMMAR)}
const WINDOW_THINGS = 6;

struct WindowRoom {
  low: vec3f,
  high: vec3f,
  lamp: vec3f,
  half: f32,
  tall: f32,
  dice: f32,
  side: f32,
}

struct Box {
  low: vec3f,
  high: vec3f,
}

struct RoomSpot {
  metres: f32,
  normal: vec3f,
  colour: vec3f,
}

fn diceOfRoom(dice: f32, nth: f32) -> f32 {
  return fract(sin(dice * 78.233 + nth * 12.9898) * 437.585);
}

fn windowRoom(dice: f32, size: f32, aside: vec2f) -> WindowRoom {
  let low = vec3f(-aside.x, ${f(R.floor)}, ${f(S.wall)});
  let high = vec3f(aside.y, ${f(R.ceiling)}, ${f(S.wall)} + mix(${f(R.deep[0])}, ${f(R.deep[1])}, diceOfRoom(dice, 1.0)));
  let side = select(-1.0, 1.0, diceOfRoom(dice, 2.0) > 0.5);
  let lamp = vec3f(mix(low.x, high.x, 0.5 + 0.14 * side), ${f(R.ceiling)} - mix(${f(R.lampHangs[0])}, ${f(R.lampHangs[1])}, diceOfRoom(dice, 3.0)), mix(low.z, high.z, 0.5));
  return WindowRoom(low, high, lamp, ${f(S.half)} * size, ${f(S.tall)} * size, dice, side);
}

fn inOpening(room: WindowRoom, q: vec2f) -> f32 {
  let spring = room.tall - room.half;
  if (q.y > spring) {
    return room.half - length(vec2f(q.x, q.y - spring));
  }
  return min(room.half - abs(q.x), q.y);
}

fn frameAt(room: WindowRoom, q: vec2f, soft: f32) -> f32 {
  let bars = min(abs(q.x), abs(q.y - ${f(W.frame.crossesAt)} * room.tall)) - ${f(W.frame.bar)};
  let beside = min(inOpening(room, q) - ${f(W.frame.edge)}, bars);
  return 1.0 - smoothstep(-soft, soft, beside);
}

fn opensToward(room: WindowRoom, eye: vec3f, there: vec3f, lampWide: f32) -> f32 {
  if (eye.z >= 0.0) {
    return 0.0;
  }
  let way = there - eye;
  let face = eye + way * (-eye.z / way.z);
  let glass = eye + way * ((${f(S.glassAt)} - eye.z) / way.z);
  let soft = 0.012 + lampWide * (${f(S.glassAt)} - eye.z) / way.z;
  return smoothstep(-soft, soft, inOpening(room, face.xy)) * (1.0 - frameAt(room, glass.xy, soft)) * smoothstep(-soft, soft, inOpening(room, glass.xy));
}

fn thingIn(room: WindowRoom, which: i32) -> Box {
  let ground = room.low.y;
  let middle = vec2f(room.lamp.x, room.lamp.z);
  let wall = select(room.low.x, room.high.x, room.side < 0.0);
  let shelf = mix(room.low.x, room.high.x, 0.5 - 0.2 * room.side);
  switch (which) {
    case 0: { return Box(vec3f(middle.x - 0.48, ground + 0.72, middle.y - 0.34), vec3f(middle.x + 0.48, ground + 0.77, middle.y + 0.34)); }
    case 1: { return Box(vec3f(middle.x - 0.42, ground, middle.y - 0.27), vec3f(middle.x - 0.36, ground + 0.72, middle.y + 0.27)); }
    case 2: { return Box(vec3f(middle.x + 0.36, ground, middle.y - 0.27), vec3f(middle.x + 0.42, ground + 0.72, middle.y + 0.27)); }
    case 3: { return Box(vec3f(shelf - 0.45, ground, room.high.z - 0.28), vec3f(shelf + 0.45, ground + 1.95, room.high.z)); }
    case 4: { return Box(vec3f(min(wall, wall + 0.75 * room.side), ground, room.high.z - 1.9), vec3f(max(wall, wall + 0.75 * room.side), ground + 0.46, room.high.z)); }
    default: { return Box(vec3f(middle.x - ${f(0.04 + SHUT_SIZE.tall / 2)}, ground + 0.77, middle.y - ${f(SHUT_SIZE.deep / 2)}), vec3f(middle.x + ${f(SHUT_SIZE.tall / 2 - 0.04)}, ground + ${f(0.77 + SHUT_SIZE.thick)}, middle.y + ${f(SHUT_SIZE.deep / 2)})); }
  }
}

fn throughBox(eye: vec3f, over: vec3f, box: Box) -> vec2f {
  let one = (box.low - eye) * over;
  let other = (box.high - eye) * over;
  let enters = min(one, other);
  let leaves = max(one, other);
  return vec2f(max(max(enters.x, enters.y), enters.z), min(min(leaves.x, leaves.y), leaves.z));
}

fn overWay(way: vec3f) -> vec3f {
  return 1.0 / select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
}

fn faceOf(p: vec3f, box: Box) -> vec3f {
  let away = (p - 0.5 * (box.low + box.high)) / (0.5 * (box.high - box.low));
  let size = abs(away);
  if (size.x > size.y && size.x > size.z) {
    return vec3f(sign(away.x), 0.0, 0.0);
  }
  return select(vec3f(0.0, 0.0, sign(away.z)), vec3f(0.0, sign(away.y), 0.0), size.y > size.z);
}

fn seamAt(along: f32, every: f32, wide: f32) -> f32 {
  let apart = abs(fract(along / every) - 0.5) * every;
  return smoothstep(0.5 * every - 0.012 - wide, 0.5 * every - 0.004, apart) * clamp(1.0 - wide / (0.4 * every), 0.0, 1.0);
}

fn booksAt(p: vec2f, dice: f32, wide: f32) -> vec3f {
  let shelf = floor(p.y / 0.36);
  let high = fract(p.y / 0.36) * 0.36;
  let nth = floor(p.x / ${f(W.books.every)});
  let own = diceOfRoom(dice, nth + shelf * 31.0);
  let isBook = high > 0.03 && high < 0.03 + ${f(SHUT_SIZE.tall)} && own > 0.14;
  let cloth = mix(mix(vec3f(0.4, 0.1, 0.06), vec3f(0.12, 0.2, 0.24), step(0.4, fract(own * 7.0))), vec3f(0.5, 0.38, 0.18), step(0.72, fract(own * 13.0)));
  let row = select(select(vec3f(0.035, 0.02, 0.012), cloth * (0.6 + 0.6 * own), isBook), ${vec3(W.wood)} * 0.8, high < 0.03);
  return mix(row, vec3f(0.16, 0.1, 0.06), smoothstep(0.02, 0.07, wide));
}

fn roomSpot(p: vec3f, n: vec3f, wide: f32) -> Spot {
  let pixel = max(wide, ${f(W.layers.finest)});
  let along = normalize(cross(n, vec3f(0.31, 0.17, 0.94)));
  return Spot(p, along * pixel, cross(n, along) * pixel);
}

fn roomTimber(p: vec3f, n: vec3f, wide: f32, dice: f32) -> vec3f {
  let grown = roomTimberGrown(roomSpot(p.yzx + vec3f(0.3, 0.2, 0.0) * (1.0 + dice), n.yzx, wide), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.0, 0.4, 0.5);
  return pow(grown.tone, vec3f(${f(W.layers.deepens)}));
}

fn roomPlaster(p: vec3f, n: vec3f, wide: f32, dice: f32) -> vec3f {
  let grown = roomPlasterGrown(roomSpot(p + dice * 9.0, n, wide), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.1, 0.2, 0.6);
  return pow(grown.tone, vec3f(${f(W.layers.deepens)}));
}

fn thingPaint(which: i32, p: vec3f, n: vec3f, box: Box, dice: f32, wide: f32) -> vec3f {
  if (which == 3 && n.z < -0.5 && p.x > box.low.x + 0.04 && p.x < box.high.x - 0.04) {
    return booksAt(p.xy - box.low.xy, dice, wide);
  }
  if (which == 4 && p.y > box.low.y + 0.2) {
    let isPillow = p.z > box.high.z - 0.4;
    return select(${three(W.rug.colours)}[i32(diceOfRoom(dice, 5.0) * 2.99)] * 1.3, ${vec3(W.linen)}, isPillow);
  }
  if (which == 5) {
    return ${vec3(W.linen)} * 0.9;
  }
  return ${vec3(W.wood)} * roomTimber(p, n, wide, dice);
}

fn wallPaint(room: WindowRoom, p: vec3f, n: vec3f, wide: f32) -> vec3f {
  if (n.y > 0.5) {
    let boards = ${vec3(W.boards.colour)} * roomTimber(p.zyx, n.zyx, wide, room.dice) * (1.0 - 0.7 * seamAt(p.x, ${f(W.boards.every)}, wide));
    let off = abs(p.xz - room.lamp.xz) / vec2f(${W.rug.reach.map(f).join(', ')});
    let edge = max(off.x, off.y);
    let rug = ${three(W.rug.colours)}[i32(room.dice * 2.99)] * select(1.0, 1.9, edge > 0.84 && edge < 0.91);
    return select(boards, rug * (0.72 + 0.56 * grainAt(p * 1.7 + room.dice * 9.0)), edge < 1.0);
  }
  if (n.y < -0.5) {
    let beam = abs(fract((p.z - room.low.z) / ${f(W.beams.every)}) - 0.5) * ${f(W.beams.every)};
    return mix(${vec3(W.beams.colour)} * roomTimber(p, n, wide, room.dice), ${vec3(W.plaster)} * 0.8 * roomPlaster(p, n, wide, room.dice), smoothstep(${f(W.beams.wide / 2)}, ${f(W.beams.wide / 2)} + 0.01 + wide, beam));
  }
  let along = select(p.x, p.z, abs(n.x) > 0.5);
  let high = p.y - room.low.y;
  if (high >= ${f(W.panels.upTo)}) {
    return ${vec3(W.plaster)} * roomPlaster(p, n, wide, room.dice);
  }
  return ${vec3(W.panels.colour)} * roomTimber(p.yxz, n.yxz, wide, room.dice) * (1.0 - 0.6 * seamAt(along, ${f(W.panels.every)}, wide)) * select(1.0, 1.5, high > ${f(W.panels.upTo - 0.06)});
}

fn metInRoom(room: WindowRoom, eye: vec3f, way: vec3f, wide: f32) -> RoomSpot {
  let over = overWay(way);
  let hull = Box(room.low, room.high);
  var metres = throughBox(eye, over, hull).y;
  var which = -1;
  for (var nth = 0; nth < WINDOW_THINGS; nth++) {
    let through = throughBox(eye, over, thingIn(room, nth));
    if (through.x > 0.0 && through.x < through.y && through.x < metres) {
      metres = through.x;
      which = nth;
    }
  }
  let p = eye + way * metres;
  if (which < 0) {
    let n = -faceOf(p, hull);
    return RoomSpot(metres, n, wallPaint(room, p, n, wide));
  }
  let box = thingIn(room, which);
  let n = faceOf(p, box);
  return RoomSpot(metres, n, thingPaint(which, p, n, box, room.dice, wide));
}

fn lanternOn(room: WindowRoom, p: vec3f, n: vec3f) -> f32 {
  let toLamp = room.lamp - p;
  let square = dot(toLamp, toLamp);
  let way = toLamp / sqrt(square);
  let faces = max(dot(n, way), 0.0);
  if (faces <= 0.0) {
    return 0.0;
  }
  let over = overWay(way);
  for (var nth = 0; nth < WINDOW_THINGS; nth++) {
    let through = throughBox(p + n * 0.004, over, thingIn(room, nth));
    if (through.x < through.y && through.y > 0.0 && through.x * through.x < square) {
      return 0.0;
    }
  }
  return faces / (square + ${f(W.lamp.near)});
}

fn litInRoom(room: WindowRoom, p: vec3f, n: vec3f, colour: vec3f) -> vec3f {
  return colour * ${vec3(W.lamp.colour)} * ${f(W.lamp.power)} * (lanternOn(room, p, n) + ${f(W.bounce)} * (1.0 + 0.35 * n.y));
}

fn drapesAt(room: WindowRoom, p: vec2f) -> f32 {
  let up = clamp(p.y / room.tall, 0.0, 1.2);
  let tied = 0.34;
  let gathered = select(smoothstep(tied, 1.1, up), 0.35 * smoothstep(tied, 0.0, up), up < tied);
  return abs(p.x) - room.half * mix(0.86, 0.3, gathered);
}

fn beyondGlass(room: WindowRoom, eye: vec3f, way: vec3f, wide: f32) -> vec3f {
  if (diceOfRoom(room.dice, 6.0) < ${f(W.curtains.share)}) {
    let p = eye + way * ((${f(S.wall + W.curtains.behind)} - eye.z) / way.z);
    if (drapesAt(room, p.xy) > 0.0 && p.y < room.tall + 0.25 && p.y > -0.3) {
      let folds = 0.72 + 0.28 * sin(p.x * 95.0 + 3.0 * sin(p.y * 4.0)) * clamp(1.0 - wide * 25.0, 0.0, 1.0);
      let toLamp = room.lamp - p;
      let cloth = ${three(W.curtains.colours)}[i32(diceOfRoom(room.dice, 7.0) * 2.99)];
      return cloth * folds * ${vec3(W.lamp.colour)} * ${f(W.lamp.power * W.curtains.passes)} * (1.0 / (dot(toLamp, toLamp) + ${f(W.lamp.near)}) + ${f(W.bounce)});
    }
  }
  let met = metInRoom(room, eye, way, wide);
  let toLamp = room.lamp - eye;
  let nearest = dot(toLamp, way);
  let off = length(toLamp - way * nearest);
  let isBefore = nearest < met.metres;
  var seen = litInRoom(room, eye + way * met.metres, met.normal, met.colour);
  let level = max(length(way.xz), 1e-4);
  let toCord = dot(toLamp.xz, way.xz) / (level * level);
  let cord = eye + way * toCord;
  let besideCord = distance(cord.xz, room.lamp.xz);
  let cordWide = ${f(W.lamp.cord)};
  if (cord.y > room.lamp.y && cord.y < room.high.y && toCord > 0.0) {
    seen = mix(seen, vec3f(0.03, 0.015, 0.006), (1.0 - smoothstep(cordWide, cordWide + wide + 0.002, besideCord)) * min(1.0, cordWide / max(wide, 1e-4)));
  }
  let globe = 1.0 - smoothstep(${f(W.lamp.round)} - 0.01 - wide, ${f(W.lamp.round)} + wide, off);
  let glow = 0.035 / (off * off + 0.02);
  return seen + select(0.0, 1.0, isBefore) * ${vec3(W.lamp.colour)} * (globe * ${f(W.lamp.shines)} + glow * ${f(W.lamp.glows)});
}

fn throughWindow(room: WindowRoom, eye: vec3f, way: vec3f, wide: f32, day: vec3f, mirrored: vec3f) -> vec3f {
  if (way.z < 0.01) {
    return vec3f(0.0);
  }
  let spring = room.tall - room.half;
  var leaves = 1e5;
  var facing = vec3f(0.0, 1.0, 0.0);
  if (way.y < -1e-5) {
    leaves = -eye.y / way.y;
  }
  let toSide = select(1e5, (sign(way.x) * room.half - eye.x) / way.x, abs(way.x) > 1e-5);
  if (toSide < leaves && eye.y + way.y * toSide <= spring) {
    leaves = toSide;
    facing = vec3f(-sign(way.x), 0.0, 0.0);
  }
  let q = vec2f(eye.x, eye.y - spring);
  let a = max(dot(way.xy, way.xy), 1e-9);
  let b = dot(q, way.xy);
  let round = (-b + sqrt(max(b * b - a * (dot(q, q) - room.half * room.half), 0.0))) / a;
  if (round < leaves && q.y + way.y * round > 0.0) {
    leaves = round;
    facing = vec3f(-(q + way.xy * round) / room.half, 0.0);
  }
  let toGlass = (${f(S.glassAt)} - eye.z) / way.z;
  if (leaves < toGlass) {
    let hewn = roomCutGrown(roomSpot(eye + way * leaves + room.dice * 7.0, facing, wide), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), 0.2, 0.1, 0.5);
    let stone = ${vec3(W.reveal)} * pow(hewn.tone, vec3f(${f(W.layers.deepens)}));
    let deep = (eye.z + way.z * leaves) / ${f(S.glassAt)};
    return stone * (day * (1.0 - 0.6 * deep) + ${vec3(W.lamp.colour)} * ${f(W.lamp.power)} * 0.32 * deep * deep);
  }
  let glass = eye + way * toGlass;
  let soft = 0.003 + wide;
  let wood = ${vec3(W.frame.wood)} * roomTimber(glass, vec3f(0.0, 0.0, -1.0), wide, room.dice);
  let front = frameAt(room, glass.xy, soft);
  let inner = eye + way * (toGlass + ${f(W.frame.thick)} / way.z);
  let within = max(frameAt(room, inner.xy, soft), 0.0);
  var seen = vec3f(0.0);
  if (front < 1.0) {
    if (leaves < (${f(S.wall)} - eye.z) / way.z) {
      seen = litInRoom(room, eye + way * leaves, facing, ${vec3(W.plaster)});
    } else {
      let waves = vec2f(grainAt(vec3f(glass.xy * 0.9, room.dice * 5.0)), grainAt(vec3f(glass.yx * 0.9, room.dice * 3.0))) - 0.5;
      seen = beyondGlass(room, glass, normalize(way + vec3f(waves * ${f(W.glass.ripples)}, 0.0)), wide);
    }
    seen = mix(seen, ${vec3(W.mean)}, smoothstep(${W.blurs.map(f).join(', ')}, wide));
    seen = mix(seen, wood * ${vec3(W.lamp.colour)} * ${f(W.lamp.power)} * 0.9, within);
    let grazes = ${f(W.glass.headOn)} + ${f(1 - W.glass.headOn)} * pow(max(1.0 - way.z, 0.0), 5.0);
    seen = seen * ${vec3(W.glass.tint)} * (1.0 - grazes) + mirrored * grazes;
  }
  return mix(seen, wood * day, front);
}
`;
