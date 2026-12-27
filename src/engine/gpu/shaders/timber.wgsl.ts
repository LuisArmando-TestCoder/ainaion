/** @central Paints the old timber of stairs and bridges. Every piece is one box, a rope being a box with a round face. The wood is silvered by the sun where it lies open, dark along its grain, split at its ends and pinned by rusty nails. TIMBER_LOOK holds its colours. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { TREE_SHADE, TREE_SHADE_LENS } from './tree-shade.wgsl.ts';

export const BOX_POINTS = 36;

export const TIMBER_LOOK = {
  brown: [0.235, 0.125, 0.06],
  silver: [0.43, 0.32, 0.215],
  beam: [0.165, 0.09, 0.046],
  hemp: [0.4, 0.29, 0.165],
  rust: [0.085, 0.035, 0.02],
  dryMark: 2,
} as const;

const f = (value: number): string => value.toFixed(4);
const colour = (rgb: readonly number[]): string => `vec3f(${rgb.map(f).join(', ')})`;

export const TIMBER_PLACEMENT_WGSL = `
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

const BOX_FACES = array<u32, 6>(0u, 1u, 2u, 2u, 1u, 3u);

struct BoxPoint {
  at: vec3f,
  normal: vec3f,
}

fn boxPoint(index: u32) -> BoxPoint {
  let face = index / 6u;
  let corner = BOX_FACES[index % 6u];
  let axis = face / 2u;
  let side = select(-1.0, 1.0, face % 2u == 1u);
  let across = vec2f(select(-1.0, 1.0, (corner & 1u) == 1u), select(-1.0, 1.0, (corner & 2u) == 2u));
  if (axis == 0u) {
    return BoxPoint(vec3f(side, across), vec3f(side, 0.0, 0.0));
  }
  if (axis == 1u) {
    return BoxPoint(vec3f(across.x, side, across.y), vec3f(0.0, side, 0.0));
  }
  return BoxPoint(vec3f(across, side), vec3f(0.0, 0.0, side));
}

fn timberTurned(q: vec4f, v: vec3f) -> vec3f {
  let t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

fn swayed(at: vec3f, hung: vec4f) -> vec3f {
  if (hung.x < 0.0) {
    return at;
  }
  let sway = sways[u32(hung.x)];
  let whole = sin(${f(Math.PI)} * hung.y);
  return at + normalize(at) * (sway.modes.x * whole + sway.modes.y * sin(${f(2 * Math.PI)} * hung.y)) + sway.across.xyz * sway.modes.z * whole;
}

fn timberAt(timber: Timber, point: vec3f) -> vec3f {
  return swayed(timber.at.xyz + timberTurned(timber.turn, point * timber.half.xyz), timber.hung);
}
`;

export const TIMBER_CAST_WGSL = `
${TREE_SHADE_LENS.wgsl}
@group(0) @binding(0) var<uniform> lens: TreeShadeLens;
${TIMBER_PLACEMENT_WGSL}
override REACH: f32 = 1.0;

@vertex
fn castVertex(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let away = timberAt(timbers[index], boxPoint(corner).at) - lens.middle.xyz;
  return vec4f(dot(away, lens.right.xyz) / REACH, dot(away, lens.over.xyz) / REACH, 0.5 + dot(away, lens.sun.xyz) / ${(2 * TREE_SHADE.deep).toFixed(1)}, 1.0);
}
`;

export function timberWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${TIMBER_PLACEMENT_WGSL}

struct VertexOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) @interpolate(flat) half: vec3f,
  @location(4) @interpolate(flat) kind: vec2f,
}

@vertex
fn vertexMain(@builtin(vertex_index) corner: u32, @builtin(instance_index) index: u32) -> VertexOut {
  let timber = timbers[index];
  let box = boxPoint(corner);
  var point = box.at;
  var normal = box.normal;
  if (timber.half.w > 1.5) {
    normal = normalize(vec3f(point.xy, 0.0) + vec3f(0.0, 0.0, 0.001));
  }
  let world = timberAt(timber, point);
  return VertexOut(frame.viewProjection * vec4f(world, 1.0), world, timberTurned(timber.turn, normal), point * timber.half.xyz, timber.half.xyz, vec2f(timber.half.w, timber.at.w));
}

fn woodAt(in: VertexOut, isBoard: bool, close: f32) -> vec3f {
  let own = in.kind.y;
  let lengthwise = select(in.local.zxy, in.local.xzy, isBoard);
  let long = select(in.half.z, in.half.x, isBoard);
  let place = vec3f(lengthwise.x * 1.3 + own * 37.0, lengthwise.y * 24.0, lengthwise.z * 24.0 + own * 91.0);
  let fibre = gradientNoise3(place, 511u) + 0.6 * close * gradientNoise3(place * vec3f(2.7, 3.3, 3.3), 512u);
  let streaks = clamp(0.5 + fibre, 0.0, 1.0);
  let bleached = clamp(0.35 + 0.55 * own + 0.45 * gradientNoise3(vec3f(lengthwise.x * 2.1, lengthwise.y * 3.0, own * 53.0), 513u), 0.0, 1.0);
  var wood = mix(${colour(TIMBER_LOOK.brown)}, ${colour(TIMBER_LOOK.silver)}, bleached);
  if (!isBoard) {
    wood = mix(${colour(TIMBER_LOOK.beam)}, wood, 0.25 + 0.35 * own);
  }
  wood *= mix(0.42, 1.25, streaks);
  let toEnd = long - abs(lengthwise.x);
  let split = smoothstep(0.32, 0.5, gradientNoise3(vec3f(own * 71.0, lengthwise.y * 31.0, lengthwise.x * 0.9), 514u) * 1.6 + 0.35 * (1.0 - smoothstep(0.0, 0.34, toEnd)));
  wood *= 1.0 - 0.75 * split * close;
  wood *= 0.55 + 0.45 * smoothstep(0.0, 0.05, toEnd + 0.02 * fibre);
  if (isBoard) {
    let nail = vec2f(toEnd - 0.13, abs(in.local.z) - 0.07);
    let head = 1.0 - smoothstep(0.007, 0.0125, length(nail));
    let weeps = (1.0 - smoothstep(0.0, 0.05, length(nail * vec2f(1.0, 0.45)))) * 0.55;
    wood = mix(wood, ${colour(TIMBER_LOOK.rust)}, max(head, weeps * bleached) * close);
  }
  return wood;
}

fn ropeAt(in: VertexOut, close: f32) -> vec3f {
  let round = atan2(in.local.y, in.local.x);
  let isLashing = in.half.x > 0.05;
  let strands = 0.5 + 0.5 * sin(select(round * 3.0 + in.local.z * 95.0, in.local.z * 260.0 + in.local.x * 14.0, isLashing));
  let fuzz = gradientNoise3(vec3f(in.local.xy * 90.0, in.local.z * 40.0 + in.kind.y * 17.0), 515u);
  return ${colour(TIMBER_LOOK.hemp)} * (0.72 + 0.4 * in.kind.y) * mix(0.8, mix(0.45, 1.15, strands) * (1.0 + 0.35 * fuzz), close);
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let close = 1.0 - smoothstep(9.0, 34.0, distance(frame.camera.xyz, in.world));
  let up = normalize(in.world);
  let normal = normalize(in.normal);
  let isRope = in.kind.x > 1.5;
  var albedo = vec3f(0.0);
  if (isRope) {
    albedo = ropeAt(in, close);
  } else {
    albedo = woodAt(in, in.kind.x < 0.5, close);
  }
  let open = 0.62 + 0.38 * smoothstep(-0.6, 0.5, dot(normal, up));
  let lit = drySurface(in.world, normal, albedo * open, open);
  return vec4f(lit, ${f(TIMBER_LOOK.dryMark)});
}
`;
}
