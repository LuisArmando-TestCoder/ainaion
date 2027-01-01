/** @central How a chalet looks, in any world. Every finish (world/chalet/chalet-finishes.ts) wears a baked face, seen once at its own size and once finer for the eye that comes close, and answers light in its own way: wood and stone are dull and shine where they are worn, metal only mirrors, velvet and fur glow along their edges, a leaf lets the light through, a rug is knotted in diamonds, a picture shows a lake, a mirror shows the room. The light in the room comes from the baked light (chalet-light.wgsl.ts), the sun from the shadow of the world outside, and what is polished mirrors the room itself, found by following the look to the walls. The world outside is told by whoever draws it, in the functions of `ChaletOutdoors`, so the chalet knows no planet. CHALET_LOOK holds the strengths. */
import { LIT_WINDOWS_WGSL, MATERIALS_WGSL } from '../../techniques/index.ts';
import { CHALET_FINISHES, FINISH_NAMES, type FinishLook } from '../../world/chalet/index.ts';
import { CHALET_MESH } from '../../mesh/chalet/chalet-mesh.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BEING_MARK } from './being-mark.wgsl.ts';
import { FACE_GRID_WGSL } from './baked-faces.wgsl.ts';
import { faceLayer, FINER_FACE } from './chalet-bake.wgsl.ts';
import { CHALET_ROOM_WGSL, LIGHT_KINDS } from './chalet-light.wgsl.ts';
import { FLOWER_SKIN_WGSL } from './flower-body.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CHALET_LOOK = {
  lamp: { colour: [1, 0.61, 0.3], gain: 2.7, byDay: 0.3 },
  fire: { colour: [1, 0.42, 0.12], gain: 1.5, burnsBy: 0.16 },
  shine: { gain: 2.6, embers: 3.4 },
  flame: { inner: [1, 0.72, 0.34], outer: [1, 0.24, 0.04], gain: 5 },
  lifts: 0.62,
  leans: 0.9,
  finer: { times: 3.7, leans: 0.45, tone: 0.45, until: 9 },
  crevice: 0.5,
  polish: 2.6,
  walls: [0.27, 0.175, 0.105],
  glass: { headOn: 0.05, rough: 0.03, dust: 0.012 },
  sheen: 0.7,
  ownLight: [0.25, 0.7],
  dullAtMidnight: 0.85,
  petal: [0.055, 0.036],
  leaf: [0.104, 0.04],
} as const;

export interface ChaletOutdoors {
  readonly wgsl: string;
  readonly group: number;
}

const L = CHALET_LOOK;
const LOOKS = ['plain', 'metal', 'soft', 'kilim', 'picture', 'mirror', 'shine', 'leaf', 'petal'] as const satisfies readonly FinishLook[];
const isLook = (look: FinishLook): string => `(look == ${LOOKS.indexOf(look)}u)`;

export const finishRows = (): Float32Array<ArrayBuffer> => new Float32Array(FINISH_NAMES.flatMap((name) => {
  const finish = CHALET_FINISHES[name];
  const { face, metres, paints: [dark, light], rough, headOn, look } = finish;
  const own = look === 'kilim' && 'motif' in finish ? finish.motif : name === 'embers' ? 1 : 0;
  return [...dark, metres, ...light, rough, faceLayer(face) + 16 * faceLayer(FINER_FACE[face]), headOn, LOOKS.indexOf(look), own];
}));

const LIT_WGSL = `
fn lampsBurn(world: vec3f) -> f32 {
  return max(lampsKindled(dot(room.up.xyz, sunWay(world))), ${f(L.lamp.byDay)});
}

fn insideRoom(spot: vec3f) -> f32 {
  let away = abs((spot - room.low.xyz) / room.size.xyz - 0.5);
  return room.size.w * (1.0 - smoothstep(0.47, 0.5, max(away.x, max(away.y, away.z))));
}

struct Held {
  sky: vec4f,
  ground: vec4f,
  lamps: vec4f,
  fire: vec4f,
}

fn heldAt(spot: vec3f) -> Held {
  let there = (spot - room.low.xyz) / room.size.xyz;
  let baked = insideRoom(spot);
  return Held(
    mix(vec4f(0.0, 0.25, 0.0, 0.5), textureSampleLevel(skyKept, lightSampler, there, 0.0), baked),
    mix(vec4f(0.0, -0.25, 0.0, 0.5), textureSampleLevel(groundKept, lightSampler, there, 0.0), baked),
    textureSampleLevel(lampsKept, lightSampler, there, 0.0) * baked,
    textureSampleLevel(fireKept, lightSampler, there, 0.0) * baked,
  );
}

struct Daylight {
  sky: vec3f,
  lamps: f32,
  soil: vec3f,
  fire: f32,
}

var<private> daylight: Daylight;

fn daylightAt(world: vec3f) -> Daylight {
  let seconds = secondsNow();
  let burns = flameWavers(${f(L.fire.burnsBy)}, seconds * 7.1, seconds * 3.7) * flameWavers(${f(L.fire.burnsBy * 0.6)}, seconds * 17.3, seconds * 5.9);
  return Daylight(openSky(world), lampsBurn(world), sunlitGround(world), burns);
}

fn borrowedAt(held: Held, n: vec3f) -> vec3f {
  return daylight.sky * arriving(held.sky, n) + daylight.soil * arriving(held.ground, n);
}

fn colourOf(held: Held, n: vec3f) -> vec3f {
  return borrowedAt(held, n)
    + ${vec3(L.lamp.colour)} * ${f(L.lamp.gain)} * daylight.lamps * arriving(held.lamps, n)
    + ${vec3(L.fire.colour)} * ${f(L.fire.gain)} * daylight.fire * arriving(held.fire, n);
}

fn markOf(lit: vec3f, borrowed: vec3f) -> f32 {
  let share = dot(borrowed, vec3f(0.3, 0.5, 0.2)) / max(dot(lit, vec3f(0.3, 0.5, 0.2)), 1e-5);
  return 1.0 + ${f(BEING_MARK.above)} * smoothstep(${L.ownLight.map(f).join(', ')}, 1.0 - share);
}

fn shownWith(colour: vec3f, mark: f32) -> vec4f {
  let borrowed = 1.0 - (mark - 1.0) / ${f(BEING_MARK.above)};
  return vec4f(mix(colour, vec3f(dot(colour, vec3f(0.3, 0.5, 0.2))), inkedNow() * ${f(L.dullAtMidnight)} * borrowed), mark);
}

fn toWorld(v: vec3f) -> vec3f {
  return room.ahead.xyz * v.x + room.up.xyz * v.y + room.aside.xyz * v.z;
}

fn toLocal(v: vec3f) -> vec3f {
  return vec3f(dot(v, room.ahead.xyz), dot(v, room.up.xyz), dot(v, room.aside.xyz));
}

fn isIndoors(spot: vec3f) -> bool {
  return spot.x > room.inner.x && spot.x < room.inner.y && spot.y > -0.05 && spot.y + room.roof.y * abs(spot.z) < room.roof.x;
}

fn leavesAt(spot: vec3f, way: vec3f) -> vec4f {
  let safe = select(way, vec3f(1e-5), abs(way) < vec3f(1e-5));
  let ends = (select(vec2f(room.inner.x, 0.0), vec2f(room.inner.y, 1e3), way.xy > vec2f(0.0)) - spot.xy) / safe.xy;
  let steep = room.roof.y;
  let left = (room.roof.x - spot.y + steep * spot.z) / max(way.y - steep * way.z, 1e-5);
  let right = (room.roof.x - spot.y - steep * spot.z) / max(way.y + steep * way.z, 1e-5);
  let away = max(min(min(ends.x, ends.y), min(left, right)), 0.0);
  let slant = inverseSqrt(1.0 + steep * steep);
  var n = vec3f(0.0, 1.0, 0.0);
  if (away == ends.x) {
    n = vec3f(-sign(way.x), 0.0, 0.0);
  } else if (away == left) {
    n = vec3f(0.0, -1.0, steep) * slant;
  } else if (away == right) {
    n = vec3f(0.0, -1.0, -steep) * slant;
  }
  return vec4f(n, away);
}

fn roomSeen(world: vec3f, spot: vec3f, way: vec3f) -> vec3f {
  if (!isIndoors(spot)) {
    return skyToward(world, toWorld(way));
  }
  let left = leavesAt(spot, way);
  let there = spot + way * left.w;
  if (left.x < -0.5 && way.x > 0.0) {
    return skyToward(world, toWorld(way));
  }
  let plank = abs(fract(select(there.y, there.x, left.y > 0.5) * 5.4) - 0.5);
  return ${vec3(L.walls)} * (0.7 + 0.5 * smoothstep(0.02, 0.2, plank)) * colourOf(heldAt(there + left.xyz * 0.3), left.xyz);
}

fn mirroredIn(world: vec3f, spot: vec3f, held: Held, way: vec3f, rough: f32) -> vec3f {
  let blurred = colourOf(held, way);
  if (rough > 0.55) {
    return blurred;
  }
  return mix(roomSeen(world, spot, way), blurred, smoothstep(0.08, 0.55, rough));
}
`;

const bindings = (group: number): string => `
@group(${group}) @binding(0) var<storage, read> works: array<RockInstance>;
@group(${group}) @binding(1) var<storage, read> finishes: array<Finish, ${FINISH_NAMES.length}>;
@group(${group}) @binding(2) var<uniform> room: ChaletRoom;
@group(${group}) @binding(3) var faces: texture_2d_array<f32>;
@group(${group}) @binding(4) var facesSampler: sampler;
@group(${group}) @binding(5) var lightSampler: sampler;
${LIGHT_KINDS.map((kind, index) => `@group(${group}) @binding(${6 + index}) var ${kind}Kept: texture_3d<f32>;`).join('\n')}
`;

export const chaletWgsl = ({ wgsl, group }: ChaletOutdoors): string => `
${wgsl}
${ROCK_PLACEMENT_WGSL}
${MATERIALS_WGSL}
${LIT_WINDOWS_WGSL}
${CHALET_ROOM_WGSL}
struct Finish { dark: vec4f, light: vec4f, kind: vec4f }
${bindings(group)}
${FACE_GRID_WGSL}
${FLOWER_SKIN_WGSL}
${LIT_WGSL}
struct ChaletOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) on: vec2f,
  @location(4) @interpolate(flat) dice: f32,
  @location(5) @interpolate(flat) dark: vec4f,
  @location(6) @interpolate(flat) light: vec4f,
  @location(7) @interpolate(flat) kind: vec4f,
  @location(8) @interpolate(flat) sky: vec4f,
  @location(9) @interpolate(flat) soil: vec4f,
}

@vertex
fn chaletVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) made: vec4f, @builtin(instance_index) index: u32) -> ChaletOut {
  let work = works[index];
  let finish = finishes[min(u32(made.w + 0.5), ${FINISH_NAMES.length - 1}u)];
  let world = work.foot.xyz + rockTurned(work, at);
  let day = daylightAt(work.foot.xyz);
  return ChaletOut(clipOf(world), world, normal, at, made.xy, made.z, finish.dark, finish.light, finish.kind, vec4f(day.sky, day.lamps), vec4f(day.soil, day.fire));
}

fn diamondsAt(at: vec2f, motif: f32) -> vec3f {
  let isRug = motif == 1.0;
  let q = select(fract(at / max(motif, 0.01)), at, isRug);
  let field = vec3f(0.3, 0.028, 0.022);
  let cream = vec3f(0.7, 0.6, 0.46);
  let night = vec3f(0.035, 0.042, 0.075);
  let ochre = vec3f(0.5, 0.26, 0.075);
  let steps = 74.0;
  let p = floor(q * vec2f(steps * 1.5, steps)) / steps;
  let toEdge = min(min(p.x, 1.5 - p.x), min(p.y, 1.0 - p.y));
  let cell = vec2f(fract(p.x / 0.5) - 0.5, fract(p.y / 0.5) - 0.5) * 2.0;
  let rhomb = abs(cell.x) + abs(cell.y);
  var colour = select(field, night, rhomb < 0.86);
  colour = select(colour, cream, abs(rhomb - 0.86) < 0.07);
  colour = select(colour, ochre, rhomb < 0.56);
  colour = select(colour, field, rhomb < 0.42);
  colour = select(colour, cream, rhomb < 0.2);
  let teeth = abs(fract(p.x * 12.0) - 0.5) + abs(fract(p.y * 12.0) - 0.5);
  if (isRug && toEdge < 0.15) {
    colour = select(cream, field, teeth < 0.5);
    colour = select(colour, night, toEdge < 0.035 || toEdge > 0.125);
  }
  return colour;
}

fn paintingAt(at: vec2f, dice: f32) -> vec3f {
  let p = vec2f(at.x * 1.4 + dice * 20.0, at.y);
  let frame_ = min(min(at.x, 1.0 - at.x) * 1.35, min(at.y, 1.0 - at.y));
  let shore = 0.34;
  let y = select(p.y, 2.0 * shore - p.y + 0.012 * sin(p.y * 230.0), p.y < shore);
  let ridge = 0.56 + 0.22 * gradientNoise3(vec3f(p.x * 2.6, 0.0, dice * 9.0), 831u) + 0.07 * gradientNoise3(vec3f(p.x * 9.0, 0.0, 2.0), 832u);
  let hill = 0.42 + 0.08 * gradientNoise3(vec3f(p.x * 4.0, 3.0, dice * 5.0), 833u);
  let brush = 1.0 + 0.35 * gradientNoise3(vec3f(p * vec2f(26.0, 60.0), dice), 834u);
  var colour = mix(vec3f(0.62, 0.42, 0.25), vec3f(0.16, 0.24, 0.36), smoothstep(0.4, 1.0, y));
  let snow = smoothstep(0.1, 0.03, ridge - y) * step(0.0, gradientNoise3(vec3f(p * vec2f(14.0, 9.0), 1.0), 835u) + 0.35);
  colour = select(colour, mix(vec3f(0.09, 0.1, 0.13), vec3f(0.55, 0.52, 0.52), snow), y < ridge);
  colour = select(colour, vec3f(0.035, 0.055, 0.03), y < hill);
  colour *= brush * select(1.0, 0.62, p.y < shore);
  return mix(vec3f(0.55, 0.5, 0.4), colour, step(0.075, frame_));
}

@diagnostic(off, derivative_uniformity)
@fragment
fn chaletFragment(in: ChaletOut) -> @location(0) vec4f {
  let across = dpdx(in.world);
  let down = dpdy(in.world);
  let on = in.on / in.dark.w;
  let dx = dpdx(on);
  let dy = dpdy(on);
  let fine = ${f(L.finer.times)};
  let layer = i32(in.kind.x) % 16;
  let face = textureSampleGrad(faces, facesSampler, on, layer, dx, dy);
  let toEye = eyeAt() - in.world;
  let away = length(toEye);
  let close = 1.0 - smoothstep(${f(L.finer.until * 0.4)}, ${f(L.finer.until)}, away);
  var finer = vec4f(0.5);
  if (close > 0.0) {
    finer = textureSampleGrad(faces, facesSampler, on * fine + 0.37, i32(in.kind.x) / 16, dx * fine, dy * fine);
  }
  let look = u32(in.kind.z);
  let isGrown = ${isLook('leaf')} || ${isLook('petal')};
  let size = select(vec2f(${L.petal.map(f).join(', ')}), vec2f(${L.leaf.map(f).join(', ')}), ${isLook('leaf')});
  let lies = in.on - in.dice * ${f(CHALET_MESH.spreads)} * vec2f(1.0, 0.37);
  let sheet = sheetOf(vec2f(lies.y, lies.x + 0.5 * size.x), size, in.dice, 1.0);
  let acrossHere = dpdx(in.local);
  let downHere = dpdy(in.local);
  if (isCut(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let view = toEye / away;
  let side = toWorld(normalize(in.normal));
  let turned = cross(down, across);
  let flat_ = select(side, -side, dot(turned, view) * dot(turned, side) < 0.0);
  let spot = in.local + toLocal(flat_) * room.low.w * ${f(L.lifts)};
  daylight = Daylight(in.sky.rgb, in.sky.w, in.soil.rgb, in.soil.w);
  let held = heldAt(spot);
  if (${isLook('shine')}) {
    let glow = select(daylight.lamps, 1.0, in.kind.w > 0.5);
    let heat = select(0.55 + 0.45 * pow(max(dot(flat_, view), 0.0), 0.7), 0.25 + 1.6 * smoothstep(-0.1, 0.5, gradientNoise3(vec3f(in.local.xz * 15.0, secondsNow() * 0.35), 821u)), in.kind.w > 0.5);
    let gain = select(${f(L.shine.gain)}, ${f(L.shine.embers)}, in.kind.w > 0.5);
    let cloth = in.light.rgb * vec3f(0.62, 0.68, 0.74) * colourOf(held, toLocal(flat_));
    return vec4f(cloth * (0.7 + 0.5 * face.w) * (1.0 - 0.6 * glow) + in.light.rgb * gain * glow * heat * (0.88 + 0.24 * face.w), 1.0 + ${f(BEING_MARK.above)} * glow);
  }
  let grid = gridOf(flat_, across, down, dx, dy);
  let lean = (face.xy * 2.0 - 1.0) * ${f(L.leans)} + (finer.xy * 2.0 - 1.0) * ${f(L.finer.leans)} * close;
  var n = normalize(flat_ * sqrt(max(1.0 - min(dot(lean, lean), 0.9), 0.0)) + grid.right * lean.x + grid.over * lean.y);
  let sun = sunWay(in.world);
  let tone = clamp(face.w + ${f(L.finer.tone)} * (finer.w - 0.5) * close + 0.22 * (in.dice - 0.5), 0.0, 1.0);
  var paint = mix(in.dark.rgb, in.light.rgb, tone);
  if (${isLook('kilim')}) {
    paint = diamondsAt(in.on, in.kind.w) * (0.62 + 0.76 * face.w);
  } else if (${isLook('picture')}) {
    paint = paintingAt(in.on, in.dice) * (0.8 + 0.4 * face.w);
  }
  if (isGrown) {
    let skin = flowerGrown(select(${f(FLOWER_PART.petal)}, ${f(FLOWER_PART.leaf)}, ${isLook('leaf')}), sheet);
    paint = mix(in.dark.rgb, in.light.rgb, 0.5 + 0.22 * (in.dice - 0.5)) * skin.tone;
    n = toWorld(flowerNormal(skin, toLocal(flat_), acrossHere, downHere));
  }
  let local = toLocal(n);
  let crevice = mix(${f(1 - L.crevice)}, 1.0, smoothstep(0.08, 0.6, face.z));
  let arrived = colourOf(held, local);
  let lit = arrived * crevice;
  let mark = markOf(arrived, borrowedAt(held, local));
  let sunLight = sunlightOn(in.world, flat_) * smoothstep(-0.05, 0.1, dot(flat_, sun));
  let facing = max(dot(n, view), 0.0);
  let bounce = toLocal(reflect(-view, n));
  let rough = clamp(in.light.w + 0.16 * (0.5 - face.z), 0.03, 1.0);
  let made = Material(rough, in.kind.y);
  let gleam = sunLight * gleamOf(made, n, view, sun);
  if (${isLook('mirror')}) {
    return shownWith(paint * roomSeen(in.world, in.local, toLocal(reflect(-view, flat_))) + gleam * 0.2, mark);
  }
  if (${isLook('metal')}) {
    let mirrored = mirroredIn(in.world, spot, held, bounce, rough);
    let share = paint + (1.0 - paint) * pow(max(1.0 - facing, 0.0), 5.0) * (1.0 - rough);
    return shownWith(share * (mirrored * crevice + gleam * ${f(L.polish * 2)}) + paint * 0.12 * (lit + sunLight * max(dot(n, sun), 0.0)), mark);
  }
  var seen = paint * (lit + sunLight * max(dot(n, sun), 0.0));
  if (${isLook('soft')}) {
    seen += paint * (lit + 0.5 * sunLight) * pow(max(1.0 - facing, 0.0), 2.5) * ${f(L.sheen)};
  } else if (isGrown) {
    seen += paint * select(vec3f(1.0), vec3f(0.9, 1.0, 0.45), ${isLook('leaf')}) * (0.45 * colourOf(held, -local) + 0.5 * sunLight * max(-dot(n, sun), 0.0));
  }
  let glaze = glazed(made, n, view);
  if (glaze > 0.004) {
    seen += mirroredIn(in.world, spot, held, bounce, rough) * glaze * crevice;
  }
  return shownWith(seen + gleam * ${f(L.polish)} * crevice, mark);
}
`;

export const chaletGlassWgsl = ({ wgsl, group }: ChaletOutdoors): string => `
${wgsl}
${ROCK_PLACEMENT_WGSL}
${MATERIALS_WGSL}
${LIT_WINDOWS_WGSL}
${CHALET_ROOM_WGSL}
struct Finish { dark: vec4f, light: vec4f, kind: vec4f }
${bindings(group)}
${LIT_WGSL}
struct GlassOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) on: vec2f,
  @location(4) @interpolate(flat) dice: f32,
  @location(5) @interpolate(flat) flame: f32,
}

@vertex
fn glassVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) made: vec4f, @builtin(instance_index) index: u32) -> GlassOut {
  let work = works[index];
  var world = work.foot.xyz + rockTurned(work, at);
  if (made.w > 0.5) {
    let toEye = normalize(eyeAt() - world);
    let right = normalize(cross(room.up.xyz, toEye));
    world += right * normal.x + room.up.xyz * normal.y;
  }
  return GlassOut(clipOf(world), world, normal, at, made.xy, made.z, made.w);
}

fn flameSeen(on: vec2f, dice: f32) -> vec3f {
  let seconds = secondsNow() + dice * 31.0;
  let up = on.y;
  let licks = gradientNoise3(vec3f(on.x * 1.6, up * 2.3 - seconds * 2.1, dice * 9.0), 822u) + 0.5 * gradientNoise3(vec3f(on.x * 4.0, up * 5.0 - seconds * 4.3, dice * 5.0), 823u);
  let bent = on.x + licks * 0.75 * up;
  let wide = 0.78 * sqrt(clamp(up * 5.0, 0.0, 1.0)) * pow(max(1.0 - up * (1.0 - 0.45 * licks), 0.0), 0.85);
  let body = smoothstep(0.0, 0.32, wide - abs(bent)) * smoothstep(0.0, 0.06, up);
  let core = smoothstep(0.1, 0.6, wide - abs(bent) - 0.25 * up);
  return mix(${vec3(L.flame.outer)}, ${vec3(L.flame.inner)}, core) * body * (0.35 + 0.65 * core) * ${f(L.flame.gain)};
}

@fragment
fn glassFragment(in: GlassOut) -> @location(0) vec4f {
  if (isCut(in.world)) {
    discard;
    return vec4f(0.0);
  }
  if (in.flame > 0.5) {
    return vec4f(flameSeen(in.on, in.dice), 0.0);
  }
  let view = normalize(eyeAt() - in.world);
  let side = toWorld(normalize(in.normal));
  let n = select(side, -side, dot(side, view) < 0.0);
  let sun = sunWay(in.world);
  let glass = Material(${f(L.glass.rough)}, ${f(L.glass.headOn)});
  daylight = daylightAt(in.world);
  let sunLight = sunlightOn(in.world, n);
  let share = glazed(glass, n, view);
  let bounce = toLocal(reflect(-view, n));
  let seen = roomSeen(in.world, in.local + toLocal(n) * 0.12, bounce);
  let dust = ${f(L.glass.dust)} * (daylight.sky + sunLight);
  return vec4f(seen * share + dust + sunLight * gleamOf(glass, n, view, sun) * 0.05, share);
}
`;
