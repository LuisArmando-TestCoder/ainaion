/** @central Draws the timber of stairs and bridges. Every piece is one box, a rope being a box with a round face, and no piece has a mesh: each vertex stage lays one out of the number of its corner. Close to the eye a stick is worn and a rope has lobes (engine/mappings/geometry/sawn-form.ts); beyond that a box shows only the three faces that look at the eye, or at the sun where it casts. What the wood, the rope and its nails look like is asked of engine/mappings/textures, in the frame of the grain: across the stick, through it, and along it. TIMBER_LOOK holds the colours of the sawn wood and how a place and feet weather it. */
import { LAID_ROPE, ropePoints, sawnFormWgsl, STANDS_OUT, STICK_STATIONS, stickPoints, WORN_STICK } from '../../mappings/geometry/index.ts';
import { ringedKitWgsl, ropeSkinWgsl, SAWN_WGSL, WEATHERED, weatheredWoodWgsl } from '../../mappings/textures/index.ts';
import { TURNED_BY_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BOX_POINTS = 18;
const ROPES = { lobed: { sides: 12, stations: 24 }, round: { sides: 10, stations: 2 } } as const;

export const TIMBER_POINTS = {
  worn: stickPoints(STICK_STATIONS.most),
  lobed: ropePoints(ROPES.lobed.sides, ROPES.lobed.stations),
  round: ropePoints(ROPES.round.sides, ROPES.round.stations),
  box: BOX_POINTS,
} as const;

export type TimberStage = keyof typeof TIMBER_POINTS;

export const TIMBER_LOOK = {
  board: [0.27, 0.16, 0.085],
  beam: [0.2, 0.115, 0.06],
  heart: { board: 0.17, beam: 0.045 },
  damp: { calm: 0.3, by: 0.42, soaks: 0.28 },
  aged: { calm: 0.78, by: 0.22, own: 0.3 },
  trodden: { wide: 0.24, worn: 0.8 },
  handled: 0.6,
  edge: 0.006,
  nail: { fromEnd: 0.13, aside: 0.07, radius: 0.0062, rusts: 0.85 },
  lashing: { turn: 0.0125 },
  under: 0.62,
  dryMark: 2,
} as const;

const L = TIMBER_LOOK;

const TIMBER_BINDINGS_WGSL = `
struct Timber {
  at: vec4f,
  turn: vec4f,
  half: vec4f,
  hung: vec4f,
}

struct Sway {
  modes: vec4f,
  across: vec4f,
}

@group(1) @binding(0) var<storage, read> timbers: array<Timber>;
@group(1) @binding(1) var<storage, read> sways: array<Sway>;
`;

const TIMBER_PLACEMENT_WGSL = `
const FACE = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn swayOf(at: vec3f, hung: vec4f) -> vec3f {
  if (hung.x < 0.0) {
    return vec3f(0.0);
  }
  let sway = sways[u32(hung.x)];
  let whole = sin(${f(Math.PI)} * hung.y);
  return normalize(at) * (sway.modes.x * whole + sway.modes.y * sin(${f(2 * Math.PI)} * hung.y)) + sway.across.xyz * sway.modes.z * whole;
}

fn seenFace(axis: u32, toward: vec3f) -> vec3f {
  let side = select(1.0, -1.0, toward[axis] < 0.0);
  return vec3f(f32(axis == 0u), f32(axis == 1u), f32(axis == 2u)) * side;
}

fn onFace(index: u32, normal: vec3f) -> vec3f {
  let across = FACE[index % 6u];
  return normal + abs(normal.yzx) * across.x + abs(normal.zxy) * across.y;
}

fn isBoard(timber: Timber) -> bool {
  return timber.half.w < 0.5;
}

fn isCoil(timber: Timber) -> bool {
  return timber.half.w > 3.5;
}

fn isRound(timber: Timber) -> bool {
  return isCoil(timber) || (timber.half.w > 1.5 && timber.half.w < 2.5);
}

fn grainOf(timber: Timber, at: vec3f) -> vec3f {
  return select(at, vec3f(-at.z, at.y, at.x), isBoard(timber));
}

fn laidAlong(timber: Timber, grain: vec3f) -> vec3f {
  return select(grain, vec3f(grain.z, grain.y, -grain.x), isBoard(timber));
}
`;

export const TIMBER_CAST_WGSL = `
${SUN_CAST_WGSL}
${TURNED_BY_WGSL}
${TIMBER_BINDINGS_WGSL}
${TIMBER_PLACEMENT_WGSL}

@vertex
fn castVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let timber = timbers[index];
  let toward = turnedBy(vec4f(-timber.turn.xyz, timber.turn.w), lens.sun.xyz);
  let point = onFace(corner, seenFace(corner / 6u, toward)) * timber.half.xyz;
  return seenBySun(timber.at.xyz + swayOf(timber.at.xyz, timber.hung) + turnedBy(timber.turn, point));
}
`;

export const TIMBER_DRAWN_WGSL = `
${TIMBER_BINDINGS_WGSL}
@group(1) @binding(2) var grit: texture_3d<f32>;
@group(1) @binding(3) var gritSampler: sampler;
${ringedKitWgsl()}
${SAWN_WGSL}
${weatheredWoodWgsl()}
${ropeSkinWgsl(LAID_ROPE.strands)}
${TIMBER_PLACEMENT_WGSL}
fn troddenAt(across: f32, along: f32) -> f32 {
  return exp(-along * along / ${f(2 * L.trodden.wide ** 2)});
}
${sawnFormWgsl(WORN_STICK, LAID_ROPE)}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) grain: vec3f,
  @location(3) @interpolate(flat) half: vec4f,
  @location(4) @interpolate(flat) turn: vec4f,
  @location(5) @interpolate(flat) own: vec3f,
}

fn pixelAt(timber: Timber) -> f32 {
  return ${f(STANDS_OUT.pixel * 1000)} * 0.001 * max(distance(frame.camera.xyz, timber.at.xyz) - length(timber.half.xyz), 0.05);
}

fn drawnAt(timber: Timber, grain: vec3f, normal: vec3f) -> VertexOut {
  let world = timber.at.xyz + swayOf(timber.at.xyz, timber.hung) + turnedBy(timber.turn, laidAlong(timber, grain));
  let half = select(timber.half.xyz, timber.half.zyx, isBoard(timber));
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, normal, grain, vec4f(half, timber.half.w), timber.turn, vec3f(timber.at.w, timber.hung.zw));
}

@vertex
fn wornVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> VertexOut {
  let timber = timbers[index];
  let half = select(timber.half.xyz, timber.half.zyx, isBoard(timber));
  let point = stickPoint(corner, half, timber.at.w, pixelAt(timber), ${STICK_STATIONS.most}u);
  return drawnAt(timber, point.at, point.normal);
}

fn ropeVertex(corner: u32, index: u32, sides: u32, stations: u32) -> VertexOut {
  let timber = timbers[index];
  let point = ropePoint(corner, timber.half.x, timber.half.z, sides, stations, select(pixelAt(timber), 1.0, isCoil(timber)), timber.at.w);
  return drawnAt(timber, point.at, point.normal);
}

@vertex
fn lobedVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> VertexOut {
  return ropeVertex(corner, index, ${ROPES.lobed.sides}u, ${ROPES.lobed.stations}u);
}

@vertex
fn roundVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> VertexOut {
  return ropeVertex(corner, index, ${ROPES.round.sides}u, ${ROPES.round.stations}u);
}

@vertex
fn boxVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> VertexOut {
  let timber = timbers[index];
  let toEye = frame.camera.xyz - timber.at.xyz - swayOf(timber.at.xyz, timber.hung);
  let face = seenFace(corner / 6u, turnedBy(vec4f(-timber.turn.xyz, timber.turn.w), toEye));
  let at = onFace(corner, face);
  let normal = select(face, normalize(vec3f(at.xy, 0.001)), isRound(timber));
  return drawnAt(timber, grainOf(timber, at * timber.half.xyz), grainOf(timber, normal));
}

fn roundedEdge(n: vec3f, at: vec3f, half: vec3f, pixel: f32) -> vec3f {
  let shown = stillSeen(${f(L.edge)}, pixel);
  if (shown <= 0.0) {
    return n;
  }
  let gone = 1.0 - smoothstep(${STANDS_OUT.settles.map(f).join(', ')}, ${f(L.edge)} / pixel);
  let near = clamp(1.0 - (half - abs(at)) / ${f(L.edge)}, vec3f(0.0), vec3f(1.0));
  return normalize(n + sign(at) * near * (1.0 - abs(n)) * gone * shown);
}

struct Look {
  paint: vec3f,
  normal: vec3f,
}

fn weatherOf(in: VertexOut, worn: f32, facesUp: f32) -> Weather {
  let damp = clamp(${f(L.damp.calm)} + ${f(L.damp.by)} * in.own.y + ${f(L.damp.soaks)} * max(in.own.y, 0.0), 0.0, 1.0);
  let aged = clamp(${f(L.aged.calm)} + ${f(L.aged.by)} * in.own.z + ${f(L.aged.own)} * (fract(in.own.x * 7.31) - 0.5), 0.0, 1.0);
  return Weather(damp, worn, aged, smoothstep(-0.7, 0.6, facesUp), facesUp);
}

fn woodLook(in: VertexOut, spot: Spot, facesUp: f32) -> Look {
  let isPlank = in.half.w < 0.5;
  let pixel = pixelOf(spot.across, spot.down);
  let dice = woodChance(i32(in.own.x * 8191.0), 5, in.own.x);
  let worn = select(0.0, ${f(L.trodden.worn)} * troddenAt(spot.at.x, spot.at.z) * smoothstep(0.3, 0.8, facesUp), isPlank);
  let weather = weatherOf(in, worn, facesUp);
  let sawn = select(${vec3(L.beam)}, ${vec3(L.board)}, isPlank) * (0.8 + 0.4 * dice.z);
  let lies = Spot(spot.at + dice.xyz * 9.0, spot.across, spot.down);
  var wood = weatheredWood(cutFrom(spot, dice, select(${f(L.heart.beam)}, ${f(L.heart.board)}, isPlank)), lies, sawn, weather);
  if (isPlank) {
    wood = driven(wood, abs(spot.at.x) - ${f(L.nail.aside)}, in.half.z - abs(spot.at.z) - ${f(L.nail.fromEnd)}, ${f(L.nail.radius)}, ${vec3(WEATHERED.iron)}, ${f(L.nail.rusts)}, pixel);
  }
  return Look(wood.paint, tippedBy(wood.climbs, roundedEdge(normalize(in.normal), spot.at, in.half.xyz, pixel), spot.across, spot.down));
}

fn lashedLook(in: VertexOut, spot: Spot, weather: Weather) -> Look {
  let radius = ${f(L.lashing.turn)};
  let n = normalize(in.normal);
  let round_ = threadsRound(spot, vec2f(0.0), in.half.x);
  let shown = stillSeen(2.0 * radius, pixelOf(spot.across, spot.down));
  let aside = spot.at.z - 2.0 * radius * round(spot.at.z / (2.0 * radius));
  let high = sqrt(max(radius * radius - aside * aside, 0.04 * radius * radius));
  let falls = -aside / high * vec2f(spot.across.z, spot.down.z);
  let coil = Spot(vec3f(aside, high, round_.across), vec3f(spot.across.z, falls.x, round_.acrossGoes.x), vec3f(spot.down.z, falls.y, round_.acrossGoes.y));
  let grown = ropeSkin(coil, radius, ${f(LAID_ROPE.climbs)}, 0.0, in.own.x, weather.damp, weather.worn, weather.aged);
  let shade = mix(0.72, 0.25 + 0.75 * high / radius, shown);
  return Look(grown.tone * shade, normalize(tippedBy(grown.climbs, n, spot.across, spot.down) + vec3f(0.0, 0.0, aside / radius) * shown));
}

fn ropeLook(in: VertexOut, spot: Spot, facesUp: f32) -> Look {
  if (in.half.w > 2.5) {
    return lashedLook(in, spot, weatherOf(in, 0.0, facesUp));
  }
  let worn = ${f(L.handled)} * smoothstep(0.022, 0.028, in.half.x) * smoothstep(-0.4, 0.7, facesUp);
  let weather = weatherOf(in, worn, facesUp);
  let grown = ropeSkin(spot, in.half.x, ${f(LAID_ROPE.climbs)}, in.own.x, 0.5, weather.damp, weather.worn, weather.aged);
  return Look(grown.tone, tippedBy(grown.climbs, normalize(in.normal), spot.across, spot.down));
}

fn turnedOut(in: VertexOut, n: vec3f) -> vec3f {
  return turnedBy(in.turn, select(n, vec3f(n.z, n.y, -n.x), in.half.w < 0.5));
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  let spot = spotOf(in.grain, 1.0);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let facesUp = dot(normalize(turnedOut(in, in.normal)), normalize(in.world));
  var look: Look;
  if (in.half.w > 1.5) {
    look = ropeLook(in, spot, facesUp);
  } else {
    look = woodLook(in, spot, facesUp);
  }
  let open = ${f(L.under)} + ${f(1 - L.under)} * smoothstep(-0.6, 0.5, facesUp);
  let lit = drySurface(in.world, normalize(turnedOut(in, look.normal)), look.paint * open, open);
  return vec4f(lit, ${f(L.dryMark)});
}
`;

export const timberWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${TIMBER_DRAWN_WGSL}`;
