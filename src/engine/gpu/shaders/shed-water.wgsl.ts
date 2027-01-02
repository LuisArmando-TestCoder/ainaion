/** @central The cascades that run off a giant's foot as it leaves a lake: strips of the same poured water as the sanctuaries', larger, hung from the shin, the pads and the toes of that very foot. Falling water keeps most of the pace the foot had, so a strip hangs below the foot, swept back a little, and each of its rows is as full as the foot was when that water let go. */
import { distanceBetween, type Vec3 } from '../../math/vec3.ts';
import type { MeshBall } from '../../mesh/measured.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GIANT, LEG_NAMES, type LegName } from '../../life/giant/plan.ts';
import { SHED_FLOATS, SHED_WATER, SHEDDING_FEET } from '../../life/giant/shed-water.ts';
import { GIANT_SOLES } from '../../world/giant-print.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { POURED_WATER, POURED_WATER_WGSL } from './poured-water.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

export const SHED_LOOK = {
  larger: 3.2,
  sweptBack: 0.14,
  hangsStraight: 4,
  clearsWaves: 0.4,
  splashes: 16,
  splashesPerSecond: 5,
  splashUneven: 1.8,
  shin: { behind: 0.043, sides: [-0.015, 0, 0.015], heights: [0.022, 0.05, 0.08] },
  color: [0.75, 0.88, 0.95],
  overlap: 1.4,
  fadesFrom: 150,
  fadesTo: 260,
} as const;

const f = (value: number): string => value.toFixed(5);
const edge = (ahead: number, above: number, right: number): string => `vec3f(${[ahead, above, right].map((share) => f(share * GIANT.height)).join(', ')})`;
const { behind, sides, heights } = SHED_LOOK.shin;
const shinEdges = heights.flatMap((above) => sides.map((right) => edge(-behind, above, right)));
const soleEdges = (leg: LegName): readonly string[] => GIANT_SOLES[leg].flatMap(([fromX, fromZ, toX, toZ]) => [edge(fromZ, -GIANT.standsBelowToe[leg], fromX), edge(toZ, -GIANT.standsBelowToe[leg], toX)]);
const ends = LEG_NAMES.flatMap((leg) => [...soleEdges(leg), ...shinEdges]);

export const SHED_STRIPS = ends.length / LEG_NAMES.length;
export const SHED_VERTICES = (SHED_WATER.moments - 1) * 6;

export function shedBall(at: (place: number) => number): MeshBall {
  const [toe, before]: readonly Vec3[] = [0, SHED_FLOATS.moment].map((place) => [at(place), at(place + 1), at(place + 2)] as const) as [Vec3, Vec3];
  const falls = (SHED_WATER.moments - 1) * SHED_WATER.momentSeconds;
  const swept = (distanceBetween(toe!, before!) / SHED_WATER.momentSeconds + GIANT.height) * SHED_LOOK.sweptBack * falls;
  return { middle: toe!, reach: GIANT.height + swept + (POURED_WATER.gravity * falls * falls) / 2 };
}

export function shedWaterWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${POURED_WATER_WGSL}

struct Moment {
  toe: vec4f,
  turn: vec4f,
}

struct Shedding {
  count: vec4f,
  moments: array<Moment, ${SHEDDING_FEET * SHED_WATER.moments}>,
}

struct ShedOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) across: f32,
  @location(2) seconds: f32,
  @location(3) amount: f32,
  @location(4) @interpolate(flat) own: f32,
}

@group(1) @binding(0) var<uniform> shedding: Shedding;

const EDGES = array<vec3f, ${ends.length}>(${ends.join(', ')});
const STRIPS = ${SHED_STRIPS}u;
const MOMENTS = ${SHED_WATER.moments}u;
const MOMENT_SECONDS = ${f(SHED_WATER.momentSeconds)};
const LARGER = ${f(SHED_LOOK.larger)};
const CORNERS = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u));


fn edgeAt(moment: Moment, edge: vec3f) -> vec3f {
  return moment.toe.xyz + turnedBy(moment.turn, edge);
}

@vertex
fn shedVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> ShedOut {
  let corner = CORNERS[vertex % 6u];
  let row = vertex / 6u + corner.y;
  let first = (index / STRIPS) * MOMENTS;
  let moment = shedding.moments[first + row];
  let leg = u32(moment.toe.w * 0.5);
  let edge = EDGES[leg * STRIPS + index % STRIPS];
  let now = shedding.moments[first];
  let hung = edgeAt(now, edge);
  let pace = (hung - edgeAt(shedding.moments[first + 1u], edge)) / MOMENT_SECONDS;
  let seconds = f32(row) * MOMENT_SECONDS;
  let up = normalize(hung);
  let swept = (pace - up * dot(pace, up)) * ${f(SHED_LOOK.sweptBack)};
  let middle = hung - swept * seconds - up * 0.5 * ${f(POURED_WATER.gravity)} * seconds * seconds;
  let side = normalize(cross(swept + up * (${f(POURED_WATER.gravity)} * seconds + ${f(SHED_LOOK.hangsStraight)}), frame.camera.xyz - middle));
  let wide = STRIP * LARGER * ${f(SHED_LOOK.overlap)};
  let world = middle + side * (f32(corner.x) - 0.5) * wide;
  let far = 1.0 - smoothstep(${f(SHED_LOOK.fadesFrom)}, ${f(SHED_LOOK.fadesTo)}, distance(middle, frame.camera.xyz));
  let amount = (moment.toe.w - f32(leg) * 2.0) * far;
  return ShedOut(frame.viewProjection * vec4f(world, 1.0), world, f32(corner.x) * STRIP, seconds, amount, ownRoll(f32(index % STRIPS) * 0.0731 + f32(leg) * 0.211, 21.0));
}

fn splashTop(in: ShedOut) -> f32 {
  let torn = gradientNoise3(vec3f(in.across * ${f(SHED_LOOK.splashes)}, frame.camera.w * ${f(SHED_LOOK.splashesPerSecond)}, in.own * 9.0), 67u);
  return ${f(SHED_LOOK.clearsWaves)} * (1.0 + ${f(SHED_LOOK.splashUneven)} * torn);
}

@fragment
fn shedFragment(in: ShedOut) -> @location(0) vec4f {
  if (in.amount < ${f(POURED_WATER.dripsFrom)} || length(in.world) < SEA_RADIUS + splashTop(in) || cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let drop = 0.5 * ${f(POURED_WATER.gravity)} * in.seconds * in.seconds / LARGER;
  let water = pouredColour(vec3f(${SHED_LOOK.color.map(f).join(', ')}), in.across, drop, in.own, in.amount, frame.camera.w / sqrt(LARGER));
  let sun = frame.sun.xyz;
  return vec4f(water * (sunLightAt(in.world, sun, frame.sun.w) * 0.55 + skyAmbient(normalize(in.world), sun) * 1.2), 1.0);
}
`;
}
