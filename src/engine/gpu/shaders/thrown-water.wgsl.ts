/** @central The two wings a thrust throws, of water or of whatever ground it runs over, in one shape for all: a joined sheet on each side of the way that rises and curls outward. Ground brings its own colour and grain in `matter` and frays into grains; its stones, dust and leaves are puffs (physics/thrown.ts). Where grass grows, `sward` of it, the sheet is a mat of torn grass and single blades fly out of it, each with the veins that the grass of the meadows has (BLADE_GRAMMAR), so close by there are only blades. Water comes in layers: a torn sheet on each side of the way, drops that fly as thrown things do, and mist that the air soon stops. Every place, drop and puff is worked out from one strike and its age, so nothing is stored, slow motion stays smooth, and the spray hangs where it was thrown while the vessel runs on. A drop narrower than a pixel is drawn as one and the fewer of them for it, so the spray thins with its size on screen and never by metres. Nothing is drawn between the vessel and what lies under it. Where a wing comes near the lens it opens: its one sheet parts sideways into `leaves` that lie on one another from afar, each torn into ever finer threads, and what would touch the lens dissolves before the near side of the picture could cut it. */
import { clearOfLensWgsl } from '../../mappings/lens/index.ts';
import { BLADE_GRAMMAR, grammarWgsl, THREADS_WGSL, THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { THROWN_WATER } from '../../world/thrown-water.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const THROWN_LOOK = {
  sheet: { along: 3, up: 8, high: 1.7, out: 3.2, curls: 1.25, holds: 0.86, foot: 0.25, threads: 5.5, torn: 9, strands: 2.4, fine: 4.3, frays: 0.3 },
  drops: { each: 300, high: 1.5, plume: 0.34, plumeOut: 0.7, strays: 0.3, least: 0.002, most: 0.014, streaks: 0.005 },
  mist: { each: 12, most: 0.28, from: 0.12, grows: 0.95, stops: 2.6, lasts: 1.6 },
  carried: 0.3,
  paint: [0.62, 0.84, 0.92],
  clear: 0.5,
  white: 0.72,
  facing: { shade: 0.6, wraps: 0.45, scatters: 0.3 },
  hollows: 0.52,
  ridges: { metres: [0.09, 0.03], leans: [0.55, 0.4] },
  drop: { rim: 0.9, heart: 0.35, glint: 2.2 },
  through: 0.5,
  byLens: { gone: 0.12, clear: 0.7, mist: 0.35 },
  opens: { within: [0.5, 2.6], leaves: [0, -1, 1, 0.45], out: 0.5, thins: 1.5, loosens: 3.4, drawn: 0.72, threads: [{ metres: 0.035, weighs: 1.3 }, { metres: 0.011, weighs: 1 }, { metres: 0.0035, weighs: 0.8 }] },
  sward: {
    long: [0.02, 0.06], wide: [0.0018, 0.0038], bows: 3, spins: 7, stops: 1.6, sinks: 0.9, rises: 2.2, tapers: 0.25, keel: 0.35, tints: [0.45, 1.5],
    mat: { metres: [0.008, 0.11], locks: [0.035, 0.3], weighs: 4.6, thins: 0.6, leans: 0.35, leansEvery: 0.16 }, through: 1.5,
  },
  ground: { apart: 4, clings: 2, shade: 0.85, hollows: 0.74, loosens: 1.1, thins: 0.9, speckles: 0.45 },
} as const;

const L = THROWN_LOOK;
const QUAD = 6;
const LEAF_VERTICES = 2 * L.sheet.along * L.sheet.up * QUAD;
const DROPS_FROM = L.opens.leaves.length * LEAF_VERTICES;
const MIST_FROM = DROPS_FROM + L.drops.each * QUAD;
export const THROWN_VERTICES = MIST_FROM + L.mist.each * QUAD;

export const thrownWaterWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${INTERLEAVED_WGSL}
${clearOfLensWgsl(L.byLens)}
${THROUGH_LIGHT_WGSL}
${THREADS_WGSL}
${grammarWgsl('bladeTorn', BLADE_GRAMMAR)}
struct Strike {
  at: vec3f,
  age: f32,
  velocity: vec3f,
  force: f32,
  along: vec3f,
  spread: f32,
  wings: vec2f,
  number: f32,
  pull: f32,
  share: vec4f,
  matter: vec4f,
}

struct Thrown {
  head: vec4f,
  strikes: array<Strike, ${THROWN_WATER.most}>,
}

struct ThrownOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) spot: vec2f,
  @location(2) over: f32,
  @location(3) left: f32,
  @location(4) @interpolate(flat) own: f32,
  @location(5) @interpolate(flat) layer: u32,
  @location(6) @interpolate(flat) matter: vec4f,
  @location(7) @interpolate(flat) thick: f32,
  @location(8) @interpolate(flat) leaf: f32,
  @location(9) @interpolate(flat) sward: f32,
  @location(10) rest: vec3f,
}

@group(1) @binding(0) var<uniform> thrown: Thrown;

const SHEET = 0u;
const DROP = 1u;
const MIST = 2u;
const BLADE = 3u;
const CORNERS = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0));
const UNSEEN = ThrownOut(vec4f(0.0, 0.0, -1.0, 1.0), vec3f(0.0), vec2f(0.0), 0.0, 0.0, 0.0, 0u, vec4f(0.0), 0.0, 0.0, 0.0, vec3f(0.0));
const LEAVES = array<f32, ${L.opens.leaves.length}>(${L.opens.leaves.map(f).join(', ')});

fn rollOf(own: f32, salt: f32) -> f32 {
  return fract(sin(own * 12.9898 + salt * 78.233) * 43758.5453);
}

fn shownAt(world: vec3f, spot: vec2f, over: f32, left: f32, own: f32, layer: u32) -> ThrownOut {
  return ThrownOut(frame.viewProjection * vec4f(world, 1.0), world, spot, over, left, own, layer, vec4f(0.0), 1.0, 0.0, 0.0, world);
}

fn pixelAt(world: vec3f) -> f32 {
  return distance(world, frame.camera.xyz) * 2.0 / frame.screen.y;
}

fn opensBy(world: vec3f) -> f32 {
  return 1.0 - smoothstep(${L.opens.within.map(f).join(', ')}, distance(world, frame.camera.xyz));
}

fn climbTo(high: f32, pull: f32) -> f32 {
  return sqrt(2.0 * pull * max(high, 0.0));
}

fn sheetVertex(strike: Strike, newer: Strike, vertex: u32, leaf: f32) -> ThrownOut {
  let quad = vertex / ${QUAD}u;
  let corner = CORNERS[vertex % ${QUAD}u];
  let isRight = quad >= ${L.sheet.along * L.sheet.up}u;
  let cell = quad % ${L.sheet.along * L.sheet.up}u;
  let share = (f32(cell % ${L.sheet.along}u) + corner.x) / ${f(L.sheet.along)};
  let rises = (f32(cell / ${L.sheet.along}u) + corner.y) / ${f(L.sheet.up)};
  let up = normalize(mix(strike.at, newer.at, share));
  let along = normalize(mix(strike.along, newer.along, share));
  let aside = cross(along, up) * select(-1.0, 1.0, isRight);
  let age = mix(strike.age, newer.age, share);
  let force = mix(strike.force, newer.force, share);
  let wing = mix(select(strike.wings.x, strike.wings.y, isRight), select(newer.wings.x, newer.wings.y, isRight), share);
  let thrownUp = climbTo(${f(L.sheet.high)} * force * wing * pow(rises, ${f(L.sheet.curls)}), strike.pull);
  let pace = aside * ${f(L.sheet.out)} * sqrt(force) * (0.35 + 0.65 * rises) + mix(strike.velocity, newer.velocity, share) * ${f(L.carried)} * rises;
  let start = mix(strike.at, newer.at, share) + aside * mix(strike.spread, newer.spread, share) * 0.5;
  let over = thrownUp * age - 0.5 * strike.pull * age * age;
  let flight = max(2.0 * thrownUp / strike.pull, 0.05);
  let struck = (strike.number + share) * thrown.head.y;
  let whole = start + pace * age + up * over;
  let world = whole + aside * leaf * opensBy(whole) * ${f(L.opens.out)} * (0.3 + 0.7 * rises);
  var out = shownAt(world, vec2f(struck * ${f(L.sheet.threads)}, rises), over, (1.0 - age / flight) * sqrt(force), select(0.37, 0.71, isRight) + leaf, SHEET);
  out.leaf = leaf;
  out.rest = start + up * rises * ${f(L.sheet.high)} * force * wing;
  return out;
}

fn flownFrom(strike: Strike, own: f32, drag: f32, sinks: f32) -> array<vec3f, 2> {
  let up = normalize(strike.at);
  let aside = cross(strike.along, up);
  let share = rollOf(own, 1.0);
  let age = strike.age - share * thrown.head.y;
  let side = select(-1.0, 1.0, rollOf(own, 2.0) > 0.5);
  let isPlume = rollOf(own, 3.0) < ${f(L.drops.plume)};
  let rises = sqrt(rollOf(own, 4.0));
  let strays = vec3f(rollOf(own, 5.0), rollOf(own, 6.0), rollOf(own, 7.0)) - 0.5;
  let wing = select(strike.wings.x, strike.wings.y, side > 0.0);
  let high = ${f(L.drops.high)} * strike.force * rises * select(wing, 1.0, isPlume);
  let out = side * select(${f(L.sheet.out)} * (0.35 + 0.65 * rises), ${f(L.drops.plumeOut)} * rollOf(own, 8.0), isPlume);
  let carried = select(${f(L.carried)} * rises, 0.08, isPlume);
  let launch = up * climbTo(high, strike.pull) + aside * out * sqrt(strike.force) + strike.velocity * carried + strays * ${f(2 * L.drops.strays)} * (1.0 + 2.0 * strike.force);
  let start = strike.at + strike.velocity * share * thrown.head.y + aside * side * strike.spread * 0.5;
  let held = select(age, (1.0 - exp(-drag * age)) / max(drag, 1e-3), drag > 0.0);
  let falls = select(0.5 * strike.pull * age * age, sinks * age, drag > 0.0);
  return array<vec3f, 2>(start + launch * held - up * falls, vec3f(age, 0.0, 0.0) + vec3f(0.0, dot(launch, up) * held - falls, dot(launch, up)));
}

fn towardCamera(middle: vec3f, lies: vec3f, corner: vec2f, long: f32, wide: f32) -> vec3f {
  let toEye = normalize(frame.camera.xyz - middle);
  let level = lies - toEye * dot(lies, toEye);
  let ahead = normalize(level + normalize(middle) * 1e-4);
  return middle + ahead * (corner.y - 0.5) * 2.0 * long + cross(ahead, toEye) * (corner.x - 0.5) * 2.0 * wide;
}

fn ownOf(strike: Strike, vertex: u32) -> f32 {
  return strike.number * 7.31 + f32(vertex / ${QUAD}u) * 0.6180339;
}

fn dropVertex(strike: Strike, vertex: u32) -> ThrownOut {
  let own = ownOf(strike, vertex);
  if (rollOf(own, 13.0) < strike.share.w) {
    return tornVertex(strike, own, CORNERS[vertex % ${QUAD}u]);
  }
  let flown = flownFrom(strike, own, 0.0, 0.0);
  let before = flownFrom(Strike(strike.at, strike.age - 0.01, strike.velocity, strike.force, strike.along, strike.spread, strike.wings, strike.number, strike.pull, strike.share, strike.matter), own, 0.0, 0.0);
  let pixel = pixelAt(flown[0]);
  let roll = rollOf(own, 9.0);
  let wet = mix(${f(L.drops.least)}, ${f(L.drops.most)}, roll * roll * roll);
  let size = select(wet, min(wet, strike.matter.w * ${f(L.ground.clings)}), isGround(strike.matter));
  let drawn = max(size, 0.4 * pixel);
  let kept = size / drawn;
  if (flown[1].x <= 0.0 || flown[1].y < 0.0 || rollOf(own, 10.0) > kept * kept * 1.6 || rollOf(own, 11.0) > sqrt(strike.force) * 1.3 * strike.share.x * strike.share.y) {
    return UNSEEN;
  }
  let pace = (flown[0] - before[0]) * 100.0;
  let corner = CORNERS[vertex % ${QUAD}u];
  return shownAt(towardCamera(flown[0], pace, corner, drawn + length(pace) * ${f(L.drops.streaks)}, drawn), corner * 2.0 - 1.0, flown[1].y, 1.0, roll, DROP);
}

fn someWay(own: f32, salt: f32) -> vec3f {
  return normalize(vec3f(rollOf(own, salt), rollOf(own, salt + 1.0), rollOf(own, salt + 2.0)) - 0.4999);
}

fn tornVertex(strike: Strike, own: f32, corner: vec2f) -> ThrownOut {
  var harder = strike;
  harder.force *= ${f(L.sward.rises)};
  let flown = flownFrom(harder, own, ${f(L.sward.stops)}, ${f(L.sward.sinks)});
  let wide = mix(${L.sward.wide.map(f).join(', ')}, rollOf(own, 9.0));
  let drawn = max(wide, 0.5 * pixelAt(flown[0]));
  if (flown[1].x <= 0.0 || flown[1].y < 0.0 || rollOf(own, 10.0) > wide / drawn || rollOf(own, 11.0) > sqrt(strike.force) * 1.6 * strike.share.x) {
    return UNSEEN;
  }
  let long = mix(${L.sward.long.map(f).join(', ')}, rollOf(own, 12.0));
  let turn = flown[1].x * ${f(L.sward.spins)} * (0.4 + rollOf(own, 14.0)) + own;
  let first = someWay(own, 15.0);
  let lies = first * cos(turn) + normalize(cross(first, someWay(own, 18.0))) * sin(turn);
  let faces = 0.35 + 0.65 * abs(cos(turn * 0.7 + own * 3.0));
  let half = vec2f(drawn * faces, long);
  var out = shownAt(towardCamera(flown[0], lies, corner, long, half.x * ${f(1 + L.sward.bows)}), corner * 2.0 - 1.0, flown[1].y, half.x, rollOf(own, 21.0), BLADE);
  out.leaf = half.y;
  return out;
}

fn mistVertex(strike: Strike, vertex: u32) -> ThrownOut {
  let own = strike.number * 3.17 + f32(vertex / ${QUAD}u) * 0.7548776 + 50.0;
  let flown = flownFrom(strike, own, ${f(L.mist.stops)}, 0.06);
  let age = flown[1].x;
  let left = 1.0 - age / ${f(L.mist.lasts)};
  if (age <= 0.0 || left <= 0.0 || rollOf(own, 11.0) > strike.share.x) {
    return UNSEEN;
  }
  let size = (${f(L.mist.from)} + ${f(L.mist.grows)} * age * (0.5 + rollOf(own, 9.0))) * (0.4 + 0.6 * sqrt(strike.force));
  let corner = CORNERS[vertex % ${QUAD}u];
  return shownAt(towardCamera(flown[0] + normalize(strike.at) * 0.3 * size, normalize(strike.at), corner, size, size), corner * 2.0 - 1.0, 1.0, left * strike.force * smoothstep(0.0, 0.12, age), rollOf(own, 12.0), MIST);
}

fn isGround(matter: vec4f) -> bool {
  return matter.w > 0.0;
}

fn isByLens(strike: Strike) -> bool {
  return distance(strike.at, frame.camera.xyz) < ${f(L.opens.within[1] + THROWN_WATER.reach)};
}

fn layerVertex(strike: Strike, index: u32, vertex: u32) -> ThrownOut {
  if (strike.share.z == 1.0) {
    return UNSEEN;
  }
  if (vertex >= ${MIST_FROM}u) {
    if (isGround(strike.matter)) {
      return UNSEEN;
    }
    return mistVertex(strike, vertex - ${MIST_FROM}u);
  }
  if (vertex >= ${DROPS_FROM}u) {
    return dropVertex(strike, vertex - ${DROPS_FROM}u);
  }
  if (strike.share.w > 0.0 && vertex >= ${LEAF_VERTICES}u) {
    let own = ownOf(strike, vertex + ${DROPS_FROM}u);
    if (rollOf(own, 13.0) > strike.share.w) {
      return UNSEEN;
    }
    return tornVertex(strike, own, CORNERS[vertex % ${QUAD}u]);
  }
  if (strike.share.z < 1.5) {
    return UNSEEN;
  }
  let leaf = LEAVES[vertex / ${LEAF_VERTICES}u];
  if (leaf != 0.0 && !isByLens(strike)) {
    return UNSEEN;
  }
  return sheetVertex(strike, thrown.strikes[index - 1u], vertex % ${LEAF_VERTICES}u, leaf);
}

@vertex
fn thrownVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ThrownOut {
  let strike = thrown.strikes[index];
  var out = layerVertex(strike, index, vertex);
  out.matter = strike.matter;
  out.thick = strike.share.y;
  out.sward = strike.share.w;
  return out;
}

fn strandsOf(in: ThrownOut) -> f32 {
  return 0.5 + 0.5 * gradientNoise3(vec3f(in.spot.x * ${f(L.sheet.strands)}, in.spot.y * 1.4, in.own * 9.0), 151u);
}

fn sheetHolds(in: ThrownOut) -> f32 {
  let strands = strandsOf(in);
  let torn = 0.5 + 0.5 * gradientNoise3(vec3f(in.spot.x * ${f(L.sheet.torn)}, in.spot.y * ${f(L.sheet.torn)}, in.own * 5.0 + frame.camera.w * 0.7), 152u);
  let fine = 0.5 + 0.5 * gradientNoise3(vec3f(in.spot.x * ${f(L.sheet.torn * L.sheet.fine)}, in.spot.y * ${f(L.sheet.torn * L.sheet.fine * 0.5)}, in.own * 7.0 + frame.camera.w), 155u);
  let edge = 1.0 - pow(in.spot.y, 5.0);
  return ${f(L.sheet.holds)} * in.left * edge * (1.15 - 0.5 * in.spot.y) * mix(${f(L.sheet.foot)}, 1.0, smoothstep(0.0, 0.12, in.spot.y)) + 0.28 - 0.55 * strands * 0.6 - (torn * 0.42 + fine * ${f(L.sheet.frays)}) * (0.5 + in.spot.y) + 0.1;
}

fn openedUp(in: ThrownOut) -> f32 {
  let opens = opensBy(in.world);
  let shut = select(0.0, (1.0 - opens) * ${f(L.opens.loosens)}, in.leaf != 0.0);
  if (opens <= 0.0) {
    return -shut;
  }
  let up = normalize(in.world);
  let drawn = in.rest - up * dot(in.rest, up) * ${f(L.opens.drawn)};
  let pixel = pixelAt(in.world);
  let strings = ${L.opens.threads.map(({ metres, weighs }, layer) => `gradientNoise3(drawn / ${f(metres)} + in.own * 7.0, ${161 + layer}u) * ${f(weighs)} * stillSeen(${f(metres)}, pixel)`).join(' + ')};
  return opens * (strings * ${f(L.opens.loosens)} - ${f(L.opens.thins)}) - shut;
}

fn matAt(in: ThrownOut) -> vec2f {
  let pixel = pixelAt(in.world);
  let up = normalize(in.world);
  let high = dot(in.rest, up);
  let bends = gradientNoise3(in.rest / ${f(L.sward.mat.leansEvery)} + in.own * 3.0, 165u) * ${f(L.sward.mat.leans * L.sward.mat.metres[1])};
  let across = in.rest - up * high + vec3f(bends);
  let layers = vec2f(
    gradientNoise3(across / ${f(L.sward.mat.metres[0])} + up * high / ${f(L.sward.mat.metres[1])} + in.own * 7.0, 166u) * stillSeen(${f(L.sward.mat.metres[0])}, pixel),
    gradientNoise3(across / ${f(L.sward.mat.locks[0])} + up * high / ${f(L.sward.mat.locks[1])} + in.own * 5.0, 167u) * stillSeen(${f(L.sward.mat.locks[0])}, pixel),
  );
  let told = stillSeen(${f(L.sward.mat.metres[0])}, pixel);
  return vec2f(layers.x + 0.7 * layers.y + (1.0 - told) * 0.5 * grainsOf(in), 0.8 * layers.x + 1.1 * layers.y + (1.0 - told) * 0.9 * grainsOf(in));
}

struct Torn {
  covers: f32,
  light: f32,
  tip: vec3f,
}

fn bladeAt(in: ThrownOut) -> Torn {
  let bow = (in.own * 2.0 - 1.0) * ${f(L.sward.bows)} * (in.spot.y * in.spot.y - 0.4);
  let aside = in.spot.x * ${f(1 + L.sward.bows)} - bow;
  let tapered = 1.0 - smoothstep(${f(-L.sward.tapers)}, 1.0, in.spot.y);
  let torn = smoothstep(-1.0, -0.86, in.spot.y + 0.1 * sin(aside * 9.0 + in.own * 40.0));
  let covers = sqrt(max(tapered, 0.0)) * step(0.5, torn) - abs(aside);
  let metres = vec2f(aside * in.left, in.spot.y * in.leaf);
  let threads = Threads(metres.x + in.own, metres.y, vec2f(dpdx(metres.x), dpdy(metres.x)), vec2f(dpdx(metres.y), dpdy(metres.y)));
  let grown = bladeTorn(Spot(in.world, dpdx(in.world), dpdy(in.world)), threads);
  let keel = (1.0 - smoothstep(0.1, 0.3, abs(aside))) * ${f(L.sward.keel)};
  return Torn(covers, 1.0 + grown.x + keel, grown);
}

fn grainsOf(in: ThrownOut) -> f32 {
  let wide = max(in.matter.w * ${f(L.ground.apart)}, pixelAt(in.world) * 1.5);
  return f32(hash3(vec3i(floor(in.world / wide)), SEED + 158u) & 1023u) / 1023.0 - 0.5;
}

fn ridgesAt(in: ThrownOut) -> vec3f {
  let pixel = pixelAt(in.world);
  let coarse = gradientNoise3(in.world / ${f(L.ridges.metres[0])} + vec3f(0.0, 0.0, in.own * 7.0), 156u) * (1.0 - smoothstep(0.02, 0.05, pixel));
  let fine = gradientNoise3(in.world / ${f(L.ridges.metres[1])} + vec3f(in.own * 5.0), 157u) * (1.0 - smoothstep(0.006, 0.016, pixel));
  let leans = coarse * ${f(L.ridges.leans[0])} + fine * ${f(L.ridges.leans[1])};
  return vec3f(leans, coarse * 0.5 - fine * 0.5, coarse + 0.6 * fine);
}

@fragment
fn thrownFragment(in: ThrownOut) -> @location(0) vec4f {
  let kept = clearOfLens(distance(in.world, frame.camera.xyz) * select(1.0, ${f(L.byLens.mist)}, in.layer == MIST));
  if (kept <= interleaved(in.clip.xy, frame.screen.z % 64.0)) {
    discard;
  }
  let round = dot(in.spot, in.spot);
  let lies = cross(dpdx(in.world), dpdy(in.world));
  var deep = 1.0;
  let blade = bladeAt(in);
  if (in.layer == SHEET) {
    deep = sheetHolds(in) * 4.0 + openedUp(in);
    if (in.sward > 0.0) {
      deep += (matAt(in).x * ${f(L.sward.mat.weighs)} - ${f(L.sward.mat.thins)}) * in.sward;
    }
    if (isGround(in.matter)) {
      deep += grainsOf(in) * ${f(L.ground.loosens)} * (0.4 + in.spot.y) - (1.0 - in.thick) * ${f(L.ground.thins)};
    }
  } else if (in.layer == DROP) {
    deep = 1.0 - round;
  } else if (in.layer == BLADE) {
    deep = blade.covers;
  } else {
    let puff = 0.5 + 0.5 * gradientNoise3(vec3f(in.spot * 1.6, in.own * 31.0 + frame.camera.w * 0.5), 154u);
    let thick = ${f(L.mist.most)} * in.left * (1.0 - smoothstep(0.1, 1.0, round)) * (0.35 + 1.1 * puff);
    deep = thick - interleaved(in.clip.xy, frame.screen.z);
  }
  if (deep <= 0.0 || in.over < 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = normalize(frame.camera.xyz - in.world);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world, sun, SHADOW_STEPS_NEAR);
  let isClear = select(0.0, 1.0, in.layer == SHEET);
  let ridged = ridgesAt(in) * isClear;
  let facet = normalize(lies * sign(dot(lies, toEye)) + up * 1e-9);
  let ball = normalize(toEye * sqrt(max(1.0 - round, 0.02)) + cross(up, toEye) * in.spot.x + up * in.spot.y);
  let bent = select(normalize(up + toEye * 0.5), ball, in.layer == DROP);
  let domed = select(bent, normalize(facet + cross(facet, up) * ridged.x + up * ridged.y), isClear > 0.5);
  let faces = clamp((dot(domed, sun) + ${f(L.facing.wraps)}) / ${f(1 + L.facing.wraps)}, 0.0, 1.0);
  let strand = select(0.35 + 0.65 * in.own, strandsOf(in), in.layer == SHEET);
  let hollow = mix(select(${f(L.hollows)}, ${f(L.ground.hollows)}, isGround(in.matter)), 1.0, smoothstep(0.2, 0.8, strand + 0.35 * ridged.z));
  let daylight = sunLight * mix(max(dot(up, sun), 0.0), 1.0, ${f(L.facing.scatters)}) + skyAmbient(up, sun);
  let lit = daylight * mix(select(${f(L.facing.shade)}, ${f(L.ground.shade)}, isGround(in.matter)), 1.0, faces) * hollow;
  if (in.sward > 0.0 && (in.layer == BLADE || in.layer == SHEET)) {
    let own = select(clamp(0.5 + matAt(in).y, 0.0, 1.0), in.own, in.layer == BLADE);
    let tint = mix(${L.sward.tints.map(f).join(', ')}, own) * select(1.0, blade.light, in.layer == BLADE);
    let glows = shinesThrough(dot(-toEye, sun), 4.0) * ${f(L.sward.through)};
    return vec4f(in.matter.rgb * tint * (lit + sunLight * glows), 1.0);
  }
  if (isGround(in.matter)) {
    return vec4f(in.matter.rgb * lit * (1.0 + grainsOf(in) * ${f(L.ground.speckles)}), 1.0);
  }
  let rim = 1.0 - smoothstep(0.0, 0.5, deep);
  let churned = select(1.0, clamp(0.1 + 0.7 * in.spot.y + 0.4 * rim + 0.5 * ridged.z, 0.0, 1.0), isClear > 0.5);
  let body = mix(${vec3([...L.paint])} * ${f(L.clear)}, vec3f(${f(L.white)}), churned);
  let glint = pow(max(1.0 - abs(in.spot.x * 0.5 + dot(sun, toEye) * 0.5), 0.0), 24.0) * isClear;
  let behind = shinesThrough(dot(-toEye, sun), 6.0) * ${f(L.through)};
  if (in.layer == DROP) {
    let edge = smoothstep(0.25, 0.95, round);
    let sparkle = pow(max(dot(ball, normalize(sun + toEye)), 0.0), 40.0);
    return vec4f(lit * mix(${f(L.drop.heart)}, ${f(L.drop.rim)}, edge) + sunLight * (sparkle * ${f(L.drop.glint)} + behind), 1.0);
  }
  return vec4f(body * lit + sunLight * (glint * 0.25 + behind) + skyAmbient(up, sun) * 0.35 * rim * isClear, 1.0);
}
`;
