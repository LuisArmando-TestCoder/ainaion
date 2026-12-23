/** @central How a sanctuary is drawn: laid stone stained by rust and verdigris that runs down from its joints, moss where water rests, wet where it rose from the sea, gold inlay that lights up as the tree lets go, plants and leaves as bristled strokes of paint that sway, the water that pours off the walls while they climb, and the tree's strokes in flight. A stroke's whole path is a function of `gone`, and its size and place while the tree grows back are a function of `growth`, which at one leaves everything exactly where the plan put it. SANCTUARY_LIFE holds how things move, SANCTUARY_LOOK how they are painted. */
import { STUFFS } from '../../mesh/sanctuary/model.ts';
import { STONE_PAINT } from '../../world/sanctuary-paint.ts';
import { SANCTUARY } from '../../world/sanctuary-plan.ts';
import { TREE_GROWTH } from '../../world/tree-growth.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';

export const SANCTUARY_LIFE = {
  swayMetres: 0.55,
  swaySeconds: 5.2,
  leavesOver: 0.68,
  flightShare: 0.32,
  rises: 5.5,
  swirls: 2.6,
  widens: 0.7,
  motes: 0.13,
  moteTurnsPerSecond: 0.16,
  fallMetresPerSecond: 5,
  sprayPerSecond: 1.5,
  sprayUp: 2.4,
  sprayOut: 1.3,
  clearOfLens: 1.15,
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
  flightGlow: 0.55,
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
const SPRAY = ${stuff('spray')};
const SHOOT = ${stuff('shoot')};
const SPROUT = ${stuff('sprout')};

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
  let first = ownRoll(own, 1.0);
  let second = ownRoll(own + middle.x * 0.13, 2.0);
  let leaves = (first * 0.8 + 0.2 * clamp(1.0 - middle.y / 12.0, 0.0, 1.0)) * ${f(SANCTUARY_LIFE.leavesOver)};
  let share = clamp((gone() - leaves) / ${f(SANCTUARY_LIFE.flightShare)}, 0.0, 1.0);
  let eased = share * share * (3.0 - 2.0 * share);
  let isMote = second < ${f(SANCTUARY_LIFE.motes)};
  let turning = eased * ${f(SANCTUARY_LIFE.swirls)} * (0.5 + first) + select(0.0, frame.camera.w * ${f(SANCTUARY_LIFE.moteTurnsPerSecond)} * eased * (0.6 + first), isMote);
  let away = length(middle.xz);
  let widened = mix(away, select(away + 1.2, 2.2 + 5.5 * first, isMote), eased) + ${f(SANCTUARY_LIFE.widens)} * eased * sin(share * 9.0 + first * 20.0);
  let angle = atan2(middle.z, middle.x) + turning;
  let height = mix(middle.y + eased * ${f(SANCTUARY_LIFE.rises)} * (0.4 + first), 1.0 + 7.0 * fract(first * 7.0) + 0.5 * sin(frame.camera.w * 0.6 + first * 30.0), select(0.0, eased, isMote));
  let size = select(1.0 - eased, mix(1.0, 0.42, eased), isMote);
  return Flight(vec3f(widened * cos(angle), height, widened * sin(angle)), size, turning, share);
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
  let life = fract(frame.camera.w * ${f(SANCTUARY_LIFE.sprayPerSecond)} * (0.7 + 0.6 * in.paint.a) + in.paint.a * 17.0);
  let time = life / ${f(SANCTUARY_LIFE.sprayPerSecond)};
  let foot = max(in.middle.y + lift(), 0.0);
  let thrown = in.normal.xyz * ${f(SANCTUARY_LIFE.sprayOut)} * time + vec3f(0.0, ${f(SANCTUARY_LIFE.sprayUp)} * (0.5 + in.paint.a) * time - 4.9 * time * time, 0.0);
  return vec3f(in.middle.x, foot, in.middle.z) + thrown + (in.at - in.middle) * smoothstep(0.02, 0.6, pour()) * (1.0 - life);
}

@vertex
fn strokeVertex(in: StrokeIn) -> StrokeOut {
  let kind = in.stroke.z;
  var out: StrokeOut;
  out.own = in.paint.a;
  out.stuff = kind;
  out.stroke = vec2f(in.stroke.xy) / 255.0;
  out.color = in.paint.rgb * in.paint.rgb;
  out.local = in.at;
  out.light = vec2f(1.0, 0.0);
  var normal = in.normal.xyz;
  var offset = in.at - in.middle;
  var local = in.at + vec3f(0.0, lift(), 0.0);
  var standsAt = in.middle;
  if (kind == BARK || kind == SHOOT || kind == CANOPY || kind == SPROUT) {
    let grown = grownPart(in.middle, kind, f32(in.stroke.w) / 255.0);
    if (grown.size <= 0.0) {
      out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
      return out;
    }
    standsAt = grown.middle;
    offset = (in.at - in.middle) * grown.size;
    local = standsAt + offset + vec3f(0.0, lift(), 0.0);
  }
  if (kind == CANOPY || kind == SPROUT) {
    let flight = flightOf(standsAt, in.paint.a);
    local = flight.middle + turned(offset, flight.spin) * flight.size * still() + swayAt(in.middle, in.normal.w) * (1.0 - flight.share) + vec3f(0.0, lift(), 0.0);
    normal = turned(normal, flight.spin);
    out.light.y = 4.0 * flight.share * (1.0 - flight.share) + select(0.0, 0.7, flight.share >= 1.0);
  } else if (kind == PLANT) {
    local += swayAt(in.middle, in.normal.w);
  } else if (kind == FALL) {
    let foot = max(in.at.y + lift(), 0.0);
    local.y = select(in.middle.y + lift(), foot, in.stroke.y > 0u);
    out.local.y = local.y;
  } else if (kind == SPRAY) {
    local = sprayed(in);
  }
  let world = worldOf(local);
  out.world = world;
  out.normal = worldDirection(normal);
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  let isWater = kind == FALL || kind == SPRAY;
  let isDry = isWater && (pour() < 0.02 || in.middle.y + lift() < 0.05 - 1.1 * f32(kind == SPRAY));
  let isOnLens = isStroke(kind) && distance(world, frame.camera.xyz) < ${f(SANCTUARY_LIFE.clearOfLens)};
  if (isDry || isOnLens || ((kind == BARK || kind == SHOOT) && gone() >= 0.5)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
    return out;
  }
  if (isStroke(kind)) {
    out.light.x = standingVisibility(worldOf(standsAt + vec3f(0.0, lift(), 0.0)), frame.sun.xyz, SHADOW_STEPS_FAR);
  }
  return out;
}

fn bristles(in: StrokeOut) -> f32 {
  let across = in.stroke.x * 2.0 - 1.0;
  let ahead = in.stroke.y * 2.0 - 1.0;
  let hair = ownRoll(in.own + floor(in.stroke.x * 7.0) * 0.137, 3.0);
  let ragged = 1.0 - 0.38 * hair;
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
  return color * (sunLight * (wrap + through) + skyAmbient(up, sun) * (0.75 + 0.35 * dot(n, up)));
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
  let held = broad + 0.2 * settles + 0.42 * crack * smoothstep(0.35, 0.65, broad) + 0.24 * damp + 0.5 * (clumps - 0.5) - 0.02 * max(p.y - 1.0, 0.0);
  let cover = smoothstep(0.66, 0.74, held) * step(-0.2, p.y);
  let rim = 1.0 - smoothstep(0.7, 0.86, held);
  let cushion = sanctuary.moss.rgb * vec3f(0.82, 0.86, 0.9) * (0.4 + 0.8 * clumps + 0.25 * brushed);
  let mossy = mix(cushion, sanctuary.moss.rgb * vec3f(1.2, 1.12, 0.7), rim * 0.6);
  let shade = 1.0 - 0.3 * smoothstep(0.58, 0.66, held) * (1.0 - cover);
  return mix(stone * shade, mossy, cover * ${f(SANCTUARY_LOOK.moss)});
}

fn fallingWater(in: StrokeOut) -> vec3f {
  let time = frame.camera.w * ${f(SANCTUARY_LIFE.fallMetresPerSecond)};
  let along = atan2(in.local.z, in.local.x) * 19.0;
  let threads = 0.5 + 0.5 * gradientNoise3(vec3f(along * 5.5, in.local.y * 0.55 + time * 0.55, in.own * 9.0), 63u);
  let torn = 0.5 + 0.5 * gradientNoise3(vec3f(along * 2.0, in.local.y * 1.6 + time * 1.6, in.own * 5.0), 64u);
  let edge = 1.0 - pow(abs(in.stroke.x * 2.0 - 1.0), 4.0);
  if (threads * 0.7 + torn * 0.3 > (0.2 + 0.42 * pour()) * edge) {
    discard;
  }
  return mix(in.color * 0.55, vec3f(0.95), smoothstep(0.35, 0.1, threads));
}

@fragment
fn strokeFragment(in: StrokeOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
  }
  let up = normalize(in.world);
  if (isStroke(in.stuff)) {
    let color = in.color * bristles(in);
    return vec4f(strokeLight(in, color) + color * in.light.y * ${f(SANCTUARY_LOOK.flightGlow)}, 1.0);
  }
  let sun = frame.sun.xyz;
  if (in.stuff == FALL || in.stuff == SPRAY) {
    var water = in.color;
    if (in.stuff == FALL) {
      water = fallingWater(in);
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
