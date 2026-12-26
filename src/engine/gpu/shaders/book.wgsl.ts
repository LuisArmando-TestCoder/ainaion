/** @central The floating book. Everything is bent into place from a flat sheet: a page leaves the spine steeply, falls into its curve and lies flat at its edge, a flying leaf carries that curve from one side to the other with its free edge behind, and a closed book is the same with every angle upright. BOOK_LOOK holds the leather, the gold, the paper and the light. */
import { BOOK_FACES, BOOK_MESH, BOOK_PARTS, type BookFace, type BookPart } from '../../mesh/cave/book-mesh.ts';
import { SIGN_ATLAS, SIGN_FRAME, signPlace } from '../../mesh/script/sign-atlas.ts';
import { SCRIPT } from '../../world/script/alphabet.ts';
import { BOOK } from '../../world/cave/cave-book.ts';
import { BOOK_ROW } from '../../life/floating-book.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BOOK_LOOK = {
  openAngle: 0.1,
  bend: 1.05,
  bendFalls: 6,
  lean: 0.62,
  lag: 0.55,
  leather: [0.012, 0.024, 0.085],
  leatherWorn: [0.05, 0.075, 0.17],
  gold: [0.95, 0.62, 0.22],
  paper: [0.72, 0.62, 0.45],
  paperAged: [0.42, 0.3, 0.16],
  ink: [0.012, 0.03, 0.15],
  sky: [0.66, 0.78, 1.0],
  warm: [1.0, 0.82, 0.6],
  rises: 1.15,
  risingSize: 0.085,
  risingSeconds: 9,
  shadow: 0.42,
  bolderAfar: 0.5,
  boldest: 0.11,
  softest: 0.09,
} as const;

export const BOOK_FLOATS = BOOK_ROW.floats;
const L = BOOK_LOOK;
const part = (name: BookPart): string => f(BOOK_PARTS.indexOf(name));
const face = (name: BookFace): string => f(BOOK_FACES.indexOf(name));
const EMBLEM = '❖';
const emblem = signPlace(EMBLEM);
const emblemWide = SCRIPT[EMBLEM]!.width + 2 * SIGN_FRAME.aside;
const emblemTall = SIGN_FRAME.top - SIGN_FRAME.bottom;

export const BOOK_WGSL = `
${CAVE_COMMON_WGSL}
struct Book { at: vec4f, pose: vec4f, leaves: vec4f }
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
@group(1) @binding(0) var signs: texture_2d<f32>;
@group(1) @binding(1) var signSampler: sampler;
@group(1) @binding(2) var<uniform> book: Book;

const HALF_PI = 1.570796;
const STEPS = 12;
const WIDE = ${f(BOOK.page.wide)};
const TALL = ${f(BOOK.page.tall)};
const THICK = ${f(BOOK.thick)};

struct Bent { at: vec2f, angle: f32 }

fn restingAngle(s: f32, deep: f32) -> f32 {
  let open = book.pose.x;
  let falls = pow(max(1.0 - s, 0.0), ${f(L.bendFalls)});
  return mix(HALF_PI, ${f(L.openAngle)}, open) + deep * ${f(L.bend)} * open * falls;
}

fn leafAngle(s: f32, flown: f32) -> f32 {
  let resting = restingAngle(s, 1.0);
  let share = smoothstep(0.0, 1.0, clamp(flown * ${f(1 + L.lag)} - ${f(L.lag)} * s, 0.0, 1.0));
  return mix(resting, 2.0 * HALF_PI - resting, share);
}

fn bentAt(s: f32, deep: f32, flown: f32) -> Bent {
  var at = vec2f(THICK * (1.0 - deep), 0.0);
  let each = s / f32(STEPS);
  for (var step = 0; step < STEPS; step++) {
    let middle = (f32(step) + 0.5) * each;
    let angle = select(restingAngle(middle, deep), leafAngle(middle, flown), flown >= 0.0);
    at += vec2f(cos(angle), sin(angle)) * each * WIDE;
  }
  return Bent(at, select(restingAngle(s, deep), leafAngle(s, flown), flown >= 0.0));
}

fn posed(at: vec3f) -> vec3f {
  let lean = ${f(L.lean)} * mix(0.25, 1.0, book.pose.x) + book.pose.y;
  let leant = vec3f(at.x, at.y * cos(lean) + at.z * sin(lean), at.z * cos(lean) - at.y * sin(lean));
  let yaw = book.at.w;
  return vec3f(leant.x * cos(yaw) + leant.z * sin(yaw), leant.y, leant.z * cos(yaw) - leant.x * sin(yaw));
}

struct BookOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) place: vec3f,
  @location(3) @interpolate(flat) kind: vec3f,
  @location(4) world: vec3f,
}

@vertex
fn bookVertex(@location(0) place: vec3f, @location(1) kind: vec3f, @builtin(instance_index) index: u32) -> BookOut {
  let half = kind.y;
  var at = vec2f(0.0);
  var tangent = vec2f(1.0, 0.0);
  var height = (place.y - 0.5) * TALL;
  if (kind.x == ${part('spine')}) {
    at = vec2f((place.x * 2.0 - 1.0) * (THICK + ${f(BOOK.cover)}), (place.z - 1.0) * ${f(BOOK.cover)});
    height *= ${f(1 + (2 * BOOK.overhang) / BOOK.page.tall)};
  } else if (kind.x == ${part('cover')}) {
    let angle = restingAngle(1.0, 0.0);
    tangent = vec2f(cos(angle), sin(angle));
    at = vec2f(THICK, 0.0) + tangent * place.x * (WIDE + ${f(BOOK.overhang)}) - vec2f(-tangent.y, tangent.x) * (1.0 - place.z) * ${f(BOOK.cover)};
    height *= ${f(1 + (2 * BOOK.overhang) / BOOK.page.tall)};
  } else {
    let flown = select(-1.0, book.leaves[index], kind.x == ${part('leaf')});
    let bent = bentAt(place.x, place.z, flown);
    at = bent.at;
    tangent = vec2f(cos(bent.angle), sin(bent.angle));
  }
  let across = vec3f(tangent.x * half, 0.0, tangent.y);
  let toReader = vec3f(-tangent.y * half, 0.0, tangent.x);
  var normal = toReader;
  if (kind.z == ${face('fromReader')}) { normal = -toReader; }
  if (kind.z == ${face('outward')}) { normal = across; }
  if (kind.z == ${face('inward')}) { normal = -across; }
  if (kind.z == ${face('up')}) { normal = vec3f(0.0, 1.0, 0.0); }
  if (kind.z == ${face('down')}) { normal = vec3f(0.0, -1.0, 0.0); }
  let local = book.at.xyz + posed(vec3f(at.x * half, height, at.y));
  let world = caveWorld(local);
  return BookOut(frame.viewProjection * vec4f(world, 1.0), local, posed(normal), place, kind, world);
}

fn signInk(place: vec2f) -> f32 {
  let known = (textureSampleLevel(signs, signSampler, place, 0.0).r - 0.5) * ${f(2 * SIGN_ATLAS.spread)};
  return smoothstep(-0.006, 0.006, known);
}

fn lineAt(metres: f32, thick: f32) -> f32 {
  return 1.0 - smoothstep(thick, thick + 0.0012, abs(metres));
}

fn steppedFrame(place: vec2f, half: vec2f, inset: f32) -> f32 {
  let off = half - abs(place) - vec2f(inset);
  let corner = vec2f(0.055) - off;
  let stair = max(floor(corner.x / 0.018), 0.0) * 0.018;
  let edge = min(min(off.x, off.y), max(off.y - stair, off.x - max(floor(corner.y / 0.018), 0.0) * 0.018));
  return edge;
}

fn paperAt(place: vec3f) -> vec3f {
  let fibre = textureSampleLevel(grain, grainSampler, vec3f(place.xy * vec2f(0.34, 0.47), 0.37 + 0.21 * place.z), 0.0);
  let fine = textureSampleLevel(grain, grainSampler, vec3f(place.yx * vec2f(5.0, 1.6), 0.71), 0.0);
  let rim = smoothstep(0.14, 0.0, min(min(place.y, 1.0 - place.y), 1.0 - place.x) + 0.08 * (fine.a - 0.5));
  let aged = clamp(0.3 * rim + 0.16 * fibre.r + 0.2 * (fibre.a - 0.5) + 0.18 * (fine.a - 0.4), 0.0, 1.0);
  return mix(${vec3(L.paper)}, ${vec3(L.paperAged)}, aged);
}

@fragment
fn bookFragment(in: BookOut, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  let away = cave.eye.xyz - in.local;
  let view = normalize(away);
  var n = normalize(in.normal);
  n = select(n, -n, dot(n, view) < 0.0);
  let leaves = select(in.place.z, in.place.x * 0.02 + in.place.z, in.kind.z != ${face('outward')});
  let calm = 1.0 - smoothstep(0.15, 0.7, fwidth(leaves) * 190.0 / 6.2832);
  let isLeather = in.kind.x < ${part('block')};
  let isSheet = in.kind.x == ${part('leaf')} || in.kind.z == ${face('toReader')};
  var albedo = vec3f(0.0);
  var metal = 0.0;
  var shade = 1.0;
  if (isLeather) {
    let pores = textureSampleLevel(grain, grainSampler, vec3f(in.place.xy * vec2f(4.2, 6.0), 0.2 + in.place.z * 0.1), 0.0);
    let worn = textureSampleLevel(grain, grainSampler, vec3f(in.place.yx * 0.8, 0.6), 0.0);
    let half = 0.5 * vec2f(WIDE, TALL);
    let spot = (in.place.xy - vec2f(0.5)) * 2.0 * half;
    let rim = smoothstep(0.025, 0.0, min(half.x - abs(spot.x), half.y - abs(spot.y)));
    albedo = mix(${vec3(L.leather)}, ${vec3(L.leatherWorn)}, clamp(smoothstep(0.5, 0.8, worn.g) * 0.7 + rim * 0.6, 0.0, 1.0)) * (0.55 + 0.9 * pores.b);
    if (in.kind.z == ${face('fromReader')} && in.kind.x == ${part('cover')}) {
      let edge = steppedFrame(spot, half, 0.03);
      let size = 0.27;
      let on = spot / size + vec2f(${f(emblemWide / 2)}, ${f(emblemTall / 2)});
      let isOn = all(on > vec2f(0.0)) && on.x < ${f(emblemWide)} && on.y < ${f(emblemTall)};
      let drawn = signInk(vec2f(${f(emblem.left)} + ${f((emblem.right - emblem.left) / emblemWide)} * on.x, ${f(emblem.bottom)} + ${f((emblem.top - emblem.bottom) / emblemTall)} * on.y));
      metal = max(max(lineAt(edge, 0.0022), lineAt(edge - 0.011, 0.0009)), select(0.0, drawn, isOn)) * smoothstep(0.25, 0.5, pores.g + 0.2);
    }
    if (in.kind.x == ${part('spine')} && in.kind.z == ${face('fromReader')}) {
      metal = lineAt((fract(in.place.y * 5.0) - 0.5) * TALL / 5.0, 0.004);
    }
  } else if (isSheet) {
    albedo = paperAt(vec3f(in.place.x, in.place.y, in.kind.y));
    let spot = (in.place.xy - vec2f(0.5)) * vec2f(WIDE, TALL);
    let edge = steppedFrame(spot, 0.5 * vec2f(WIDE, TALL), 0.022);
    albedo = mix(albedo, ${vec3(L.ink)}, 0.75 * max(lineAt(edge, 0.0011), 0.7 * lineAt(edge - 0.007, 0.0004)));
    shade = mix(0.3, 1.0, smoothstep(0.0, 0.2, in.place.x));
  } else {
    let stack = 0.5 + 0.5 * sin(leaves * 190.0 + in.place.y * 3.0);
    let clump = textureSampleLevel(grain, grainSampler, vec3f(leaves * 1.7, 0.3, in.place.y * 0.06), 0.0);
    albedo = mix(${vec3(L.paper)}, ${vec3(L.paperAged)}, 0.35 + 0.5 * (clump.g - 0.3)) * (1.0 - 0.35 * stack * calm);
  }
  let overhead = 0.5 + 0.5 * n.y;
  let toKey = normalize(vec3f(0.35, 0.85, -0.3));
  let key = max(dot(n, toKey), 0.0);
  let through = select(0.0, 0.25 * max(dot(-n, toKey), 0.0), in.kind.x == ${part('leaf')});
  let light = ${vec3(L.sky)} * (0.16 + 0.42 * overhead) + ${vec3(L.warm)} * (0.85 * key + through);
  let halfway = normalize(toKey + view);
  let shine = pow(max(dot(n, halfway), 0.0), 38.0) * select(0.008, 0.2, isLeather);
  var color = albedo * light * shade + vec3f(shine);
  let glint = 0.25 + 0.75 * pow(max(dot(n, halfway), 0.0), 7.0) + 0.5 * pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 3.0);
  color = mix(color, ${vec3(L.gold)} * light * glint * 1.35, metal);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  return vec4f(color, 1.0);
}

struct TextOut {
  @builtin(position) clip: vec4f,
  @location(0) place: vec2f,
  @location(1) strength: f32,
  @location(2) world: vec3f,
}

@vertex
fn textVertex(@location(0) on: vec2f, @location(1) place: vec2f, @builtin(instance_index) sheet: u32) -> TextOut {
  let isLeft = sheet == 1u || sheet >= 5u;
  let isLeaf = sheet >= 2u;
  let s = select(on.x, 1.0 - on.x, isLeft);
  let flown = select(-1.0, book.leaves[(sheet - 2u) % 3u], isLeaf);
  let bent = bentAt(s, 1.0, flown);
  let toReader = vec2f(-sin(bent.angle), cos(bent.angle)) * select(1.0, -1.0, isLeaf && isLeft);
  let at = bent.at + toReader * 0.0012;
  let half = select(1.0, -1.0, isLeft && !isLeaf);
  let world = caveWorld(book.at.xyz + posed(vec3f(at.x * half, (on.y - 0.5) * TALL, at.y)));
  return TextOut(frame.viewProjection * vec4f(world, 1.0), place, 1.0, world);
}

@fragment
fn textFragment(in: TextOut) -> @location(0) vec4f {
  let known = textureSample(signs, signSampler, in.place).r - 0.5;
  let texels = in.place * vec2f(textureDimensions(signs));
  let pixel = max(length(dpdx(texels)), length(dpdy(texels))) * ${f(1 / (SIGN_ATLAS.perLetter * 2 * SIGN_ATLAS.spread))};
  let soft = clamp(0.5 * pixel, 0.01, ${f(L.softest)});
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let ink = smoothstep(-soft, soft, known + min(pixel * ${f(L.bolderAfar)}, ${f(L.boldest)})) * 0.96;
  return vec4f(${vec3(L.ink)} * ink, ink);
}

@vertex
fn risingVertex(@location(0) place: vec4f, @location(1) own: vec2f, @builtin(vertex_index) corner: u32) -> TextOut {
  let square = array(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0))[corner];
  let passed = frame.camera.w / ${f(L.risingSeconds)} + own.y;
  let life = fract(passed);
  let turn = own.y * 61.0 + floor(passed) * 2.4;
  let drift = 0.05 + 0.24 * life;
  let start = posed(vec3f(sin(turn) * 0.3, cos(turn * 1.7) * 0.2, 0.1));
  let centre = book.at.xyz + start + vec3f(sin(turn + life * 3.0) * drift, life * ${f(L.rises)}, cos(turn + life * 2.3) * drift);
  let toEye = normalize(cave.eye.xyz - centre);
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), toEye));
  let size = ${f(L.risingSize)} * mix(0.55, 1.0, life);
  let world = caveWorld(centre + (right * (square.x - 0.5) * own.x + cross(toEye, right) * (square.y - 0.5)) * size);
  let shown = smoothstep(0.0, 0.18, life) * smoothstep(1.0, 0.55, life) * smoothstep(0.5, 0.95, book.pose.x);
  return TextOut(frame.viewProjection * vec4f(world, 1.0), vec2f(mix(place.x, place.z, square.x), mix(place.w, place.y, square.y)), shown, world);
}

@fragment
fn risingFragment(in: TextOut) -> @location(0) vec4f {
  let known = textureSample(signs, signSampler, in.place).r - 0.5;
  let soft = max(fwidth(known), 0.02);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let ink = smoothstep(-soft, soft, known) * in.strength;
  return vec4f(vec3f(0.16, 0.5, 1.0) * ink * 1.7, ink * 0.6);
}

@vertex
fn shadowVertex(@location(0) at: vec3f, @location(1) place: vec2f) -> TextOut {
  let world = caveWorld(at);
  return TextOut(frame.viewProjection * vec4f(world, 1.0), place, mix(0.55, 1.0, book.pose.x), world);
}

@fragment
fn shadowFragment(in: TextOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let off = length(in.place - vec2f(0.5)) * 2.0;
  let dark = smoothstep(1.0, 0.0, off);
  return vec4f(0.0, 0.0, 0.0, dark * dark * ${f(L.shadow)} * in.strength);
}
`;
export const BOOK_RISING = BOOK_MESH.rising;
