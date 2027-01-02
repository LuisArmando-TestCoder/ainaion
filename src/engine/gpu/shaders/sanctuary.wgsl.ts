/** @central How a sanctuary is drawn: laid stone with the skin of all built stone (mappings/textures/laid-stone.wgsl.ts), stained by rust and verdigris that run down it, every stone a shape within reach (`laidVertex`), a face that is turned away left out, so no crack shows the lit back of a wall, wet where it rose from the sea, gold inlay that lights up as the tree lets go, plants and leaves as bristled strokes of paint that sway, the water that pours off the walls while they climb, and the tree's strokes in flight. A stroke's whole path is a function of `gone`, and its size and place while the tree grows back are a function of `growth`, which at one leaves everything exactly where the plan put it. The revealing tree keeps its bark and crown, which only light up, and lets a single petal go: GIFT is how that petal looks, and where it is comes with the frame. SANCTUARY_LIFE holds how things move, SANCTUARY_LOOK how they are painted. */
import { FLOATING_LIGHT_WGSL, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { SKY_FRAME } from '../../world/sky.ts';
import { BOND_TILE, bondedPieceWgsl, CODE_BITS, STONE_BONDS, STONE_SHAPES, STONE_SIZE_WGSL } from '../../mappings/geometry/index.ts';
import { barkHabit, laidStoneBesideTreeWgsl, livingTreeWgsl } from '../../mappings/textures/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { ALONG_LIMB_WGSL, PETAL_MARK } from '../../mesh/sanctuary/brush.ts';
import { STUFFS } from '../../mesh/sanctuary/model.ts';
import { STONE_PAINT } from '../../world/sanctuary-paint.ts';
import { SANCTUARY } from '../../world/sanctuary-plan.ts';
import { TREE_GROWTH } from '../../world/tree-growth.ts';
import { BONDED_PIECES_WGSL } from './baked-faces.wgsl.ts';
import { LAID_VERTEX_WGSL } from './laid-vertex.wgsl.ts';
import { vec3 } from './wgsl-values.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { POURED_WATER, POURED_WATER_WGSL } from './poured-water.wgsl.ts';
import { sanctuaryFrameWgsl } from './sanctuary-frame.wgsl.ts';
import { turfOf } from '../../world/turf-plan.ts';
import { COURT_BOUNCE } from './lawn-light.wgsl.ts';
import { turfGroundWgsl } from './turf-ground.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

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

export const GIFT = {
  tall: 0.26,
  slim: 0.8,
  narrows: 0.34,
  notch: 0.34,
  notchSlope: 1.5,
  pale: 0.45,
  edgeOn: 0.4,
  crownFrom: 6,
  crownGlow: 0.5,
  petalGlow: 2.2,
} as const;

export const SANCTUARY_LOOK = {
  joint: 0.011,
  turnedFrom: 0.05,
  drums: 1.2,
  tones: { second: [0.15, 0.4], third: [0.42, 0.66], fourth: [0.7, 0.94], spread: 0.09 },
  mortar: [0.5, 0.46, 0.4],
  soiled: { metres: 0.045, by: 0.34 },
  streak: [0.5, 0.5, 0.48],
  aged: 0.25,
  trodden: 0.9,
  arrisLit: 0.65,
  moss: { paint: [0.24, 0.27, 0.22], mossy: -0.52 },
  damp: { foot: 0.4, metres: 2.2 },
  oxide: { region: 0.0735, patch: 0.45, threads: [1.75, 0.08, 1.75], from: [0.22, 0.4], runs: [0.16, 0.42], wash: 0.3, stain: 0.66 },
  wetDarkens: 0.5,
  tideWet: 0.8,
  tideTop: 1.8,
  seeps: 0.5,
  leafGlow: 0.75,
  flightGlow: 0.35,
  emberLight: [5.2, 1.1, 2.6],
  inlayGlow: 1.5,
  inlayNight: 0.6,
  shootAge: 0.1,
  leafWorn: 0.1,
  dryDims: 0.45,
  bark: { deep: [0.3, 0.27, 0.28], lit: [1.5, 1.4, 1.35], grey: [1.45, 1.4, 1.4], moss: [0.055, 0.085, 0.022], mossy: -0.12 },
} as const;

const L = SANCTUARY_LOOK;
const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;
const risesOf = ({ deep, arris }: { readonly deep: number; readonly arris: number }): string => `vec3f(${f(deep)}, 0.0, ${f(arris)})`;
const stuff = (name: (typeof STUFFS)[number]): string => `${STUFFS.indexOf(name)}u`;

const RISES = { ashlar: risesOf(STONE_SHAPES.ashlar), paving: risesOf(STONE_SHAPES.paving) } as const;

export function sanctuaryWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${POURED_WATER_WGSL}
${turfGroundWgsl(turfOf(plan))}

${sanctuaryFrameWgsl(plan)}
@group(1) @binding(1) var grit: texture_3d<f32>;
@group(1) @binding(2) var gritSampler: sampler;
@group(1) @binding(3) var lumps: texture_3d<f32>;
${livingTreeWgsl()}
${laidStoneBesideTreeWgsl()}
${LAID_VERTEX_WGSL}
${STONE_SIZE_WGSL}
const TILE = ${f(BOND_TILE)};
${BONDED_PIECES_WGSL}
const STONE_TONES = array<vec3f, 8>(${[...STONE_PAINT.pale, ...STONE_PAINT.paver].map(rgb).join(', ')});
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
const EMBER = ${stuff('ember')};
const PETAL = ${stuff('petal')};
const TURF = ${stuff('turf')};
const EMBER_LIGHT = ${rgb(SANCTUARY_LOOK.emberLight)};

struct StrokeIn {
  @location(0) at: vec3f,
  @location(1) middle: vec3f,
  @location(2) normal: vec4f,
  @location(3) paint: vec4f,
  @location(4) stroke: vec4u,
}

${THROUGH_LIGHT_WGSL}
${ALONG_LIMB_WGSL}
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
  @location(9) grown: vec3f,
  @location(10) @interpolate(flat) isPetal: u32,
  @location(11) @interpolate(flat) laid: u32,
  @location(12) on: vec2f,
  @location(13) shaped: vec2f,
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

struct Risen {
  middle: vec3f,
  size: f32,
}

fn grownPart(middle: vec3f, kind: u32, born: f32) -> Risen {
  if (kind == SHOOT || kind == SPROUT) {
    return Risen(middle, partShare(born, ${f(TREE_GROWTH.shootGrowsOver)}) * (1.0 - smoothstep(${f(TREE_GROWTH.shootFadesFrom)}, ${f(TREE_GROWTH.shootFadesBy)}, growth())));
  }
  let scale = crownScale();
  let foot = vec3f(0.0, sanctuary.tree.z, 0.0);
  return Risen(foot + (middle - foot) * scale, partShare(born, ${f(TREE_GROWTH.partGrowsOver)}) * sqrt(scale));
}

fn isStroke(kind: u32) -> bool {
  return kind == PLANT || kind == CANOPY || kind == SPROUT || kind == PETAL;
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

fn giftGlow() -> f32 {
  return sanctuary.gift.y;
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

${FLOATING_LIGHT_WGSL}
fn turnedToEye(world: vec3f, spot: vec2f) -> vec3f {
  return facingEye(normalize(frame.camera.xyz - world), normalize(world), spot);
}

fn turned(v: vec3f, angle: f32) -> vec3f {
  let c = cos(angle);
  let s = sin(angle);
  return vec3f(v.x * c - v.z * s, v.y, v.x * s + v.z * c);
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
  return vec3f(in.middle.x, foot, in.middle.z) + thrown + shaped * smoothstep(0.02, 0.6, pour()) * sqrt(max(1.0 - life, 0.0));
}

@vertex
fn strokeVertex(in: StrokeIn) -> StrokeOut {
  let kind = in.stroke.z % ${PETAL_MARK}u;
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
  out.laid = select(0u, u32(in.middle.z), kind == STONE);
  out.on = in.middle.xy;
  out.shaped = vec2f(0.0);
  out.isPetal = in.stroke.z / ${PETAL_MARK}u;
  out.grown = vec3f((corner * 2.0 - 1.0) * length(in.at - in.middle), alongLimb(in.normal.w, in.stroke.z / ${PETAL_MARK}u)) + in.paint.a * 53.0;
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
    out.light.y = turnsToEye + giftGlow() * ${f(GIFT.crownGlow)} * smoothstep(${f(GIFT.crownFrom - 2)}, ${f(GIFT.crownFrom)}, in.middle.y);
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
  var middle = worldOf(standsAt + raised);
  if (turnsToEye > 0.0) {
    let half = length(offset);
    let least = select(0.0, distance(middle, frame.camera.xyz) * ${f(SANCTUARY_LIFE.leastAngle)}, half > 1e-4);
    let tumbles = in.paint.a * 40.0 + turnsToEye * gone() * ${f(SANCTUARY_LIFE.tumbles)} * (in.paint.a - 0.5);
    let petal = (corner - 0.5) * vec2f(${f(SANCTUARY_LIFE.petalSlim)}, 1.0);
    let spun = vec2f(petal.x * cos(tumbles) - petal.y * sin(tumbles), petal.x * sin(tumbles) + petal.y * cos(tumbles));
    let faced = middle + turnedToEye(middle, spun) * max(half * 1.7, least);
    world = mix(world, faced, turnsToEye);
  }
  if (kind == PETAL) {
    middle = worldOf(sanctuary.petal.xyz + raised);
    let tall = max(${f(GIFT.tall)}, distance(middle, frame.camera.xyz) * ${f(SANCTUARY_LIFE.leastAngle)}) * sanctuary.petal.w;
    let tilt = sanctuary.gift.x;
    let petal = (corner - 0.5) * vec2f(${f(GIFT.slim)} * mix(${f(GIFT.edgeOn)}, 1.0, cos(tilt)), 1.0) * tall;
    world = middle + turnedToEye(middle, vec2f(petal.x * cos(tilt) - petal.y * sin(tilt), petal.x * sin(tilt) + petal.y * cos(tilt)));
    turnsToEye = 1.0;
    out.light.y = ${f(GIFT.petalGlow)};
  }
  if (kind == EMBER) {
    let ember = emberOf(in.middle, in.paint.a);
    let place = worldOf(ember.middle + raised);
    let wide = max(${f(SANCTUARY_LIFE.emberMetres)}, distance(place, frame.camera.xyz) * ${f(SANCTUARY_LIFE.leastAngle)}) * smoothstep(0.0, 0.2, ember.bright);
    world = place + turnedToEye(place, corner - 0.5) * wide;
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
  let isTurned = out.laid > 0u && dot(out.normal, frame.camera.xyz - world) < -${f(L.turnedFrom)};
  out.clip = select(frame.viewProjection * vec4f(world, 1.0), vec4f(0.0, 0.0, -1.0, 1.0), isDry || isGone || isTurned);
  return out;
}

@vertex
fn laidVertex(corner: LaidCorner) -> StrokeOut {
  let size = corner.made >> ${CODE_BITS}u;
  let isPaver = size > 0u;
  let raised = vec3f(0.0, lift(), 0.0);
  let away = distance(worldOf(corner.at + raised), frame.camera.xyz);
  let settled = settledStone(corner, select(${RISES.ashlar}, ${RISES.paving}, isPaver), select(${f(STONE_SHAPES.ashlar.deep)}, ${f(STONE_SHAPES.paving.deep)}, isPaver), away, ${f(L.arrisLit)});
  var out: StrokeOut;
  out.local = settled.local;
  out.world = worldOf(settled.local + raised);
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  out.normal = worldDirection(settled.normal);
  out.own = corner.out.w;
  out.stuff = STONE;
  out.stroke = vec2f(0.5);
  out.light = vec2f(1.0, 0.0);
  out.laid = 1u + size;
  out.on = corner.on;
  out.shaped = vec2f(settled.kept, settled.stands);
  return out;
}

fn bristles(in: StrokeOut) -> f32 {
  let across = in.stroke.x * 2.0 - 1.0;
  let ahead = in.stroke.y * 2.0 - 1.0;
  let hair = ownRoll(in.own + floor(in.stroke.x * 7.0) * 0.137, 3.0);
  let ragged = 1.0 - 0.38 * hair * (1.0 - 0.6 * in.loose);
  let body = across * across + pow(max(abs(ahead) / ragged, 0.0), 3.0);
  if (body > 1.0) {
    discard;
    return 0.0;
  }
  return 0.82 + 0.34 * ownRoll(in.own + floor(in.stroke.x * 5.0) * 0.271, 4.0);
}

fn petalPaint(in: StrokeOut) -> vec3f {
  let across = abs(in.stroke.x * 2.0 - 1.0);
  let ahead = in.stroke.y * 2.0 - 1.0;
  let wide = sqrt(max(1.0 - ahead * ahead, 0.0)) * (1.0 - ${f(GIFT.narrows)} * (1.0 - ahead));
  if (across > wide || ahead > 1.0 - max(${f(GIFT.notch)} - across * ${f(GIFT.notchSlope)}, 0.0)) {
    discard;
    return vec3f(0.0);
  }
  return mix(vec3f(1.0), in.color, 1.0 - ${f(GIFT.pale)} * (1.0 - across) * (0.5 + 0.5 * ahead));
}

fn strokeSkin(in: StrokeOut, place: LeafPlace) -> vec3f {
  if (in.isPetal == 1u) {
    return livingPetal(place, 0.0).tone;
  }
  let worn = livingLeaf(place, leafAge(in.own, ${f(SANCTUARY_LOOK.leafWorn)} - ${f(SANCTUARY_LOOK.leafWorn)} * sanctuary.gift.z));
  return worn.tone * mix(1.0, ${f(SANCTUARY_LOOK.dryDims)}, max(worn.aged.dry, worn.aged.spot));
}

fn strokeLight(in: StrokeOut, color: vec3f) -> vec3f {
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let view = normalize(frame.camera.xyz - in.world);
  let n = normalize(in.normal);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * in.light.x;
  let wrap = clamp((dot(n, sun) + 0.35) / 1.35, 0.0, 1.0);
  let through = shinesThrough(dot(-view, sun), 3.0) * ${f(SANCTUARY_LOOK.leafGlow)};
  return color * (sunLight * (wrap + through) + skyFacing(n, up, sun) * (0.75 + 0.35 * dot(n, up)));
}

fn shareDrawn(gap: f32, metres: f32, pixel: f32) -> f32 {
  let wide = max(pixel, metres);
  return (1.0 - smoothstep(0.35 * wide, 1.25 * wide, gap)) * metres / wide;
}

struct Cut {
  gap: f32,
  own: f32,
  block: f32,
}

fn cutOf(in: StrokeOut, facesUp: f32) -> Cut {
  if (in.laid == 0u) {
    let drum = in.local.y * ${f(L.drums)};
    return Cut(select(1.0, (0.5 - abs(fract(drum) - 0.5)) / ${f(L.drums)}, abs(facesUp) < 0.5), fract(in.own + floor(drum) * 0.381966), in.own);
  }
  if (in.laid > 1u) {
    let size = stoneSize(in.laid - 1u);
    return Cut(min(min(in.on.x, size.x - in.on.x), min(in.on.y, size.y - in.on.y)), in.own, in.own);
  }
  let piece = ${bondedPieceWgsl(STONE_BONDS.ashlar, 'in.on')};
  return Cut(piece.edge, piece.chance.x, piece.chance.w);
}

fn stoneTone(own: f32, isPaver: bool) -> vec3f {
  let first = select(0u, 4u, isPaver);
  let mixed = mix(STONE_TONES[first], STONE_TONES[first + 1u], smoothstep(${L.tones.second.map(f).join(', ')}, own));
  return mix(mix(mixed, STONE_TONES[first + 2u], smoothstep(${L.tones.third.map(f).join(', ')}, own)), STONE_TONES[first + 3u], smoothstep(${L.tones.fourth.map(f).join(', ')}, own)) * (1.0 + ${f(L.tones.spread)} * sin(own * 23.0));
}

fn oxidized(paint: vec3f, body: Spot, own: f32, steep: f32) -> vec3f {
  let region = gritOn(body, ${f(L.oxide.region)}).w;
  let broad = gritOn(body, ${f(L.oxide.patch)}).w;
  let torn = broad + 0.6 * gritOn(body, ${f(L.oxide.patch * 3.3)}).w;
  let threads = gritOn(scaledSpot(body, ${vec3([...L.oxide.threads])}), 1.0).w;
  let oxide = mix(RUST, VERDIGRIS, smoothstep(-0.12, 0.12, region + 0.25 * (own - 0.5))) * (1.0 + 0.5 * broad);
  let weathered = smoothstep(0.35, 0.95, own) * ${f(L.oxide.wash)};
  let patches = smoothstep(${L.oxide.from.map(f).join(', ')}, torn) * 0.7;
  let runs = steep * smoothstep(${L.oxide.runs.map(f).join(', ')}, threads + 0.3 * region);
  let stained = clamp(weathered + max(patches, runs) * ${f(L.oxide.stain)}, 0.0, 0.92);
  return mix(paint, oxide * (0.55 + 0.9 * dot(paint, vec3f(0.2126, 0.7152, 0.0722))), stained);
}

fn ruinStone(in: StrokeOut, n: vec3f, up: vec3f, body: Spot, across: vec3f, down: vec3f, acrossOn: vec2f, downOn: vec2f) -> LaidStone {
  let facesUp = dot(n, up);
  let cut = cutOf(in, facesUp);
  let pixel = pixelOf(body.across, body.down);
  let joint = mix(shareDrawn(cut.gap, ${f(L.joint)}, pixel), 1.0 - in.shaped.y, in.shaped.x);
  var lies = Spot(body.at + cut.block * 9.0, body.across, body.down);
  if (in.laid > 0u) {
    lies = Spot(vec3f(in.on.y, cut.block * 9.0, in.on.x), vec3f(acrossOn.y, 0.0, acrossOn.x), vec3f(downOn.y, 0.0, downOn.x));
  }
  let tone = oxidized(stoneTone(cut.own, in.laid > 1u), body, cut.own, smoothstep(0.7, 0.3, abs(facesUp))) * (1.0 - ${f(L.soiled.by)} * shareDrawn(cut.gap, ${f(L.soiled.metres)}, pixel));
  let over = in.local.y - ${f(SANCTUARY.floor)};
  let damp = sanctuary.gift.z + ${f(L.damp.foot)} * (1.0 - smoothstep(0.0, ${f(L.damp.metres)}, abs(over)));
  return laidStone(lies, body, false, LaidPaint(tone, tone * ${vec3([...L.mortar])}, tone * ${vec3([...L.streak])}, sanctuary.moss.rgb * ${vec3([...L.moss.paint])}, ${f(L.moss.mossy)}),
    LaidStance(n, across, down, facesUp, joint, 1.0, damp, shadedSide(n, up, ${rgb(SKY_FRAME.axis)}, sanctuary.gift.w), ${f(L.aged)}, select(0.0, ${f(L.trodden)}, in.laid > 1u), abs(over)));
}

fn fallingWater(in: StrokeOut) -> vec3f {
  return pouredColour(in.color, in.stroke.x * STRIP, in.light.y, in.own, pour(), frame.camera.w);
}

@fragment
fn strokeFragment(in: StrokeOut) -> @location(0) vec4f {
  let metresPerPixel = length(fwidth(in.world));
  let along = select(in.stroke.y, abs(in.stroke.y * 2.0 - 1.0), in.isPetal == 1u);
  let leaf = leafPlaceOf(vec2f(in.stroke.x * 2.0 - 1.0, along), in.world, normalize(in.normal), in.own);
  let spot = limbSpot(in.grown, 1.0);
  let across = dpdx(in.world);
  let down = dpdy(in.world);
  let body = Spot(in.local, dpdx(in.local), dpdy(in.local));
  let acrossOn = dpdx(in.on);
  let downOn = dpdy(in.on);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let up = normalize(in.world);
  if (in.stuff == EMBER) {
    let away = length(in.stroke * 2.0 - 1.0);
    if (away > 1.0) {
      discard;
      return vec4f(0.0, 0.0, 0.0, 1.0);
    }
    return vec4f(EMBER_LIGHT * in.light.y * (1.25 - away), 1.0);
  }
  if (in.stuff == PETAL) {
    let color = petalPaint(in) * livingPetal(leaf, 0.0).tone;
    return vec4f(strokeLight(in, color) + color * in.light.y * ${f(SANCTUARY_LOOK.flightGlow)}, 1.0);
  }
  if (isStroke(in.stuff)) {
    let skin = strokeSkin(in, leaf);
    let color = in.color * bristles(in) * skin;
    return vec4f(strokeLight(in, color) + color * in.light.y * ${f(SANCTUARY_LOOK.flightGlow)}, 1.0);
  }
  let sun = frame.sun.xyz;
  if (in.stuff == FALL || in.stuff == SPRAY) {
    var water = in.color;
    if (in.stuff == FALL) {
      water = fallingWater(in);
    } else if (length(in.stroke * 2.0 - 1.0) > 1.0) {
      discard;
      return vec4f(0.0, 0.0, 0.0, 1.0);
    }
    return vec4f(water * (sunLightAt(in.world, sun, frame.sun.w) * 0.55 + skyAmbient(up, sun) * 1.2), 1.0);
  }
  let n = normalize(in.normal);
  if (in.stuff == TURF) {
    let turf = turfGround(in.world, n, distance(in.world, frame.camera.xyz), metresPerPixel);
    let thrownBack = skyFacing(n, normalize(in.world), frame.sun.xyz) * ${f(COURT_BOUNCE - 1)};
    return vec4f(litSurface(in.world, n, turf, 1.0) + turf * thrownBack, 1.0);
  }
  if (in.stuff == BARK || in.stuff == SHOOT) {
    let skin = livingWood(spot, WoodPaint(in.color * ${rgb(SANCTUARY_LOOK.bark.deep)}, in.color * ${rgb(SANCTUARY_LOOK.bark.lit)}, vec3f(dot(in.color, vec3f(0.3, 0.6, 0.1))) * ${rgb(SANCTUARY_LOOK.bark.grey)}, ${rgb(SANCTUARY_LOOK.bark.moss)}, ${f(SANCTUARY_LOOK.bark.mossy)}, ${barkHabit('ringed')}), Stance(n, across, down, dot(n, up), in.local.y - ${f(SANCTUARY.floor)}, 1.0, sanctuary.gift.z, shadedSide(n, up, ${rgb(SKY_FRAME.axis)}, sanctuary.gift.w), growth() * select(1.0, ${f(SANCTUARY_LOOK.shootAge)}, in.stuff == SHOOT)));
    let torn = 0.5 + 0.5 * gradientNoise3(in.local * 2.2, 66u);
    let edge = torn - gone() * 3.4 + 0.25;
    if (gone() > 0.0 && edge < 0.0) {
      discard;
      return vec4f(0.0, 0.0, 0.0, 1.0);
    }
    let ember = select(0.0, 1.0 - smoothstep(0.0, 0.12, edge), gone() > 0.0);
    return vec4f(drySurface(in.world, skin.normal, skin.paint, skin.open) + vec3f(1.0, 0.45, 0.5) * ember, 1.0);
  }
  let night = 1.0 - smoothstep(-0.12, 0.12, dot(up, sun));
  if (in.stuff == INLAY) {
    let reached = smoothstep(0.0, 0.18, gone() * 1.3 - in.own);
    let front = reached * (1.0 - smoothstep(0.18, 0.75, gone() * 1.3 - in.own));
    let glow = ${f(SANCTUARY_LOOK.inlayNight)} * night + ${f(SANCTUARY_LOOK.inlayGlow)} * (front + 0.22 * reached) * still();
    return vec4f(litSurface(in.world, n, in.color * 0.8, 1.0) + in.color * glow, 1.0);
  }
  let laid = ruinStone(in, n, up, body, across, down, acrossOn, downOn);
  var soaked = laid.wet * ${f(L.seeps)};
  if (wet() > 0.0 || in.local.y < ${f(L.tideTop)}) {
    let tide = ${f(L.tideWet)} * (1.0 - smoothstep(0.1, 1.3, in.local.y + 0.4 * gritOn(body, 0.33).w));
    soaked = max(soaked, max(wet(), tide) * (0.55 + 0.45 * smoothstep(-0.2, 0.2, gritOn(scaledSpot(body, vec3f(0.4, 0.06, 0.4)), 1.0).w)));
  }
  let albedo = laid.paint * (1.0 - ${f(L.wetDarkens)} * soaked);
  let foot = mix(0.55, 1.0, smoothstep(0.0, 0.5, in.local.y - ${f(SANCTUARY.floor)} + max(dot(n, up), 0.0)));
  let view = normalize(frame.camera.xyz - in.world);
  let shine = pow(max(dot(reflect(-view, laid.normal), sun), 0.0), 60.0) * soaked * 0.5;
  let sheen = pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * soaked * 0.5;
  return vec4f(litSurface(in.world, laid.normal, albedo, foot) + sunLightAt(in.world, sun, frame.sun.w) * shine + skyAmbient(up, sun) * sheen, 1.0);
}
`;
}
