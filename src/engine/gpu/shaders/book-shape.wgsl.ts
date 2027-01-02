/** @central Where every point of the book lies, for any book that is drawn. The curves of the paper come ready bent in the book's own row, so the shader only reads along them and never bends anything itself. A stage says how its places reach the world: it brings `stageWorld`, which sets a place of the book into the world, and `stageEye`, the eye among those places. */
import { BOOK_FACES, BOOK_PARTS, type BookFace, type BookPart } from '../../mesh/cave/book-mesh.ts';
import { BOOK } from '../../world/cave/book-measures.ts';
import { PAGE_BEND } from '../../world/cave/page-bend.ts';
import { NET_FLOATS, PAPER_NET, SPREAD_HALVES } from '../../world/cave/page-net.ts';
import { MOST_LEAVES, PAPERED } from '../../world/cave/shown-book.ts';
import { f } from './wgsl-values.ts';

export const BOOK_CURVES = { cover: 0, top: 1, leaves: 2, count: 2 + MOST_LEAVES } as const;
export const TEXT_LIES = { above: 0.0012 } as const;
export const TEXT_SHEETS = 2 + 2 * MOST_LEAVES;
export const TRANSLATING = { sweep: 0.6, glows: 1 } as const;

export const partWgsl = (name: BookPart): string => f(BOOK_PARTS.indexOf(name));
export const faceWgsl = (name: BookFace): string => f(BOOK_FACES.indexOf(name));
const part = partWgsl;
const face = faceWgsl;
const POINTS = PAGE_BEND.knots + 1;
const NET_POINTS = POINTS * (PAPER_NET.rows + 1);

export const BOOK_SHAPE_WGSL = `
struct Book { turn: vec4f, at: vec4f, state: vec4f, writing: vec4f, curves: array<vec4f, ${POINTS * BOOK_CURVES.count}>, net: array<vec4f, ${(SPREAD_HALVES.length * NET_POINTS * NET_FLOATS) / 4}> }
@group(1) @binding(0) var signs: texture_2d<f32>;
@group(1) @binding(1) var signSampler: sampler;
@group(1) @binding(2) var<uniform> book: Book;
@group(1) @binding(3) var grain: texture_3d<f32>;
@group(1) @binding(4) var grainSampler: sampler;

const WIDE = ${f(BOOK.page.wide)};
const TALL = ${f(BOOK.page.tall)};
const THICK = ${f(BOOK.thick)};

struct Bent { at: vec2f, tangent: vec2f }

fn knotShare(knot: u32) -> f32 {
  return pow(max(f32(knot) / ${f(PAGE_BEND.knots)}, 0.0), ${f(PAGE_BEND.crowdsTheSpine)});
}

fn knotUnder(share: f32) -> u32 {
  return min(u32(${f(PAGE_BEND.knots)} * pow(clamp(share, 0.0, 1.0), ${f(1 / PAGE_BEND.crowdsTheSpine)}) + 0.001), ${PAGE_BEND.knots - 1}u);
}

fn onCurve(curve: u32, share: f32) -> Bent {
  let knot = knotUnder(share);
  let start = knotShare(knot);
  let along = (share - start) / (knotShare(knot + 1u) - start);
  let first = curve * ${POINTS}u + knot;
  let point = mix(book.curves[first], book.curves[first + 1u], along);
  return Bent(point.xy, normalize(point.zw));
}

struct Papered { at: vec3f, front: vec3f }

fn netPoint(knot: u32, row: u32, half: u32) -> Papered {
  let first = 2u * (half * ${NET_POINTS}u + row * ${POINTS}u + knot);
  return Papered(book.net[first].xyz, book.net[first + 1u].xyz);
}

fn leaned(corner: Papered, along: Papered, far: Papered, x: f32, y: f32) -> Papered {
  return Papered(corner.at * (1.0 - x) + along.at * (x - y) + far.at * y, corner.front * (1.0 - x) + along.front * (x - y) + far.front * y);
}

fn onPaper(share: f32, up: f32, half: u32) -> Papered {
  let knot = knotUnder(share);
  let start = knotShare(knot);
  let x = clamp((share - start) / (knotShare(knot + 1u) - start), 0.0, 1.0);
  let high = clamp(up, 0.0, 1.0) * ${f(PAPER_NET.rows)};
  let row = min(u32(high + 0.001), ${PAPER_NET.rows - 1}u);
  let y = clamp(high - f32(row), 0.0, 1.0);
  let corner = netPoint(knot, row, half);
  let far = netPoint(knot + 1u, row + 1u, half);
  if (x >= y) { return leaned(corner, netPoint(knot + 1u, row, half), far, x, y); }
  return leaned(corner, netPoint(knot, row + 1u, half), far, y, x);
}

fn isPapered() -> bool {
  return book.writing.z > 0.5;
}

fn isSpread() -> bool {
  return book.writing.z > ${f((PAPERED.leaf + PAPERED.spread) / 2)};
}

fn inBlock(share: f32, deep: f32) -> Bent {
  let low = onCurve(${BOOK_CURVES.cover}u, share);
  let high = onCurve(${BOOK_CURVES.top}u, share);
  return Bent(mix(low.at, high.at, deep), normalize(mix(low.tangent, high.tangent, deep)));
}

fn spun(v: vec3f) -> vec3f {
  let t = 2.0 * cross(book.turn.xyz, v);
  return v + book.turn.w * t + cross(book.turn.xyz, t);
}

fn placed(at: vec3f) -> vec3f {
  return book.at.xyz + spun(at) * book.at.w;
}

struct BookOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) place: vec3f,
  @location(3) @interpolate(flat) kind: vec3f,
  @location(4) world: vec3f,
}

fn bookCorner(place: vec3f, kind: vec3f, index: u32) -> BookOut {
  let half = kind.y;
  var bent = Bent(vec2f(0.0), vec2f(1.0, 0.0));
  var height = (place.y - 0.5) * TALL;
  if (kind.x == ${part('spine')}) {
    bent.at = vec2f((place.x * 2.0 - 1.0) * (THICK + ${f(BOOK.cover)}), (place.z - 1.0) * ${f(BOOK.cover)});
    height *= ${f(1 + (2 * BOOK.overhang) / BOOK.page.tall)};
  } else if (kind.x == ${part('cover')}) {
    let tangent = book.curves[0].zw;
    bent = Bent(vec2f(THICK, 0.0) + tangent * place.x * (WIDE + ${f(BOOK.overhang)}) - vec2f(-tangent.y, tangent.x) * (1.0 - place.z) * ${f(BOOK.cover)}, tangent);
    height *= ${f(1 + (2 * BOOK.overhang) / BOOK.page.tall)};
  } else if (kind.x == ${part('leaf')}) {
    bent = onCurve(${BOOK_CURVES.leaves}u + index, place.x);
  } else {
    bent = inBlock(place.x, place.z);
  }
  let across = vec3f(bent.tangent.x * half, 0.0, bent.tangent.y);
  let toReader = vec3f(-bent.tangent.y * half, 0.0, bent.tangent.x);
  var normal = toReader;
  if (kind.z == ${face('fromReader')}) { normal = -toReader; }
  if (kind.z == ${face('outward')}) { normal = across; }
  if (kind.z == ${face('inward')}) { normal = -across; }
  if (kind.z == ${face('up')}) { normal = vec3f(0.0, 1.0, 0.0); }
  if (kind.z == ${face('down')}) { normal = vec3f(0.0, -1.0, 0.0); }
  var at = vec3f(bent.at.x * half, height, bent.at.y);
  if (kind.x == ${part('leaf')} && isPapered()) {
    let paper = onPaper(place.x, place.y, select(0u, index, isSpread()));
    at = paper.at;
    normal = normalize(paper.front);
  }
  let local = placed(at);
  let world = stageWorld(local);
  let isPaper = kind.x == ${part('leaf')} || (kind.x == ${part('block')} && kind.z == ${face('toReader')});
  let clip = select(vec4f(2.0, 2.0, 2.0, 1.0), frame.viewProjection * vec4f(world, 1.0), isPaper || book.writing.x > 0.5);
  return BookOut(clip, local, spun(normal), place, kind, world);
}

struct TextOut {
  @builtin(position) clip: vec4f,
  @location(0) place: vec2f,
  @location(1) strength: f32,
  @location(2) world: vec3f,
  @location(3) facing: f32,
  @location(4) glow: f32,
}

fn textCorner(on: vec2f, place: vec2f, written: u32) -> TextOut {
  let sheet = written % ${TEXT_SHEETS}u;
  let isKnitted = written >= ${TEXT_SHEETS}u;
  let turned = clamp((book.writing.y * ${f(1 + TRANSLATING.sweep)} - (1.0 - on.y) * ${f(TRANSLATING.sweep)}), 0.0, 1.0);
  let strength = select(smoothstep(0.45, 1.0, turned), 1.0 - smoothstep(0.0, 0.55, turned), isKnitted);
  let isLeaf = sheet >= 2u;
  let isBack = sheet == 1u || sheet >= ${2 + MOST_LEAVES}u;
  let share = select(on.x, 1.0 - on.x, isBack);
  let bent = onCurve(select(${BOOK_CURVES.top}u, ${BOOK_CURVES.leaves}u + (sheet - 2u) % ${MOST_LEAVES}u, isLeaf), share);
  let half = select(1.0, -1.0, isBack && !isLeaf);
  var paper = Papered(vec3f(bent.at.x * half, (on.y - 0.5) * TALL, bent.at.y), vec3f(-bent.tangent.y * half, 0.0, bent.tangent.x));
  if (isSpread()) { paper = onPaper(share, on.y, sheet); } else if (isLeaf && isPapered()) { paper = onPaper(share, on.y, 0u); }
  let toReader = normalize(paper.front) * select(1.0, -1.0, isLeaf && isBack);
  let local = placed(paper.at + toReader * ${f(TEXT_LIES.above)});
  let world = stageWorld(local);
  let facing = dot(spun(toReader), normalize(stageEye() - local));
  return TextOut(frame.viewProjection * vec4f(world, 1.0), place, strength, world, facing, 4.0 * turned * (1.0 - turned) * ${f(TRANSLATING.glows)});
}
`;
