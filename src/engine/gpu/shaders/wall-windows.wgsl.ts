/** @central The windows of the villages in the walls of the rift. The stone round each is cut and laid, and its opening shows the room behind it. What shines out of it is measured from that room: the open window lights what stands before it as evenly as a pane of its size would, the lantern throws the shape of the window as far as nothing hides it, and both light up the haze on their way. A lit pane carries farther through the haze than bare stone, so a village is found from afar by its windows. A window of a hotel burns brighter the farther one stands from it, so its room stays clear to the eye that looks in. Behind the face of a window it lights nothing. The light is that of the lit windows of every planet; deep in the rift it is dusk all day, so the lanterns never go out there. */
import { LIT_WINDOWS, LIT_WINDOWS_WGSL } from '../../techniques/index.ts';
import { WINDOW_PART } from '../../mesh/roots/window-frame.ts';
import { WINDOW_SHAPE } from '../../world/roots/window-shape.ts';
import { RIFT_HAZE_WGSL } from './rift-haze.wgsl.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { CUT_STONE_GRAMMAR, GROWN_WGSL, heapedKitWgsl, layeredWgsl, RINGS_WGSL, THRIFT_WGSL } from '../../mappings/textures/index.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { INTERLEAVED_WGSL, SCREEN_WGSL } from './screen.wgsl.ts';
import { WINDOW_ROOM, WINDOW_ROOM_WGSL } from './window-room.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const WALL_WINDOWS = {
  duskAt: 0.1,
  dimmest: 0.45,
  seen: 210,
  ofHotels: { near: 0.6, afar: 2.4, from: [5, 32] },
  stone: { colour: [0.125, 0.115, 0.1], blocks: 7, courses: 3, joint: 0.012, open: 0.8, damp: 0.35, aged: 0.6, thriftiest: 2, deepens: 1.5 },
  comesForward: { from: 60, to: 125, metres: 2.5 },
  shines: { reach: 5.5, rock: [0.2, 0.17, 0.14], pane: 5.5, beam: 3.4, lampWide: 0.09, evenly: 0.22, nearest: 0.12 },
  throughHaze: { share: 0.6, before: 3 },
  haze: { steps: 5, stepsAfar: 3, afar: 18, pane: 0.22, beam: 0.09, evenly: 0.16, clearNear: { share: 0.3, ofHotels: { near: 0.06, afar: 0.5 }, within: [2, 14] } },
} as const;

const W = WALL_WINDOWS;
const { shines, haze, stone } = WALL_WINDOWS;

const SHARED_WGSL = `
${ROOTS_COMMON_WGSL}
${LIT_WINDOWS_WGSL}
${GRADIENT_NOISE_WGSL}
${heapedKitWgsl({ grit: 'grit', sampler: 'grainSampler' })}${RINGS_WGSL}${GROWN_WGSL}
${WINDOW_ROOM_WGSL}

fn lanternBurns(dice: f32) -> vec3f {
  return paneLight(vec3f(min(roots.sunWay.y, ${f(W.duskAt)}), 0.0, 0.0), vec3f(1.0, 0.0, 0.0), frame.camera.w, dice * 40.0) * (${f(W.dimmest)} + ${f(1 - W.dimmest)} * fract(dice * 7.31));
}

fn windowAxes(world: vec3f, out: vec2f) -> mat3x3f {
  let up = normalize(world);
  let level = rootsTurned(vec3f(out.x, 0.0, out.y));
  let ahead = normalize(level - up * dot(level, up));
  let aside = rootsTurned(vec3f(-out.y, 0.0, out.x));
  return mat3x3f(normalize(aside - up * dot(aside, up) - ahead * dot(aside, ahead)), up, -ahead);
}
`;

const ROW_WGSL = `
  @location(0) at: vec4f,
  @location(1) face: vec4f,
  @location(2) room: vec4f,`;

export const WALL_WINDOW_WGSL = `
${SHARED_WGSL}
${THRIFT_WGSL}${layeredWgsl('frameStone', CUT_STONE_GRAMMAR)}
struct FrameOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec3f,
  @location(1) local: vec3f,
  @location(2) @interpolate(flat) facing: vec3f,
  @location(3) @interpolate(flat) part: f32,
  @location(4) @interpolate(flat) at: vec4f,
  @location(5) @interpolate(flat) face: vec4f,
  @location(6) @interpolate(flat) aside: vec2f,
  @location(7) @interpolate(flat) showsRoom: f32,
}

struct WindowRow {${ROW_WGSL}
}

@vertex
fn frameVertex(row: WindowRow, @location(3) corner: vec4f, @location(4) facing: vec3f, @location(5) part: f32) -> FrameOut {
  let out = row.face.xy;
  let size = row.face.z;
  let stands = mix(row.face.w, row.room.x, corner.z) + corner.w * size;
  let spot = vec3f(corner.xy * size, row.face.w - stands);
  let local = row.at.xyz + vec3f(-out.y, 0.0, out.x) * spot.x + vec3f(0.0, spot.y, 0.0) + vec3f(out.x, 0.0, out.y) * stands;
  let world = rootsWorld(local);
  let toEye = frame.camera.xyz - world;
  let away = length(toEye);
  let forward = toEye / max(away, 1e-3) * ${f(W.comesForward.metres)} * smoothstep(${f(W.comesForward.from)}, ${f(W.comesForward.to)}, away);
  return FrameOut(frame.viewProjection * vec4f(world + forward, 1.0), spot, local, facing, part, row.at, row.face, row.room.yz, row.room.w);
}

fn blockSeam(spot: vec2f, size: f32, wide: f32) -> f32 {
  let spring = ${f(WINDOW_SHAPE.tall - WINDOW_SHAPE.half)} * size;
  let isArch = spot.y > spring;
  let turn = atan2(spot.y - spring, spot.x) / 3.14159265 * ${f(stone.blocks)};
  let along = select(spot.y / spring * ${f(stone.courses)}, turn, isArch);
  let metres = select(spring / ${f(stone.courses)}, length(vec2f(spot.x, spot.y - spring)) * 3.14159265 / ${f(stone.blocks)}, isArch);
  let apart = abs(fract(along + 0.5) - 0.5) * metres;
  return (1.0 - smoothstep(${f(stone.joint * 0.5)}, ${f(stone.joint)} + wide, apart)) * min(1.0, ${f(stone.joint)} / max(wide, 1e-4));
}

fn cutStone(lying: Spot, flat: vec3f, spot: vec3f, size: f32, wide: f32) -> vec3f {
  let local = lying.at;
  let thrift = min(thriftOf(wide), ${f(stone.thriftiest)});
  let grown = frameStone(thriftily(lying, thrift), Threads(0.0, 0.0, vec2f(0.0), vec2f(0.0)), ${f(stone.damp)}, 0.0, ${f(stone.aged)});
  let n = tippedBy(grown.climbs / thrift, flat, lying.across, lying.down);
  let paint = ${vec3(stone.colour)} * pow(grown.tone, vec3f(${f(stone.deepens)})) * (1.0 - 0.75 * blockSeam(spot.xy, size, wide));
  return paint * (litByMist(n, ${f(stone.open)}) + litFromAbove(n, local, ${f(stone.open)}, sunAt(local)));
}

@fragment
fn frameFragment(in: FrameOut) -> @location(0) vec4f {
  let wide = length(fwidth(in.spot)) * 0.5;
  let lying = Spot(in.local, dpdx(in.local), dpdy(in.local));
  let isOpening = in.part >= ${f(WINDOW_PART.opening - 0.5)};
  if (cutAway(rootsWorld(in.local)) || (isOpening && in.showsRoom > 0.5)) {
    discard;
    return vec4f(0.0);
  }
  let out = in.face.xy;
  let n = vec3f(-out.y, 0.0, out.x) * in.facing.x + vec3f(0.0, in.facing.y, 0.0) - vec3f(out.x, 0.0, out.y) * in.facing.z;
  if (!isOpening) {
    return vec4f(cutStone(lying, normalize(n), in.spot, in.face.z, wide), 1.0);
  }
  let world = rootsWorld(in.local);
  let way = normalize(world - frame.camera.xyz) * windowAxes(world, out);
  if (way.z < 0.0) {
    discard;
    return vec4f(0.0);
  }
  let room = windowRoom(in.at.w, in.face.z, in.aside);
  let day = litByMist(n, ${f(stone.open)}) + litFromAbove(n, in.local, ${f(stone.open)}, 0.0);
  let burns = lanternBurns(in.at.w);
  let lit = max(burns.r / ${f(LIT_WINDOWS.pane)}, 0.05);
  let mirrored = mistToward(reflect(normalize(in.local - roots.eye.xyz), n));
  return vec4f(throughWindow(room, vec3f(in.spot.xy, 0.0), way, wide, day / lit, mirrored / lit) * lit, 1.0);
}
`;

export const WINDOW_SHINE_WGSL = `
${SHARED_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${INTERLEAVED_WGSL}
${RIFT_HAZE_WGSL}

struct ShineOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) at: vec4f,
  @location(1) @interpolate(flat) face: vec4f,
  @location(2) @interpolate(flat) aside: vec2f,
  @location(3) @interpolate(flat) passes: f32,
  @location(4) @interpolate(flat) burns: f32,
  @location(5) @interpolate(flat) veil: f32,
}

struct WindowRow {${ROW_WGSL}
}

const WINDOW_MEAN = ${vec3(WINDOW_ROOM.mean)} / ${vec3(LIT_WINDOWS.warm)};
const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn veilBefore(isHotel: bool, away: f32, outside: f32) -> f32 {
  let veils = select(vec2f(${f(haze.clearNear.share)}, 1.0), vec2f(${f(haze.clearNear.ofHotels.near)}, ${f(haze.clearNear.ofHotels.afar)}), isHotel);
  return select(1.0, 0.0, isHotel && outside < 0.0) * mix(veils.x, veils.y, smoothstep(${haze.clearNear.within.map(f).join(', ')}, away));
}

fn openingFace(at: vec4f, face: vec4f) -> vec3f {
  return at.xyz + vec3f(face.x, 0.0, face.y) * face.w;
}

@vertex
fn shineVertex(@builtin(vertex_index) vertex: u32, row: WindowRow) -> ShineOut {
  let middle = openingFace(row.at, row.face);
  let world = rootsWorld(middle);
  let toEye = frame.camera.xyz - world;
  let away = length(toEye);
  let facing = toEye / max(away, 1e-3);
  let right = normalize(cross(normalize(world), facing));
  let over = cross(facing, right);
  let corner = CORNERS[vertex] * ${f(shines.reach)};
  let nearer = facing * min(${f(shines.reach)}, 0.8 * away);
  let passes = exp(-${f(W.throughHaze.share)} * hazeBefore(middle)) * (1.0 - smoothstep(${f(W.seen * 0.8)}, ${f(W.seen)}, away)) * select(1.0, 0.0, cutAway(world));
  let clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world + nearer + right * corner.x + over * corner.y, 1.0), passes > 0.01);
  let isHotel = row.room.w > 0.5;
  let burns = select(1.0, mix(${f(W.ofHotels.near)}, ${f(W.ofHotels.afar)}, smoothstep(${W.ofHotels.from.map(f).join(', ')}, away)), isHotel);
  let outside = dot((rootsLocal(frame.camera.xyz) - middle).xz, row.face.xy);
  return ShineOut(clip, row.at, row.face, row.room.yz, passes, burns, veilBefore(isHotel, away, outside));
}

fn fadesOut(square: f32) -> f32 {
  let left = max(1.0 - square / ${f(shines.reach ** 2)}, 0.0);
  return left * left;
}

fn paneToward(room: WindowRoom, p: vec3f, evenly: f32) -> vec4f {
  let toPane = vec3f(clamp(p.x, -room.half, room.half) * 0.5, clamp(p.y, 0.0, room.tall) * 0.5 + 0.25 * room.tall, 0.0) - p;
  let square = dot(toPane, toPane);
  let way = toPane / sqrt(max(square, 1e-4));
  let open = 1.7 * room.half * room.tall;
  let gives = mix(max(way.z, 0.0), 1.0, evenly) * smoothstep(-0.05, 0.12, -p.z);
  return vec4f(way, gives * open / (3.14159265 * square + open + ${f(shines.nearest)}) * fadesOut(square));
}

fn lanternToward(room: WindowRoom, p: vec3f) -> vec4f {
  let toLamp = room.lamp - p;
  let square = dot(toLamp, toLamp);
  return vec4f(toLamp / sqrt(square), opensToward(room, p, room.lamp, ${f(shines.lampWide)}) / (1.0 + 0.25 * square) * fadesOut(dot(p, p)));
}

@fragment
fn shineFragment(in: ShineOut) -> @location(0) vec4f {
  let uv = in.clip.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let depth = textureLoad(sceneDepth, vec2i(in.clip.xy), 0);
  let way = normalize(unproject(ndc, 0.0001) - frame.camera.xyz);
  let met = unproject(ndc, max(depth, 1e-7)) - frame.camera.xyz;
  let slope = cross(dpdx(met), dpdy(met));
  let opening = rootsWorld(openingFace(in.at, in.face));
  let axes = windowAxes(opening, in.face.xy);
  let eye = (frame.camera.xyz - opening) * axes;
  let toward = way * axes;
  let room = windowRoom(in.at.w, in.face.z, in.aside);
  let burns = lanternBurns(in.at.w) * in.burns;
  let metres = select(1e6, length(met), depth > 0.0);
  var light = vec3f(0.0);
  if (depth > 0.0) {
    let spot = eye + toward * metres;
    let turned = normalize(slope * axes + vec3f(0.0, 1e-12, 0.0));
    let n = select(turned, -turned, dot(turned, toward) > 0.0);
    let pane = paneToward(room, spot, ${f(shines.evenly)});
    let lantern = lanternToward(room, spot);
    let onPane = mix(max(dot(n, pane.xyz), 0.0), 1.0, ${f(shines.evenly)});
    let rock = ${vec3(shines.rock)} * (0.5 + grainAt(rootsLocal(frame.camera.xyz + met) * 0.9));
    light += rock * (pane.w * onPane * ${f(shines.pane)} + lantern.w * max(dot(n, lantern.xyz), 0.0) * ${f(shines.beam)});
  }
  let toOpening = -eye.z / select(toward.z, 1e-5, abs(toward.z) < 1e-5);
  let pixel = toOpening * 2.0 / (frame.screen.y * abs(toward.z) + 1.0);
  if (eye.z < 0.0 && toward.z > 0.0 && metres > toOpening - ${f(W.throughHaze.before)}) {
    let q = (eye + toward * toOpening).xy;
    let open = smoothstep(-pixel, pixel, inOpening(room, q)) * (1.0 - frameAt(room, q, 0.003 + pixel));
    let carried = in.passes - exp(-hazeBefore(openingFace(in.at, in.face)));
    light += WINDOW_MEAN * open * max(carried, 0.0) / (in.passes * ${f(LIT_WINDOWS.pane)});
  }
  let nearest = -dot(eye, toward);
  let inside = ${f(shines.reach ** 2)} - dot(eye, eye) + nearest * nearest;
  if (inside > 0.0) {
    let begins = max(nearest - sqrt(inside), 0.0);
    let ends = min(nearest + sqrt(inside), metres);
    let steps = select(${haze.stepsAfar}, ${haze.steps}, length(eye) < ${f(haze.afar)});
    let stride = (ends - begins) / f32(steps);
    let starts = interleaved(in.clip.xy, frame.screen.z);
    if (stride > 0.0) {
      var gathered = 0.0;
      for (var nth = 0; nth < ${haze.steps}; nth++) {
        if (nth >= steps) {
          break;
        }
        let p = eye + toward * (begins + stride * (f32(nth) + starts));
        gathered += paneToward(room, p, ${f(haze.evenly)}).w * ${f(haze.pane)} + lanternToward(room, p).w * ${f(haze.beam)};
      }
      light += vec3f(gathered * stride * in.veil);
    }
  }
  return vec4f(light * burns * in.passes, 0.0);
}
`;
