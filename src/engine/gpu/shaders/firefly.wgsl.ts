/** @central Scatters and draws the fireflies on the GPU. The scatter pass picks which lattice cells near the being hold one; `fireflyShowsWgsl` leaves out, before each view, whatever would give no light in it, by the same formulas that light it; the draw pass wakes each by the sun over its own spot, moves it over the ground under it and draws it as a small glowing disc that faces the viewer. They are laid over the finished view, so they show against the sky as well, and take the fog and the air before them by themselves. */
import { clearOfLensWgsl } from '../../mappings/lens/index.ts';
import { lightAfarWgsl, nightfallWgsl } from '../../mappings/lights/index.ts';
import { PIXEL_ANGLE_WGSL } from '../../mappings/textures/index.ts';
import { FLOATING_LIGHT_WGSL, sownCellWgsl } from '../../techniques/index.ts';
import { isOpenWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { FIREFLIES, FIREFLY_ROOM, SOWN_BELOW_SUN } from '../../world/fireflies.ts';
import { gardenWgsl } from '../../world/garden.wgsl.ts';
import { GRASS, type GrassLayout } from '../../world/grass-field.ts';
import { biomeWgsl } from './biome.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { FOG_LOOKUP_WGSL } from './fog.wgsl.ts';
import { groundMapWgsl } from './ground-map.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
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
${biomeWgsl(plan)}
${gardenWgsl(plan.recipe)}
${groundMapWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${FIREFLY_STRUCT}
@group(1) @binding(0) var<uniform> params: FireflyParams;
@group(1) @binding(1) var<storage, read_write> fireflies: array<Firefly, ${layout.maxBlades}>;
@group(1) @binding(2) var<storage, read_write> drawArgs: array<atomic<u32>, 4>;

${sownCellWgsl(layout)}
const REACH = ${layout.reachMetres.toFixed(3)};
const MAX_FIREFLIES: u32 = ${layout.maxBlades}u;
const SALT: u32 = ${layout.layer.salt}u;

@compute @workgroup_size(64)
fn scatter(@builtin(global_invocation_id) id: vec3u) {
  let site = sownCell(id.x);
  if (!site.isSown) {
    return;
  }
  let cell = site.at;
  let place = hash3(cell, SEED + 90u + SALT);
  let traits = hash3(cell, SEED + 91u + SALT);
  let direction = placeIn(cell, vec2f(unitOf(place), unitOf(place >> 16u)));
  if (isOffFace(cell, direction) || dot(direction, frame.sun.xyz) > ${f(SOWN_BELOW_SUN)}) {
    return;
  }
  let tended = gardenAt(direction * PLANET_RADIUS).x != GARDEN_OUTSIDE;
  if (unitOf(traits) > select(${f(FIREFLIES.share)}, ${f(FIREFLIES.gardenShare)}, tended)) {
    return;
  }
  if (!tended && groundMapAt(direction).y < ${f(FIREFLIES.wanderMetres)}) {
    return;
  }
  let root = groundPoint(direction);
  if (distance(root, params.reference.xyz) > REACH || length(root) < SEA_RADIUS + ${f(FIREFLIES.aboveSea)}${isOpenWgsl(plan, 'direction')}) {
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

const fogBeforeWgsl = (isFogged: boolean): string => (isFogged ? `
@group(1) @binding(2) var fogVolume: texture_3d<f32>;
${FOG_LOOKUP_WGSL}
fn throughFog(p: vec3f, away: f32) -> f32 {
  let clip = frame.viewProjection * vec4f(p, 1.0);
  return fogWithin(clip.xy / max(clip.w, 1e-3) * vec2f(0.5, -0.5) + 0.5, away).transmittance;
}
` : `
fn throughFog(p: vec3f, away: f32) -> f32 {
  return 1.0;
}
`);

const OVER_THE_SEA_WGSL = `
fn overTheSea(p: vec3f) -> f32 {
  let eye = frame.camera.xyz;
  let way = p - eye;
  let nearest = clamp(-dot(eye, way) / max(dot(way, way), 1e-6), 0.0, 1.0);
  return smoothstep(${FIREFLIES.seaHides.map(f).join(', ')}, length(eye + way * nearest) - SEA_RADIUS);
}
`;

const fireflyLightWgsl = ({ layer }: GrassLayout): string => `
${nightfallWgsl(FIREFLIES.nightfall)}
${lightAfarWgsl(FIREFLIES.afar)}
${PIXEL_ANGLE_WGSL}
struct Shining {
  climb: f32,
  share: f32,
}

fn flashOf(own: vec2f, climb: f32) -> f32 {
  let blink = pow(max(sin(frame.camera.w * ${f(TAU / FIREFLIES.blinkSeconds)} * (0.75 + 0.5 * own.y) + own.x * ${f(TAU)}), 0.0), ${f(FIREFLIES.blinkSharpness)});
  return mix(${f(FIREFLIES.restingGlow)}, blink, climb);
}

fn shiningOf(root: vec4f, up: vec4f) -> Shining {
  let own = vec2f(root.w, up.w);
  let woken = wokenShare(dot(frame.sun.xyz, up.xyz), fract(own.x * 7.13 + own.y * 3.71));
  let climb = climbOf(woken);
  return Shining(climb, glimmerOf(woken) * flashOf(own, climb) * keptWithin(distance(root.xyz, frame.centre.xyz), ${f(layer.fadeEnd)}, fract(own.x * 3.37 + own.y * 5.91)));
}

fn glowFrom(away: f32, share: f32) -> LightAfar {
  let afar = lightAfar(away, away * pixelAngle());
  return LightAfar(afar.wide, vec3f(${FIREFLIES.glow.map(f).join(', ')}) * afar.light * share);
}
`;

export const fireflyShowsWgsl = (layout: GrassLayout): string => `
${fireflyLightWgsl(layout)}
fn shows(fly: Instance) -> bool {
  let nearest = max(distance(fly.part0.xyz, frame.camera.xyz) - ${f(FIREFLY_ROOM)}, 0.0);
  return glowFrom(nearest, shiningOf(fly.part0, fly.part1).share).light.r > ${f(FIREFLIES.faintest)};
}
`;

export function fireflyDrawWgsl(plan: PlanetPlan, layout: GrassLayout, isFogged = false): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SCATTER_HELPERS_WGSL}
${FIREFLY_STRUCT}
@group(1) @binding(0) var<storage, read> fireflies: array<Firefly, ${layout.maxBlades}>;
${fogBeforeWgsl(isFogged)}
${fireflyLightWgsl(layout)}
${OVER_THE_SEA_WGSL}
${clearOfLensWgsl(FIREFLIES.byLens)}
${INTERLEAVED_WGSL}
${FLOATING_LIGHT_WGSL}
struct FireflyOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) @interpolate(flat) light: vec3f,
  @location(2) @interpolate(flat) kept: f32,
}

fn wanderOf(fly: Firefly, turn: f32) -> vec3f {
  let own = vec2f(fly.root.w, fly.up.w);
  let basis = tangentBasis(fly.up.xyz);
  return (basis[0] * sin(turn * (0.7 + 0.6 * own.x) + own.y * ${f(TAU)}) + basis[1] * sin(turn * (0.5 + 0.9 * own.y) + own.x * ${f(TAU)})) * ${f(FIREFLIES.wanderMetres)};
}

fn flownTo(fly: Firefly, climb: f32) -> vec3f {
  let own = vec2f(fly.root.w, fly.up.w);
  let turn = frame.camera.w * ${f(TAU / FIREFLIES.wanderSeconds)};
  let flies = mix(${f(FIREFLIES.lowestMetres)}, ${f(FIREFLIES.highestMetres)}, own.x * own.y) + ${f(FIREFLIES.bobMetres)} * sin(turn * 2.3 + own.x * 40.0);
  let direction = normalize(fly.root.xyz + wanderOf(fly, turn) * climb);
  let floor = max(PLANET_RADIUS + terrainHeight(direction), SEA_RADIUS);
  return direction * (floor + mix(${f(FIREFLIES.liesAtMetres)}, flies, climb));
}

@vertex
fn fireflyVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> FireflyOut {
  var out: FireflyOut;
  out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  let fly = fireflies[instance];
  let shining = shiningOf(fly.root, fly.up);
  let centre = flownTo(fly, shining.climb);
  let away = distance(centre, frame.camera.xyz);
  let glow = glowFrom(away, shining.share);
  let light = lessFaintest(glow.light * overTheSea(centre) * throughFog(centre, away), ${f(FIREFLIES.faintest)});
  let kept = clearOfLens(away);
  if (light.r <= 0.0 || kept <= 0.0 || cutAway(centre)) {
    return out;
  }
  let toEye = (frame.camera.xyz - centre) / max(away, 1e-3);
  let clearOfTheGround = toEye * min(glow.wide, away * 0.5);
  out.clip = frame.viewProjection * vec4f(centre + clearOfTheGround + facingEye(toEye, fly.up.xyz, FACING_CORNERS[vertex]) * glow.wide, 1.0);
  out.local = FACING_CORNERS[vertex];
  out.light = light;
  out.kept = kept;
  return out;
}

@fragment
fn fireflyFragment(in: FireflyOut) -> @location(0) vec4f {
  if (in.kept <= interleaved(in.clip.xy, frame.screen.z % 64.0)) {
    discard;
  }
  let away = length(in.local);
  let core = 1.0 - smoothstep(0.0, ${f(FIREFLIES.coreShare)}, away);
  let halo = pow(max(1.0 - away, 0.0), 3.0) * ${f(FIREFLIES.haloLight)};
  return vec4f(in.light * (core + halo), 0.0);
}
`;
}
