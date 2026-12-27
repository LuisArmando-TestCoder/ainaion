/** @central Scatters and draws the fireflies on the GPU. The scatter pass picks which lattice cells near the being hold one; the draw pass moves each around its spot, blinks it and draws it as a small glowing disc that faces the viewer. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { FIREFLIES } from '../../world/fireflies.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';

const f = (value: number): string => value.toFixed(4);
const TAU = 2 * Math.PI;

const FIREFLY_STRUCT = `
struct Firefly {
  root: vec4f,
  up: vec4f,
}

struct FireflyParams {
  patches: array<vec4i, ${GRASS.maxPatches}>,
  reference: vec4f,
}
`;

export function fireflyScatterWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${gardenWgsl(plan.recipe)}
${SCATTER_HELPERS_WGSL}
${FIREFLY_STRUCT}
@group(1) @binding(0) var<uniform> params: FireflyParams;
@group(1) @binding(1) var<storage, read_write> fireflies: array<Firefly, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

const PATCH_SIDE: u32 = ${layout.patchSide}u;
const CELL_UV = ${layout.cellUv};
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_FIREFLIES: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layout.layer.salt}u;

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let perPatch = PATCH_SIDE * PATCH_SIDE;
  let patchIndex = id.x / perPatch;
  if (patchIndex >= u32(params.reference.w)) {
    return;
  }
  let tile = params.patches[patchIndex];
  let local = id.x % perPatch;
  let face = u32(tile.x);
  let cell = vec2i(tile.y + i32(local % PATCH_SIDE), tile.z + i32(local / PATCH_SIDE));
  let place = hash3(vec3i(cell, tile.x), SEED + 90u + SALT);
  let traits = hash3(vec3i(cell, tile.x), SEED + 91u + SALT);
  let direction = faceDirection(face, (f32(cell.x) + unitOf(place)) * CELL_UV - 1.0, (f32(cell.y) + unitOf(place >> 16u)) * CELL_UV - 1.0);
  if (dominantFace(direction) != face) {
    return;
  }
  let tended = gardenAt(direction * PLANET_RADIUS).x != GARDEN_OUTSIDE;
  if (unitOf(traits) > select(${f(FIREFLIES.share)}, ${f(FIREFLIES.gardenShare)}, tended)) {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) < SEA_RADIUS + ${f(FIREFLIES.aboveSea)}) {
    return;
  }
  let index = atomicAdd(&drawArgs[1], 1u);
  if (index >= MAX_FIREFLIES) {
    atomicSub(&drawArgs[1], 1u);
    return;
  }
  fireflies[index] = Firefly(vec4f(root, unitOf(traits >> 16u)), vec4f(direction, unitOf(place >> 8u)));
}
`;
}

export function fireflyDrawWgsl(plan: PlanetPlan, layout: GrassLayout): string {
  const { layer } = layout;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${FIREFLY_STRUCT}
@group(1) @binding(0) var<storage, read> fireflies: array<Firefly, ${layout.maxBlades}>;

const FADE_START = ${layer.fadeStart.toFixed(2)};
const FADE_END = ${layer.fadeEnd.toFixed(2)};
const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
const GLOW = vec3f(${FIREFLIES.glow.map(f).join(', ')});

struct FireflyOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) bright: f32,
}

@vertex
fn fireflyVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FireflyOut {
  let fly = fireflies[instance];
  let up = fly.up.xyz;
  let basis = tangentBasis(up);
  let own = vec2f(fly.root.w, fly.up.w);
  let turn = frame.camera.w * ${f(TAU / FIREFLIES.wanderSeconds)};
  let wander = (basis[0] * sin(turn * (0.7 + 0.6 * own.x) + own.y * ${f(TAU)}) + basis[1] * sin(turn * (0.5 + 0.9 * own.y) + own.x * ${f(TAU)})) * ${f(FIREFLIES.wanderMetres)};
  let height = mix(${f(FIREFLIES.lowestMetres)}, ${f(FIREFLIES.highestMetres)}, own.x * own.y) + ${f(FIREFLIES.bobMetres)} * sin(turn * 2.3 + own.x * 40.0);
  let centre = fly.root.xyz + wander + up * height;
  let night = 1.0 - smoothstep(${f(FIREFLIES.fullBelowSun)}, ${f(FIREFLIES.showsBelowSun)}, dot(frame.sun.xyz, up));
  let flash = pow(max(sin(frame.camera.w * ${f(TAU / FIREFLIES.blinkSeconds)} * (0.75 + 0.5 * own.y) + own.x * ${f(TAU)}), 0.0), ${f(FIREFLIES.blinkSharpness)});
  let near = 1.0 - smoothstep(FADE_START, FADE_END, distance(fly.root.xyz, frame.centre.xyz));
  let bright = night * flash * near;
  let toEye = normalize(frame.camera.xyz - centre);
  let across = normalize(cross(up, toEye));
  let upward = cross(toEye, across);
  let corner = CORNERS[vertex];
  let away = distance(centre, frame.camera.xyz);
  let widened = max(${f(FIREFLIES.size)}, away * ${f(FIREFLIES.leastAngle)});
  let spread = ${f(FIREFLIES.size)} / widened;
  let reach = pow(1.0 - smoothstep(${f(FIREFLIES.dimsFromMetres)}, FADE_END, away), ${f(FIREFLIES.dimsSharpness)});
  let world = centre + (across * corner.x + upward * corner.y) * widened;
  var out: FireflyOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  if (bright < 0.03 || cutAway(centre)) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.local = corner;
  out.bright = bright * reach * spread * spread;
  return out;
}

@fragment
fn fireflyFragment(in: FireflyOut) -> @location(0) vec4f {
  let away = length(in.local);
  if (away > 1.0) {
    discard;
    return vec4f(0.0);
  }
  let core = 1.0 - smoothstep(0.0, ${f(FIREFLIES.coreShare)}, away);
  let halo = pow(max(1.0 - away, 0.0), 3.0) * ${f(FIREFLIES.haloLight)};
  return vec4f(GLOW * in.bright * (core + halo), 1.0);
}
`;
}
