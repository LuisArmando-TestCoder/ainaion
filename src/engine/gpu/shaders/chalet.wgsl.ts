/** @central How a chalet looks, in any world. Every finish (world/chalet/chalet-finishes.ts) wears the layers of its matter (chalet-matter.wgsl.ts) and answers light in its own way: wood and stone are dull and shine where they are worn, metal only mirrors, velvet and fur glow along their edges, a leaf lets the light through, a rug is knotted in diamonds, a picture shows a lake, a mirror shows the room. The light in the room comes from the baked light (chalet-light.wgsl.ts), the sun from the shadow of the world outside, and what is polished mirrors the room itself, found by following the look to the walls. The world outside is told by whoever draws it, in the functions of `ChaletOutdoors`, so the chalet knows no planet. CHALET_LOOK holds the strengths. */
import { LIT_WINDOWS_WGSL, MATERIALS_WGSL } from '../../techniques/index.ts';
import { CHALET_FINISHES, CHALET_MATTERS, type Finish, FINISH_NAMES, type FinishLook } from '../../world/chalet/index.ts';
import { CHALET_MESH } from '../../mesh/chalet/chalet-mesh.ts';
import { FLOWER_PART } from '../../mesh/flower-mesh.ts';
import { BEING_MARK } from './being-mark.wgsl.ts';
import { CHALET_ROOM_WGSL, LIGHT_KINDS } from './chalet-light.wgsl.ts';
import { CHALET_MATTER_WGSL } from './chalet-matter.wgsl.ts';
import { FLOWER_SKIN_BESIDE_WOOD_WGSL } from './flower-body.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CHALET_LOOK = {
  lamp: { colour: [1, 0.61, 0.3], gain: 2.7, byDay: 0.3 },
  fire: { colour: [1, 0.42, 0.12], gain: 1.5, burnsBy: 0.16 },
  shine: { gain: 2.6, embers: 3.4 },
  flame: { inner: [1, 0.72, 0.34], outer: [1, 0.24, 0.04], gain: 5 },
  lifts: 0.62,
  polish: 2.6,
  blurs: [0.06, 0.38],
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
  const { made, size, deep, aged, paints: [dark, light], rough, headOn, look, motif, laid }: Finish = CHALET_FINISHES[name];
  const own = motif ?? (name === 'embers' ? 1 : 0);
  return [...dark, size, ...light, rough, CHALET_MATTERS.indexOf(made), headOn, LOOKS.indexOf(look), own, aged, deep, laid.heart, laid.wide, laid.long, 0, 0, 0];
}));

const FINISH_WGSL = `
struct Finish {
  dark: vec3f,
  size: f32,
  light: vec3f,
  rough: f32,
  made: f32,
  headOn: f32,
  look: f32,
  own: f32,
  aged: f32,
  deep: f32,
  heart: f32,
  wide: f32,
  long: f32,
}
`;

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
  if (rough > ${f(L.blurs[1])}) {
    return blurred;
  }
  return mix(roomSeen(world, spot, way), blurred, smoothstep(${L.blurs.map(f).join(', ')}, rough));
}
`;

const bindings = (group: number): string => `
@group(${group}) @binding(0) var<storage, read> works: array<RockInstance>;
@group(${group}) @binding(1) var<storage, read> finishes: array<Finish, ${FINISH_NAMES.length}>;
@group(${group}) @binding(2) var<uniform> room: ChaletRoom;
@group(${group}) @binding(3) var grit: texture_3d<f32>;
@group(${group}) @binding(4) var gritSampler: sampler;
@group(${group}) @binding(5) var lightSampler: sampler;
${LIGHT_KINDS.map((kind, index) => `@group(${group}) @binding(${6 + index}) var ${kind}Kept: texture_3d<f32>;`).join('\n')}
@group(${group}) @binding(10) var lumps: texture_3d<f32>;
struct LaidThing { home: vec4f, now: vec4f }
@group(${group}) @binding(11) var<storage, read> things: array<LaidThing>;
`;

export const chaletWgsl = ({ wgsl, group }: ChaletOutdoors): string => `
${wgsl}
${ROCK_PLACEMENT_WGSL}
${MATERIALS_WGSL}
${LIT_WINDOWS_WGSL}
${CHALET_ROOM_WGSL}
${FINISH_WGSL}
${bindings(group)}
${FLOWER_SKIN_BESIDE_WOOD_WGSL}
${LIT_WGSL}
${CHALET_MATTER_WGSL}
struct ChaletOut {
  @builtin(position) @invariant clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) lies: vec3f,
  @location(4) @interpolate(flat) finish: u32,
  @location(5) @interpolate(flat) dice: f32,
  @location(6) @interpolate(flat) sky: vec4f,
  @location(7) @interpolate(flat) soil: vec4f,
}

struct Covered {
  @builtin(position) @invariant clip: vec4f,
  @location(0) world: vec3f,
}

fn carriedTo(thing: LaidThing, at: vec3f, moves: f32) -> vec3f {
  let away = at - thing.home.xyz * moves;
  let turn = vec2f(cos(thing.home.w), sin(thing.home.w));
  return thing.now.xyz * moves + vec3f(away.x * turn.x - away.z * turn.y, away.y, away.x * turn.y + away.z * turn.x);
}

struct Stood { at: vec3f, normal: vec3f }

fn stoodAt(at: vec3f, normal: vec3f, told: f32) -> Stood {
  let thing = u32(told) / ${CHALET_MESH.finishes}u;
  if (thing == 0u) {
    return Stood(at, normal);
  }
  return Stood(carriedTo(things[thing - 1u], at, 1.0), carriedTo(things[thing - 1u], normal, 0.0));
}

@vertex
fn coverVertex(@location(0) at: vec3f, @location(2) made: vec4f, @builtin(instance_index) index: u32) -> Covered {
  let work = works[index];
  let world = work.foot.xyz + rockTurned(work, stoodAt(at, vec3f(0.0), made.w).at);
  return Covered(clipOf(world), world);
}

@fragment
fn coverFragment(in: Covered) -> @location(0) vec4f {
  if (isCut(in.world)) {
    discard;
  }
  return vec4f(0.0);
}

@vertex
fn chaletVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) made: vec4f, @builtin(instance_index) index: u32) -> ChaletOut {
  let work = works[index];
  let stood = stoodAt(at, normal, made.w);
  let world = work.foot.xyz + rockTurned(work, stood.at);
  let day = daylightAt(work.foot.xyz);
  return ChaletOut(clipOf(world), world, stood.normal, stood.at, made.xyz, min(u32(made.w) % ${CHALET_MESH.finishes}u, ${FINISH_NAMES.length - 1}u), fract(made.w) / ${f(CHALET_MESH.dice)}, vec4f(day.sky, day.lamps), vec4f(day.soil, day.fire));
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
  let acrossHere = dpdx(in.local);
  let downHere = dpdy(in.local);
  let finish = finishes[in.finish];
  let made = u32(finish.made);
  let look = u32(finish.look);
  let isGrown = ${isLook('leaf')} || ${isLook('petal')};
  let size = select(vec2f(${L.petal.map(f).join(', ')}), vec2f(${L.leaf.map(f).join(', ')}), ${isLook('leaf')});
  let on = in.lies.xy - in.dice * ${f(CHALET_MESH.spreads)} * vec2f(1.0, 0.37);
  let sheet = sheetOf(vec2f(on.y, on.x + 0.5 * size.x), size, in.dice, 1.0);
  let isFitted = ${isLook('picture')} || (${isLook('kilim')} && finish.own == 1.0);
  let lain = select(select(in.lies.yzx, in.lies, made == ${CHALET_MATTERS.indexOf('timber')}u || made == ${CHALET_MATTERS.indexOf('bark')}u), select(vec3f(in.local.y, 0.0, in.local.x + in.local.z), in.local.zyx, abs(in.normal.y) > 0.7), isFitted);
  let spot = spotOf(lain, 1.0);
  let threads = threadsOf(lain.xz, 1.0);
  let view = normalize(eyeAt() - in.world);
  let side = normalize(in.normal);
  let turned = cross(downHere, acrossHere);
  let facing_ = select(side, -side, dot(turned, toLocal(view)) * dot(turned, side) < 0.0);
  let flat_ = toWorld(facing_);
  let lifted = in.local + facing_ * room.low.w * ${f(L.lifts)};
  daylight = Daylight(in.sky.rgb, in.sky.w, in.soil.rgb, in.soil.w);
  let held = heldAt(lifted);
  let place = housePlace(in.local, facing_, held.sky, finish.aged);
  var dark = finish.dark;
  var light = finish.light;
  if (${isLook('kilim')}) {
    light = diamondsAt(in.lies.xy, finish.own) * 1.2;
    dark = light * 0.67;
  } else if (${isLook('picture')}) {
    light = paintingAt(in.lies.xy, in.dice) * 1.1;
    dark = light * 0.82;
  }
  var seen = Seen(mix(dark, light, 0.5), vec2f(0.0), 1.0, finish.rough);
  var n = flat_;
  if (isGrown) {
    let skin = flowerGrown(select(${f(FLOWER_PART.petal)}, ${f(FLOWER_PART.leaf)}, ${isLook('leaf')}), sheet);
    seen.paint *= (1.0 + 0.4 * (in.dice - 0.5)) * skin.tone;
    n = toWorld(flowerNormal(skin, facing_, acrossHere, downHere));
  } else if (!${isLook('mirror')}) {
    seen = matterSeen(made, spot, threads, dark, light, vec3f(finish.heart, finish.wide, finish.long), finish.size, finish.deep, finish.rough, in.dice, facing_, acrossHere, downHere, in.local.y - room.inner.w, place);
    n = toWorld(tippedBy(seen.climbs, facing_, acrossHere, downHere));
  }
  if (${isLook('shine')}) {
    let isEmber = finish.own > 0.5;
    let glow = select(daylight.lamps, 1.0, isEmber);
    let heat = select(0.55 + 0.45 * pow(max(dot(flat_, view), 0.0), 0.7), 0.25 + 1.6 * smoothstep(-0.1, 0.5, gradientNoise3(vec3f(in.local.xz * 15.0, secondsNow() * 0.35), 821u)), isEmber);
    let gain = select(${f(L.shine.gain)}, ${f(L.shine.embers)}, isEmber);
    let cloth = seen.paint * vec3f(0.62, 0.68, 0.74) * colourOf(held, toLocal(n));
    return vec4f(cloth * (1.0 - 0.6 * glow) + seen.paint * gain * glow * heat, 1.0 + ${f(BEING_MARK.above)} * glow);
  }
  let sun = sunWay(in.world);
  let paint = seen.paint;
  let crevice = seen.open;
  let local = toLocal(n);
  let arrived = colourOf(held, local);
  let lit = arrived * crevice;
  let mark = markOf(arrived, borrowedAt(held, local));
  let sunLight = sunlightOn(in.world, flat_) * smoothstep(-0.05, 0.1, dot(flat_, sun));
  let facing = max(dot(n, view), 0.0);
  let bounce = toLocal(reflect(-view, n));
  let rough = seen.rough;
  let skin_ = Material(rough, finish.headOn);
  let gleam = sunLight * gleamOf(skin_, n, view, sun);
  if (${isLook('mirror')}) {
    return shownWith(paint * roomSeen(in.world, in.local, toLocal(reflect(-view, flat_))) + gleam * 0.2, mark);
  }
  if (${isLook('metal')}) {
    let mirrored = mirroredIn(in.world, lifted, held, bounce, rough);
    let share = paint + (1.0 - paint) * pow(max(1.0 - facing, 0.0), 5.0) * (1.0 - rough);
    return shownWith(share * (mirrored * crevice + gleam * ${f(L.polish * 2)}) + paint * 0.12 * (lit + sunLight * max(dot(n, sun), 0.0)), mark);
  }
  var shown = paint * (lit + sunLight * max(dot(n, sun), 0.0));
  if (${isLook('soft')}) {
    shown += paint * (lit + 0.5 * sunLight) * pow(max(1.0 - facing, 0.0), 2.5) * ${f(L.sheen)};
  } else if (isGrown) {
    shown += paint * select(vec3f(1.0), vec3f(0.9, 1.0, 0.45), ${isLook('leaf')}) * (0.45 * colourOf(held, -local) + 0.5 * sunLight * max(-dot(n, sun), 0.0));
  }
  let glaze = glazed(skin_, n, view);
  if (glaze > 0.004) {
    shown += mirroredIn(in.world, lifted, held, bounce, rough) * glaze * crevice;
  }
  return shownWith(shown + gleam * ${f(L.polish)} * crevice, mark);
}
`;

export const chaletGlassWgsl = ({ wgsl, group }: ChaletOutdoors): string => `
${wgsl}
${ROCK_PLACEMENT_WGSL}
${MATERIALS_WGSL}
${LIT_WINDOWS_WGSL}
${CHALET_ROOM_WGSL}
${FINISH_WGSL}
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
