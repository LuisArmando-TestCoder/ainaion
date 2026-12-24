/** @central How a sanctuary is drawn: laid stone stained by rust and verdigris that runs down from its joints, moss where water rests, wet where it rose from the sea, gold inlay that lights up as the tree lets go, plants and leaves as bristled strokes of paint that sway, the water that pours off the walls while they climb, and the tree's strokes in flight. A stroke's whole path is a function of `gone`, and its size and place while the tree grows back are a function of `growth`, which at one leaves everything exactly where the plan put it. SANCTUARY_LIFE holds how things move, SANCTUARY_LOOK how they are painted. */
import { STUFFS } from '../../mesh/sanctuary/model.ts';
import { FALLS } from '../../mesh/sanctuary/stone.ts';
import { STONE_PAINT } from '../../world/sanctuary-paint.ts';
import { SANCTUARY } from '../../world/sanctuary-plan.ts';
import { TREE_GROWTH } from '../../world/tree-growth.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const SANCTUARY_LIFE = {
  swayMetres: 0.55,
  swaySeconds: 5.2,
  crownTop: 12.5,
  unevenness: 0.3,
  flightShare: 0.45,
  rises: 26,
  swirls: 1.5,
  gathers: 0.45,
  shrinksFrom: 0.45,
  turnsToEyeBy: 0.12,
  leastAngle: 0.0035,
  petalSlim: 0.58,
  tumbles: 14,
  embersSpread: 0.6,
  emberSeconds: 7,
  emberDrifts: 0.35,
  emberMetres: 0.09,
  goneByLens: 0.7,
  sprayPerSecond: 1.5,
  sprayUp: 2.4,
  sprayOut: 1.3,
  clearOfLens: 1.9,
} as const;

export const POURED_WATER = {
  gravity: 9.8,
  sheetPerSecond: 3.4,
  threadsPerMetre: 11,
  thinsWithSpeed: 0.55,
  strays: 0.22,
  beadsPerSecond: 9,
  breaksUp: 0.5,
  sheetSlope: 0.12,
  clearMetres: 0.012,
  body: 0.24,
  lanes: 4,
  mostBeats: 2.99,
  slowestDrip: 3.4,
  swellsFor: 0.6,
  smallest: 0.013,
  largest: 0.026,
  hangs: 1.9,
  neckSeconds: 0.16,
  neckWide: 0.005,
  wobbleHertz: 6.5,
  wobble: 0.3,
  calmsIn: 0.45,
  stretchSeconds: 0.009,
  goo: 0.016,
  dripsFrom: 0.02,
  sprayStretch: 0.12,
  spraySize: 0.6,
} as const;

export const SANCTUARY_LOOK = {
  course: SANCTUARY.course,
  blockLong: 0.92,
  joint: 0.022,
  moss: 0.94,
  mossJoint: 0.09,
  dampMetres: 2.2,
  oxideRegion: 3.4,
  oxideWash: 0.36,
  oxideStain: 0.72,
  wetDarkens: 0.5,
  tideWet: 0.8,
  leafGlow: 0.75,
  flightGlow: 0.35,
  emberLight: [5.2, 1.1, 2.6],
  inlayGlow: 1.5,
  inlayNight: 0.6,
} as const;

const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const stuff = (name: (typeof STUFFS)[number]): string => `${STUFFS.indexOf(name)}u`;

export function sanctuaryWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}

struct Sanctuary {
  up: vec4f,
  east: vec4f,
  north: vec4f,
  moss: vec4f,
  tree: vec4f,
}

@group(1) @binding(0) var<uniform> sanctuary: Sanctuary;

const RUST = ${rgb(STONE_PAINT.rust)};
const VERDIGRIS = ${rgb(STONE_PAINT.verdigris)};
const STONE = ${stuff('stone')};
const INLAY = ${stuff('inlay')};
const PLANT = ${stuff('plant')};
const BARK = ${stuff('bark')};
const CANOPY = ${stuff('canopy')};
const FALL = ${stuff('fall')};
const GOO = ${f(POURED_WATER.goo)};
const LANE = ${f(FALLS.stripMetres / POURED_WATER.lanes)};
const SPRAY = ${stuff('spray')};
const SHOOT = ${stuff('shoot')};
const SPROUT = ${stuff('sprout')};
const EMBER = ${stuff('ember')};
const EMBER_LIGHT = ${rgb(SANCTUARY_LOOK.emberLight)};

struct StrokeIn {
  @location(0) at: vec3f,
  @location(1) middle: vec3f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) stroke: vec4u,
}

struct StrokeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) color: vec3f,
  @location(3) stroke: vec2f,
  @location(4) local: vec3f,
  @location(5) light: vec2f,
  @location(6) @interpolate(flat) own: f32,
  @location(7) @interpolate(flat) stuff: u32,
  @location(8) loose: f32,
}

fn lift() -> f32 {
  return sanctuary.up.w;
}

fn gone() -> f32 {
  return sanctuary.east.w;
}

fn pour() -> f32 {
  return sanctuary.north.w;
}

fn wet() -> f32 {
  return sanctuary.moss.w;
}

fn growth() -> f32 {
  return sanctuary.tree.x;
}

fn still() -> f32 {
  return sanctuary.tree.y;
}

fn partShare(born: f32, over: f32) -> f32 {
  return smoothstep(born, born + over, growth() + 0.0001);
}

fn crownScale() -> f32 {
  return mix(${f(TREE_GROWTH.treeStartsAt)}, 1.0, smoothstep(${f(TREE_GROWTH.treeFrom)}, 1.0, growth()));
}

struct Grown {
  middle: vec3f,
  size: f32,
}

fn grownPart(middle: vec3f, kind: u32, born: f32) -> Grown {
  if (kind == SHOOT || kind == SPROUT) {
    return Grown(middle, partShare(born, ${f(TREE_GROWTH.shootGrowsOver)}) * (1.0 - smoothstep(${f(TREE_GROWTH.shootFadesFrom)}, ${f(TREE_GROWTH.shootFadesBy)}, growth())));
  }
  let scale = crownScale();
  let foot = vec3f(0.0, sanctuary.tree.z, 0.0);
  return Grown(foot + (middle - foot) * scale, partShare(born, ${f(TREE_GROWTH.partGrowsOver)}) * sqrt(scale));
}

fn ownRoll(own: f32, salt: f32) -> f32 {
  return fract(sin(own * 91.7 + salt * 37.3) * 43758.5453);
}

fn isStroke(kind: u32) -> bool {
  return kind == PLANT || kind == CANOPY || kind == SPROUT;
}

fn swayAt(middle: vec3f, reach: f32) -> vec3f {
  let beat = frame.camera.w * ${f((2 * Math.PI) / SANCTUARY_LIFE.swaySeconds)} + dot(middle, vec3f(0.31, 0.17, 0.23));
  return ${f(SANCTUARY_LIFE.swayMetres)} * reach * vec3f(sin(beat) + 0.4 * sin(beat * 2.3 + middle.y), 0.12 * sin(beat * 1.7), cos(beat * 0.83) + 0.4 * sin(beat * 1.9 + middle.y));
}

struct Flight {
  middle: vec3f,
  size: f32,
  spin: f32,
  share: f32,
}

fn flightOf(middle: vec3f, own: f32) -> Flight {
  let first = ownRoll(own + dot(middle.xz, vec2f(0.013, 0.017)), 1.0);
  let second = ownRoll(own + dot(middle.xz, vec2f(0.019, 0.011)), 2.0);
  let waits = 1.0 - clamp(middle.y / ${f(SANCTUARY_LIFE.crownTop)}, 0.0, 1.0);
  let leaves = (waits * ${f(1 - SANCTUARY_LIFE.unevenness)} + first * ${f(SANCTUARY_LIFE.unevenness)}) * ${f(1 - SANCTUARY_LIFE.flightShare)};
  let share = clamp((gone() - leaves) / ${f(SANCTUARY_LIFE.flightShare)}, 0.0, 1.0);
  let eased = share * share * (3.0 - 2.0 * share);
  let turning = eased * ${f(SANCTUARY_LIFE.swirls)} * (0.8 + 0.4 * second);
  let away = length(middle.xz);
  let gathered = mix(away, away * ${f(SANCTUARY_LIFE.gathers)} + 1.4 * second, eased);
  let angle = atan2(middle.z, middle.x) + turning;
  let height = middle.y + share * share * ${f(SANCTUARY_LIFE.rises)} * (0.75 + 0.5 * second);
  let size = 1.0 - smoothstep(${f(SANCTUARY_LIFE.shrinksFrom)}, 1.0, share);
  return Flight(vec3f(gathered * cos(angle), height, gathered * sin(angle)), size, turning, share);
}

struct Ember {
  middle: vec3f,
  bright: f32,
}

fn emberOf(rest: vec3f, own: f32) -> Ember {
  let share = clamp((sanctuary.tree.w * (1.0 + ${f(SANCTUARY_LIFE.embersSpread)}) - own * ${f(SANCTUARY_LIFE.embersSpread)}), 0.0, 1.0);
  let falls = share * share * (3.0 - 2.0 * share);
  let beat = frame.camera.w * ${f((2 * Math.PI) / SANCTUARY_LIFE.emberSeconds)} * (0.7 + 0.6 * own) + own * 50.0;
  let crown = vec3f(rest.x * 0.18, ${f(SANCTUARY_LIFE.crownTop)} + 5.0 * own, rest.z * 0.18);
  let drift = ${f(SANCTUARY_LIFE.emberDrifts)} * vec3f(sin(beat), 0.5 * sin(beat * 1.7), cos(beat * 0.8));
  let place = vec3f(mix(crown.x, rest.x, sqrt(falls)), mix(crown.y, rest.y, falls), mix(crown.z, rest.z, sqrt(falls)));
  return Ember(place + drift, smoothstep(0.0, 0.15, share) * (0.7 + 0.3 * sin(beat * 2.1)));
}

struct Facing {
  right: vec3f,
  upward: vec3f,
}

fn facingEye(world: vec3f) -> Facing {
  let toEye = normalize(frame.camera.xyz - world);
  let right = normalize(cross(normalize(world), toEye));
  return Facing(right, cross(toEye, right));
}

fn turned(v: vec3f, angle: f32) -> vec3f {
  let c = cos(angle);
  let s = sin(angle);
  return vec3f(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
}

fn worldOf(local: vec3f) -> vec3f {
  let direction = normalize(sanctuary.up.xyz * SEA_RADIUS + sanctuary.east.xyz * local.x + sanctuary.north.xyz * local.z);
  return direction * (SEA_RADIUS + local.y);
}

fn worldDirection(local: vec3f) -> vec3f {
  return normalize(sanctuary.east.xyz * local.x + sanctuary.up.xyz * local.y + sanctuary.north.xyz * local.z);
}

fn sprayed(in: StrokeIn) -> vec3f {
  let rate = ${f(SANCTUARY_LIFE.sprayPerSecond)} * (0.7 + 0.6 * in.paint.a);
  let life = fract(frame.camera.w * rate + in.paint.a * 17.0);
  let time = life / rate;
  let foot = max(in.middle.y + lift(), 0.0);
  let outward = in.normal.xyz * ${f(SANCTUARY_LIFE.sprayOut)};
  let upward = ${f(SANCTUARY_LIFE.sprayUp)} * (0.5 + in.paint.a) - ${f(POURED_WATER.gravity)} * time;
  let thrown = outward * time + vec3f(0.0, (upward + ${f(POURED_WATER.gravity / 2)} * time) * time, 0.0);
  let rings = ${f(POURED_WATER.wobble)} * sin(time * ${f(POURED_WATER.wobbleHertz * 2 * Math.PI)} + in.paint.a * 30.0) * exp(-time / ${f(POURED_WATER.calmsIn)});
  let tall = 1.0 + rings + ${f(POURED_WATER.sprayStretch)} * abs(upward);
  let offset = in.at - in.middle;
  let shaped = vec3f(offset.x / tall, offset.y * tall, offset.z / tall) * ${f(POURED_WATER.spraySize)};
  return vec3f(in.middle.x, foot, in.middle.z) + thrown + shaped * smoothstep(0.02, 0.6, pour()) * sqrt(1.0 - life);
}

@vertex
fn strokeVertex(in: StrokeIn) -> StrokeOut {
  let kind = in.stroke.z;
  let raised = vec3f(0.0, lift(), 0.0);
  let corner = vec2f(in.stroke.xy) / 255.0;
  var out: StrokeOut;
  out.own = in.paint.a;
  out.stuff = kind;
  out.stroke = corner;
  out.color = in.paint.rgb * in.paint.rgb;
  out.local = in.at;
  out.light = vec2f(1.0, 0.0);
  out.loose = 0.0;
  var normal = in.normal.xyz;
  var offset = in.at - in.middle;
  var local = in.at + raised;
  var standsAt = in.middle;
  if (kind == BARK || kind == SHOOT || kind == CANOPY || kind == SPROUT) {
    let grown = grownPart(in.middle, kind, f32(in.stroke.w) / 255.0);
    standsAt = grown.middle;
    offset = offset * grown.size;
    local = standsAt + offset + raised;
  }
  var turnsToEye = 0.0;
  if (kind == CANOPY || kind == SPROUT) {
    let flight = flightOf(standsAt, in.paint.a);
    local = flight.middle + turned(offset, flight.spin) * flight.size + swayAt(in.middle, in.normal.w) * (1.0 - flight.share) + raised;
    normal = turned(normal, flight.spin);
    offset *= flight.size;
    standsAt = flight.middle;
    turnsToEye = smoothstep(0.0, ${f(SANCTUARY_LIFE.turnsToEyeBy)}, flight.share);
    out.loose = turnsToEye;
    out.light.y = turnsToEye;
  } else if (kind == PLANT) {
    local += swayAt(in.middle, in.normal.w);
  } else if (kind == FALL) {
    let foot = max(in.at.y + lift(), 0.0);
    local.y = select(in.middle.y + lift(), foot, in.stroke.y > 0u);
    out.local.y = local.y;
    out.light.y = in.middle.y + lift() - local.y;
  } else if (kind == SPRAY) {
    local = sprayed(in);
  }
  var world = worldOf(local);
  let middle = worldOf(standsAt + raised);
  if (turnsToEye > 0.0) {
    let facing = facingEye(middle);
    let half = length(offset);
    let least = select(0.0, distance(middle, frame.camera.xyz) * ${f(SANCTUARY_LIFE.leastAngle)}, half > 1e-4);
    let tumbles = in.paint.a * 40.0 + turnsToEye * gone() * ${f(SANCTUARY_LIFE.tumbles)} * (in.paint.a - 0.5);
    let petal = (corner - 0.5) * vec2f(${f(SANCTUARY_LIFE.petalSlim)}, 1.0);
    let spun = vec2f(petal.x * cos(tumbles) - petal.y * sin(tumbles), petal.x * sin(tumbles) + petal.y * cos(tumbles));
    let faced = middle + (facing.right * spun.x + facing.upward * spun.y) * max(half * 1.7, least);
    world = mix(world, faced, turnsToEye);
  }
  if (kind == EMBER) {
    let ember = emberOf(in.middle, in.paint.a);
    let place = worldOf(ember.middle + raised);
    let facing = facingEye(place);
    let wide = max(${f(SANCTUARY_LIFE.emberMetres)}, distance(place, frame.camera.xyz) * ${f(SANCTUARY_LIFE.leastAngle)}) * smoothstep(0.0, 0.2, ember.bright);
    world = place + (facing.right * (corner.x - 0.5) + facing.upward * (corner.y - 0.5)) * wide;
    out.light.y = ember.bright;
  } else if (isStroke(kind)) {
    world = mix(middle, world, smoothstep(${f(SANCTUARY_LIFE.goneByLens)}, ${f(SANCTUARY_LIFE.clearOfLens)}, distance(middle, frame.camera.xyz)));
    out.light.x = mix(standingVisibility(worldOf(in.middle + raised), frame.sun.xyz, SHADOW_STEPS_FAR), 1.0, turnsToEye);
  }
  out.world = world;
  out.normal = worldDirection(normal);
  let isWater = kind == FALL || kind == SPRAY;
  let isDry = isWater && (pour() < ${f(POURED_WATER.dripsFrom)} || in.middle.y + lift() < 0.05 - 1.1 * f32(kind == SPRAY));
  let isGone = (kind == BARK || kind == SHOOT) && gone() >= 0.5;
  out.clip = select(frame.viewProjection * vec4f(world, 1.0), vec4f(0.0, 0.0, -1.0, 1.0), isDry || isGone);
  return out;
}

fn bristles(in: StrokeOut) -> f32 {
  let across = in.stroke.x * 2.0 - 1.0;
  let ahead = in.stroke.y * 2.0 - 1.0;
  let hair = ownRoll(in.own + floor(in.stroke.x * 7.0) * 0.137, 3.0);
  let ragged = 1.0 - 0.38 * hair * (1.0 - 0.6 * in.loose);
  let body = across * across + pow(abs(ahead) / ragged, 3.0);
  if (body > 1.0) {
    discard;
  }
  return 0.82 + 0.34 * ownRoll(in.own + floor(in.stroke.x * 5.0) * 0.271, 4.0);
}

fn strokeLight(in: StrokeOut, color: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let view = normalize(frame.camera.xyz - in.world);
  let n = normalize(in.normal);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.light.x;
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let through = pow(max(dot(-view, sun), 0.0), 3.0) * ${f(SANCTUARY_LOOK.leafGlow)};
  return color * (sunLight * (wrap + through) + skyFacing(n, up, sun) * (0.75 + 0.35 * dot(n, up)));
}

fn laidStone(in: StrokeOut, n: vec3f, up: vec3f) -> vec3f {
  let radius = length(in.local.xz);
  let isWall = abs(dot(n, up)) < 0.5;
  let row = floor(in.local.y / ${f(SANCTUARY_LOOK.course)});
  let along = atan2(in.local.z, in.local.x) * radius / ${f(SANCTUARY_LOOK.blockLong)} + row * 0.5;
  let inRow = abs(fract(in.local.y / ${f(SANCTUARY_LOOK.course)}) - 0.5) * ${f(SANCTUARY_LOOK.course)};
  let inBlock = abs(fract(along) - 0.5) * ${f(SANCTUARY_LOOK.blockLong)};
  let toCourse = ${f(SANCTUARY_LOOK.course / 2)} - inRow;
  let toBlock = select(1.0, ${f(SANCTUARY_LOOK.blockLong / 2)} - inBlock, abs(dot(n, worldDirection(vec3f(in.local.x, 0.0, in.local.z)))) > 0.6);
  let onEdge = min(min(in.stroke.x, 1.0 - in.stroke.x), min(in.stroke.y, 1.0 - in.stroke.y)) * 0.7;
  let gap = select(onEdge, min(toCourse, toBlock), isWall);
  let joint = 1.0 - smoothstep(0.0, ${f(SANCTUARY_LOOK.joint)}, gap);
  let own = ownRoll(in.own + select(0.0, floor(along) * 0.31 + row * 0.17, isWall), 5.0);
  let brushed = 0.5 + 0.5 * gradientNoise3(in.local * vec3f(3.0, 11.0, 3.0), 61u);
  let paint = in.color * (0.72 + 0.36 * own + 0.26 * (brushed - 0.5)) * (1.0 - 0.5 * joint);
  let underJoint = select(0.0, fract(in.local.y / ${f(SANCTUARY_LOOK.course)}), isWall);
  return mossed(oxidized(paint, in.local, own, underJoint, isWall), in.local, dot(n, up), smoothstep(${f(SANCTUARY_LOOK.mossJoint)}, 0.0, gap), brushed);
}

fn grainAt(p: vec3f, salt: u32) -> f32 {
  return 0.5 + 0.5 * gradientNoise3(p, salt);
}

fn oxidized(paint: vec3f, p: vec3f, own: f32, underJoint: f32, isWall: bool) -> vec3f {
  let region = grainAt(p * ${f(1 / SANCTUARY_LOOK.oxideRegion)}, 68u);
  let isCopper = smoothstep(0.42, 0.58, region + 0.16 * (own - 0.5));
  let oxide = mix(RUST, VERDIGRIS, isCopper) * (0.65 + 0.7 * grainAt(p * 4.3, 69u));
  let weathered = smoothstep(0.35, 0.95, own) * ${f(SANCTUARY_LOOK.oxideWash)};
  let torn = grainAt(p * vec3f(1.9, 1.3, 1.9), 70u) * 0.65 + grainAt(p * vec3f(6.1, 4.0, 6.1), 71u) * 0.35;
  let patches = smoothstep(0.56, 0.64, torn) * 0.7;
  let threads = grainAt(p * vec3f(7.0, 0.32, 7.0), 72u) * 0.7 + grainAt(p * vec3f(17.0, 0.6, 17.0), 73u) * 0.3;
  let runs = select(0.0, smoothstep(0.55, 0.68, threads) * (0.45 + 0.55 * underJoint), isWall);
  let stained = clamp(weathered + max(patches, runs) * ${f(SANCTUARY_LOOK.oxideStain)}, 0.0, 0.92);
  return mix(paint, oxide * (0.55 + 0.9 * luminanceOf(paint)), stained);
}

fn luminanceOf(color: vec3f) -> f32 {
  return dot(color, vec3f(0.2126, 0.7152, 0.0722));
}

fn mossed(stone: vec3f, p: vec3f, facingUp: f32, crack: f32, brushed: f32) -> vec3f {
  let broad = grainAt(p * 0.55, 62u);
  let clumps = grainAt(p * 5.2, 74u) * 0.6 + grainAt(p * 13.0, 75u) * 0.4;
  let damp = 1.0 - smoothstep(0.2, ${f(SANCTUARY_LOOK.dampMetres)}, p.y);
  let settles = max(facingUp, 0.0);
  let held = broad + 0.05 * settles + 0.42 * crack * smoothstep(0.35, 0.65, broad) + 0.24 * damp * (1.0 - 0.6 * settles) + 0.5 * (clumps - 0.5) - 0.02 * max(p.y - 1.0, 0.0);
  let cover = smoothstep(0.66, 0.74, held) * step(-0.2, p.y);
  let rim = 1.0 - smoothstep(0.7, 0.86, held);
  let cushion = sanctuary.moss.rgb * vec3f(0.82, 0.86, 0.9) * (0.4 + 0.8 * clumps + 0.25 * brushed);
  let mossy = mix(cushion, sanctuary.moss.rgb * vec3f(1.2, 1.12, 0.7), rim * 0.6);
  let shade = 1.0 - 0.3 * smoothstep(0.58, 0.66, held) * (1.0 - cover);
  return mix(stone * shade, mossy, cover * ${f(SANCTUARY_LOOK.moss)});
}

fn melted(a: f32, b: f32) -> f32 {
  let near = max(GOO - abs(a - b), 0.0) / GOO;
  return min(a, b) - near * near * GOO * 0.25;
}

fn capsuleGap(p: vec2f, top: f32, bottom: f32, wide: f32) -> f32 {
  return length(vec2f(p.x, p.y - clamp(p.y, top, bottom))) - wide;
}

fn dripGap(p: vec2f, lane: f32, own: f32) -> f32 {
  let first = ownRoll(own + lane * 0.173, 11.0);
  let second = ownRoll(own + lane * 0.311, 12.0);
  let beats = floor(1.0 + first * ${f(POURED_WATER.mostBeats)});
  let every = ${f(POURED_WATER.slowestDrip)} / beats;
  let seconds = fract(frame.camera.w / every + second) * every;
  let swells = every * ${f(POURED_WATER.swellsFor)};
  let grown = pow(clamp(seconds / swells, 0.0, 1.0), 0.45);
  let radius = mix(${f(POURED_WATER.smallest)}, ${f(POURED_WATER.largest)}, second * second);
  let hung = radius * ${f(POURED_WATER.hangs)};
  let x = p.x - (lane + 0.25 + 0.5 * first) * LANE;
  if (seconds < swells) {
    let sag = hung * grown * grown;
    return melted(capsuleGap(vec2f(x, p.y), 0.0, sag * 0.5, radius * 0.45 * grown), length(vec2f(x, p.y - sag)) - radius * grown);
  }
  let free = seconds - swells;
  let speed = ${f(POURED_WATER.gravity)} * free;
  let fallen = hung + 0.5 * speed * free;
  let rings = ${f(POURED_WATER.wobble)} * sin(free * ${f(POURED_WATER.wobbleHertz * 2 * Math.PI)}) * exp(-free / ${f(POURED_WATER.calmsIn)});
  let shaped = vec2f(x * (1.0 + rings), (p.y - fallen) / (1.0 + rings));
  let drop = capsuleGap(shaped, -speed * ${f(POURED_WATER.stretchSeconds)}, 0.0, radius);
  let left = 1.0 - free / ${f(POURED_WATER.neckSeconds)};
  let bead = length(vec2f(x, p.y)) - radius * 0.4 * max(left, 0.0);
  if (left <= 0.0) {
    return drop;
  }
  return melted(melted(drop, bead), capsuleGap(vec2f(x, p.y), 0.0, fallen, ${f(POURED_WATER.neckWide)} * left));
}

fn secondsFallen(drop: f32) -> f32 {
  return sqrt(2.0 * max(drop, 0.0) / ${f(POURED_WATER.gravity)});
}

fn sheetGap(across: f32, drop: f32, edge: f32, own: f32) -> f32 {
  let falls = secondsFallen(drop);
  let left = (frame.camera.w - falls) * ${f(POURED_WATER.sheetPerSecond)};
  let strays = across + ${f(POURED_WATER.strays)} * falls * gradientNoise3(vec3f(left * 0.6, own * 7.0, 0.5), 62u);
  let threads = 0.5 + 0.5 * gradientNoise3(vec3f(strays * ${f(POURED_WATER.threadsPerMetre)}, left * 0.55, own * 9.0), 63u);
  let torn = 0.5 + 0.5 * gradientNoise3(vec3f(strays * 7.0, left * 1.5, own * 5.0), 64u);
  let thins = 1.0 / (1.0 + ${f(POURED_WATER.thinsWithSpeed)} * falls);
  let held = (0.6 * smoothstep(0.05, 0.9, pour()) * thins + 0.1 * smoothstep(0.02, 0.3, pour())) * edge;
  let beads = gradientNoise3(vec3f(strays * 9.0, left * ${f(POURED_WATER.beadsPerSecond / POURED_WATER.sheetPerSecond)}, own * 13.0), 66u);
  return (threads * 0.6 + torn * 0.4 + beads * ${f(POURED_WATER.breaksUp)} * falls - held) * ${f(POURED_WATER.sheetSlope)};
}

fn waterGap(across: f32, drop: f32, own: f32) -> f32 {
  let edge = 1.0 - pow(abs(across / ${f(FALLS.stripMetres)} * 2.0 - 1.0), 4.0);
  var gap = sheetGap(across, drop, edge, own);
  let lane = clamp(floor(across / LANE), 0.0, ${f(POURED_WATER.lanes - 1)});
  if (ownRoll(own + lane * 0.077, 13.0) < 0.25 + pour()) {
    gap = melted(gap, dripGap(vec2f(across, drop), lane, own));
  }
  return gap;
}

fn fallingWater(in: StrokeOut) -> vec3f {
  let across = in.stroke.x * ${f(FALLS.stripMetres)};
  let gap = waterGap(across, in.light.y, in.own);
  if (gap > 0.0) {
    discard;
  }
  let depth = 1.0 - exp(gap / ${f(POURED_WATER.clearMetres)});
  let rim = 1.0 - smoothstep(0.0, 0.6, depth);
  let left = (frame.camera.w - secondsFallen(in.light.y)) * ${f(POURED_WATER.sheetPerSecond)};
  let glint = smoothstep(0.6, 0.82, 0.5 + 0.5 * gradientNoise3(vec3f(across * 34.0, left * 1.8, in.own * 3.0), 65u));
  return in.color * (${f(POURED_WATER.body)} + 0.22 * depth) + vec3f(0.32 * rim * rim + 0.85 * glint * depth);
}

@fragment
fn strokeFragment(in: StrokeOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
  }
  let up = normalize(in.world);
  if (in.stuff == EMBER) {
    let away = length(in.stroke * 2.0 - 1.0);
    if (away > 1.0) {
      discard;
    }
    return vec4f(EMBER_LIGHT * in.light.y * (1.25 - away), 1.0);
  }
  if (isStroke(in.stuff)) {
    let color = in.color * bristles(in);
    return vec4f(strokeLight(in, color) + color * in.light.y * ${f(SANCTUARY_LOOK.flightGlow)}, 1.0);
  }
  let sun = frame.sun.xyz;
  if (in.stuff == FALL || in.stuff == SPRAY) {
    var water = in.color;
    if (in.stuff == FALL) {
      water = fallingWater(in);
    } else if (length(in.stroke * 2.0 - 1.0) > 1.0) {
      discard;
    }
    return vec4f(water * (sunLightAt(in.world, sun, frame.sun.w) * 0.55 + skyAmbient(up, sun) * 1.2), 1.0);
  }
  let n = normalize(in.normal);
  if (in.stuff == BARK || in.stuff == SHOOT) {
    let grain = 0.5 + 0.5 * gradientNoise3(in.local * vec3f(5.0, 1.3, 5.0), 65u);
    let torn = 0.5 + 0.5 * gradientNoise3(in.local * 2.2, 66u);
    let edge = torn - gone() * 3.4 + 0.25;
    if (gone() > 0.0 && edge < 0.0) {
      discard;
    }
    let ember = select(0.0, 1.0 - smoothstep(0.0, 0.12, edge), gone() > 0.0);
    return vec4f(litSurface(in.world, n, in.color * (0.6 + 0.8 * grain), 0.85) + vec3f(1.0, 0.45, 0.5) * ember, 1.0);
  }
  let night = 1.0 - smoothstep(-0.12, 0.12, dot(up, sun));
  if (in.stuff == INLAY) {
    let reached = smoothstep(0.0, 0.18, gone() * 1.3 - in.own);
    let front = reached * (1.0 - smoothstep(0.18, 0.75, gone() * 1.3 - in.own));
    let glow = ${f(SANCTUARY_LOOK.inlayNight)} * night + ${f(SANCTUARY_LOOK.inlayGlow)} * (front + 0.22 * reached) * still();
    return vec4f(litSurface(in.world, n, in.color * 0.8, 1.0) + in.color * glow, 1.0);
  }
  let tide = ${f(SANCTUARY_LOOK.tideWet)} * (1.0 - smoothstep(0.1, 1.3, in.local.y + 0.4 * gradientNoise3(in.local * 1.3, 76u)));
  let soaked = max(wet(), tide) * (0.55 + 0.45 * smoothstep(0.3, 0.7, 0.5 + 0.5 * gradientNoise3(in.local * vec3f(1.6, 0.25, 1.6), 67u)));
  let albedo = laidStone(in, n, up) * (1.0 - ${f(SANCTUARY_LOOK.wetDarkens)} * soaked);
  let foot = mix(0.55, 1.0, smoothstep(0.0, 0.5, in.local.y - ${f(SANCTUARY.floor)} + max(dot(n, up), 0.0)));
  let view = normalize(frame.camera.xyz - in.world);
  let shine = pow(max(dot(reflect(-view, n), sun), 0.0), 60.0) * soaked * 0.5;
  let sheen = pow(1.0 - max(dot(n, view), 0.0), 4.0) * soaked * 0.5;
  return vec4f(litSurface(in.world, n, albedo, foot) + sunLightAt(in.world, sun, frame.sun.w) * shine + skyAmbient(up, sun) * sheen, 1.0);
}
`;
}
