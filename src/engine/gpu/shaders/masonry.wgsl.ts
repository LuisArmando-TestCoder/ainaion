/** @central How the stone bridges are painted. A stone is built up in layers, as it is in a real wall: the worked face with its own relief, which hides and shades what lies behind it (`reliefAt`), a tone of its own for every stone, a grain with pits, lichen on what the sky reaches, moss in the joints that stay damp, and long streaks where rain runs down. The sun meets the leaning faces, dry stone is dull and wet stone gleams. Inside a tower the light comes only through its windows (bridge-light.wgsl.ts). MASONRY_LOOK holds the strengths. */
import { MATERIALS_WGSL, LIT_WINDOWS_WGSL } from '../../techniques/index.ts';
import { STONE_ORDER, STONE_TILE } from '../../mesh/bridges/masonry-mesh.ts';
import { MASONRY } from '../../world/bridges/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WIND, windBend } from '../../world/wind-params.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { MOON_WAY_WGSL, RIFT_LIGHT, TOWER_LIGHT, towerLightWgsl } from './bridge-light.wgsl.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { STONE_LAYERS, STONE_PICTURE, STONE_RELIEF } from './stone-bake.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MASONRY_PAINT = {
  ashlar: [[0.265, 0.258, 0.24], [0.18, 0.18, 0.176], [0.32, 0.29, 0.235]],
  bossed: [[0.215, 0.21, 0.198], [0.15, 0.152, 0.152], [0.26, 0.236, 0.195]],
  dressed: [[0.285, 0.278, 0.258], [0.22, 0.22, 0.215], [0.32, 0.296, 0.25]],
  paving: [[0.18, 0.178, 0.17], [0.124, 0.126, 0.127], [0.216, 0.2, 0.176]],
  slate: [[0.075, 0.087, 0.108], [0.05, 0.058, 0.074], [0.105, 0.107, 0.116]],
  mortar: [0.19, 0.18, 0.158],
  lichen: [[0.5, 0.49, 0.36], [0.46, 0.3, 0.1]],
  moss: [0.055, 0.082, 0.024],
  streak: [0.085, 0.085, 0.08],
  gold: [0.95, 0.62, 0.16],
  iron: [0.055, 0.05, 0.047],
  cloth: { field: [0.23, 0.014, 0.02], dark: [0.12, 0.008, 0.014], thread: [0.86, 0.56, 0.17] },
} as const;

export const MASONRY_LOOK = {
  pane: { lead: 0.24, rough: 0.16, dark: [0.05, 0.06, 0.07] },
  relief: { steps: 8, near: 26, shadow: 0.55 },
  leans: 0.85,
  grain: 0.38,
  joints: 0.5,
  rough: { dry: 0.86, wet: 0.38 },
  gloss: 0.9,
  dampBelow: [-14, -110],
  cloth: { waves: 0.09, speed: 1.9, stillest: 0.15, glow: 0.75, threads: 210, dullAtMidnight: 0.85 },
  moon: 0.5,
  midnightFill: 0.16,
  insideSky: 10,
  insideBounce: 0.6,
  insideFill: 0.7,
  shadeRelief: 0.9,
} as const;

const P = MASONRY_PAINT;
const L = MASONRY_LOOK;
const code = (name: (typeof STONE_ORDER)[number]): string => `${STONE_ORDER.indexOf(name)}u`;
const worked = STONE_LAYERS.filter((name) => name !== 'grain');
const paints = worked.flatMap((name): readonly (readonly number[])[] => P[name]).map(vec3).join(', ');

export const masonryWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${ROCK_PLACEMENT_WGSL}
${WIND_WGSL}
${towerLightWgsl(plan)}
${MOON_WAY_WGSL}
${LIT_WINDOWS_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@group(1) @binding(1) var faces: texture_2d_array<f32>;
@group(1) @binding(2) var facesSampler: sampler;

const RELIEF = array<f32, ${STONE_LAYERS.length}>(${STONE_LAYERS.map((name) => f(STONE_RELIEF[name])).join(', ')});
const PAINTS = array<vec3f, ${worked.length * 3}>(${paints});

struct MasonryOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) on: vec3f,
  @location(3) local: vec3f,
  @location(4) @interpolate(flat) stone: u32,
  @location(5) @interpolate(flat) tower: u32,
}

@vertex
fn masonryVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) on: vec4f, @builtin(instance_index) index: u32) -> MasonryOut {
  var work = works[index];
  let made = u32(on.w + 0.5);
  let stone = made % ${STONE_ORDER.length}u;
  var local = at;
  if (stone == ${code('banner')}) {
    let blown = max(${f(L.cloth.stillest)}, windBend(length(windOver(work.foot.xyz + rockTurned(work, at)))) / ${f(windBend(WIND.breeze))});
    let beat = frame.camera.w * ${f(L.cloth.speed)} + at.x * 0.7;
    local += normal * on.y * blown * ${f(L.cloth.waves)} * (sin(beat - on.y * 5.0 + on.x) + 0.6 * sin(beat * 1.7 - on.y * 9.0 - on.x * 2.0) + 0.8);
  }
  let world = work.foot.xyz + rockTurned(work, local * work.foot.w);
  return MasonryOut(frame.viewProjection * vec4f(world, 1.0), world, rockTurned(work, normal), on.xyz, at, stone, made / ${STONE_ORDER.length}u);
}

struct Grid {
  right: vec3f,
  over: vec3f,
}

fn gridOf(n: vec3f, across: vec3f, down: vec3f, acrossOn: vec2f, downOn: vec2f) -> Grid {
  let a = cross(down, n);
  let b = cross(n, across);
  let right = a * acrossOn.x + b * downOn.x;
  let over = a * acrossOn.y + b * downOn.y;
  let size = 1.0 / sqrt(max(max(dot(right, right), dot(over, over)), 1e-20));
  return Grid(right * size, over * size);
}

fn reliefAt(on: vec2f, dx: vec2f, dy: vec2f, view: vec3f, layer: i32, deep: f32) -> vec2f {
  if (deep <= 0.0) {
    return on;
  }
  let travel = view.xy / max(view.z, 0.28) * deep / ${f(STONE_TILE)};
  let stride = 1.0 / ${f(L.relief.steps)};
  var sunk = 0.0;
  var spot = on;
  var ground = 1.0 - textureSampleGrad(faces, facesSampler, spot, layer, dx, dy).z;
  var before = ground;
  for (var step = 0; step < ${L.relief.steps}; step++) {
    if (sunk >= ground) {
      break;
    }
    before = ground - sunk;
    sunk += stride;
    spot = on - travel * sunk;
    ground = 1.0 - textureSampleGrad(faces, facesSampler, spot, layer, dx, dy).z;
  }
  let past = sunk - ground;
  return spot + travel * stride * clamp(past / max(past + before, 1e-4), 0.0, 1.0);
}

fn faceShade(on: vec2f, dx: vec2f, dy: vec2f, sun: vec3f, layer: i32, high: f32, deep: f32) -> f32 {
  if (deep <= 0.0 || sun.z <= 0.0) {
    return 1.0;
  }
  let travel = sun.xy / max(sun.z, 0.16) * deep / ${f(STONE_TILE)};
  var hidden = 0.0;
  for (var step = 1; step <= 4; step++) {
    let share = f32(step) * 0.2;
    let there = textureSampleGrad(faces, facesSampler, on + travel * share, layer, dx, dy).z;
    hidden = max(hidden, there - high - share);
  }
  return 1.0 - ${f(L.relief.shadow)} * smoothstep(0.02, 0.22, hidden);
}

${MATERIALS_WGSL}
struct Light {
  sun: f32,
  moon: f32,
  sky: f32,
}

fn lightReaching(world: vec3f, n: vec3f, flat_: vec3f, tower: u32, sky: f32) -> Light {
  let sun = frame.sun.xyz;
  let night = frame.midnightDark.w;
  if (tower == 0u) {
    let origin = world + flat_ * 0.05;
    let deep = riftDeep(world);
    if (deep > 0.0) {
      return Light(riftSun(world, sun) * stoneShade(world, flat_) * passingShade(origin, sun), 0.0, sky * exp(-deep / ${f(RIFT_LIGHT.dimsOver)}));
    }
    return Light(stoneShade(world, flat_) * groundVisibility(origin, sun, SHADOW_STEPS_NEAR) * passingShade(origin, sun), 0.0, sky);
  }
  let ward = tower - 1u;
  let local = wardLocal(ward, world + flat_ * 0.03);
  let moon = select(0.0, wardOpen(ward, local, spanWay(moonWay(normalize(world)))), night > 0.0);
  return Light(wardOpen(ward, local, spanWay(sun)) * cloudShade(world), moon * night, sky * ${f(L.insideFill)} + ${f(L.insideSky)} * windowLight(ward, local, spanWay(n)));
}

fn moonlight(n: vec3f, up: vec3f, light: Light, isInside: bool) -> f32 {
  let night = frame.midnightDark.w;
  return ${f(L.moon)} * (light.moon * max(dot(n, moonWay(up)), 0.0) * ${f(TOWER_LIGHT.moon)} + select(0.0, light.sky * night * ${f(L.midnightFill)}, isInside));
}

fn clothSeen(in: MasonryOut, n: vec3f, sun: vec3f, view: vec3f, pixel: f32) -> vec4f {
  let u = in.on.x;
  let v = in.on.y;
  if (v > 0.86 + 0.14 * abs(u)) {
    discard;
    return vec4f(0.0);
  }
  let thread = 1.0 - smoothstep(0.15, 0.7, pixel * ${f(L.cloth.threads / 7)});
  let weave = sin(u * ${f(L.cloth.threads)}) * sin(v * ${f(L.cloth.threads * 3.4)}) * thread;
  let toTail = 0.86 + 0.14 * abs(u) - v;
  let border = max(smoothstep(0.86, 0.875, abs(u)) * (1.0 - smoothstep(0.93, 0.945, abs(u))), smoothstep(0.012, 0.016, toTail) * (1.0 - smoothstep(0.03, 0.035, toTail)));
  let fringe = (1.0 - smoothstep(0.0, 0.012, toTail)) * step(0.0, sin(u * 160.0));
  let at = vec2f(u, (v - 0.4) * 3.5);
  let ring = 1.0 - smoothstep(0.02, 0.035, abs(length(at) - 0.62));
  let trunk = (1.0 - smoothstep(0.035, 0.05, abs(at.x))) * step(-0.18, at.y) * step(at.y, 0.42);
  let turn = atan2(at.x, -at.y);
  let crown = 1.0 - smoothstep(0.0, 0.04, abs(length(at + vec2f(0.0, 0.16)) - 0.3 - 0.05 * cos(turn * 7.0)) - 0.03);
  let stars = 1.0 - smoothstep(0.03, 0.045, length(vec2f(abs(abs(at.x) - 0.28), at.y + 0.78 + 0.35 * at.x * at.x)));
  let sewn = clamp(max(max(border, ring), max(max(trunk, crown), max(stars, fringe))), 0.0, 1.0);
  let worn = gradientNoise3(in.local * 1.3, 761u) * 0.5 + 0.5;
  let field = mix(${vec3([...P.cloth.dark])}, ${vec3([...P.cloth.field])}, 0.45 + 0.55 * worn) * (1.0 + 0.22 * weave);
  let dyed = mix(field, ${vec3([...P.cloth.thread])} * (0.75 + 0.3 * weave), sewn);
  let paint = mix(dyed, vec3f(dot(dyed, vec3f(0.3, 0.5, 0.2))), frame.midnightDark.w * ${f(L.cloth.dullAtMidnight)});
  let up = normalize(in.world);
  let visible = sunVisibility(in.world + n * sign(dot(n, view)) * 0.05, sun, SHADOW_STEPS_NEAR);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * visible;
  let toEye = n * sign(dot(n, view));
  let ahead = max(dot(toEye, sun), 0.0);
  let through = max(-dot(toEye, sun), 0.0) * ${f(L.cloth.glow)};
  let sheen = pow(max(1.0 - dot(toEye, view), 0.0), 3.0) * 0.25;
  let lit = paint * (sunLight * (ahead + through * vec3f(1.0, 0.5, 0.42)) + skyFacing(toEye, up, sun) * (0.65 + 0.35 * dot(toEye, up)) + groundLight(toEye, up, sun, sunLight)) + paint * sheen * sunLight + (1.0 - frame.midnightDark.w) * sewn * ${vec3([...P.cloth.thread])} * gleamOf(Material(0.42, 0.04), toEye, view, sun) * sunLight * 1.6;
  return vec4f(lit, 1.0);
}

fn paneSeen(in: MasonryOut, n: vec3f, sun: vec3f, view: vec3f) -> vec4f {
  let up = normalize(in.world);
  let place = in.on.xy / ${f(L.pane.lead)};
  let toLead = 0.5 - abs(fract(place) - 0.5);
  let lead = 1.0 - smoothstep(0.03, 0.09, min(toLead.x, toLead.y));
  let glass = Material(${f(L.pane.rough)}, 0.04);
  let mirrored = skyAmbient(reflect(-view, n), sun) * glazed(glass, n, view) + sunLightAt(in.world, sun, frame.sun.w) * gleamOf(glass, n, view, sun) * cloudShade(in.world);
  let glow = paneLight(sun, up, frame.camera.w, dot(round(in.local.xz), vec2f(1.7, 2.9))) * (0.75 + 0.25 * gradientNoise3(in.local * 2.3, 768u));
  return vec4f(mix(${vec3([...L.pane.dark])} * skyAmbient(n, sun) + mirrored + glow, vec3f(0.01), lead), 1.0);
}

fn metalSeen(in: MasonryOut, n: vec3f, sun: vec3f, view: vec3f, isGold: bool) -> vec4f {
  let up = normalize(in.world);
  let paint = select(${vec3([...P.iron])}, ${vec3([...P.gold])}, isGold);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world + n * 0.05, sun, SHADOW_STEPS_NEAR);
  let rust = smoothstep(0.0, 0.5, gradientNoise3(in.local * 6.0, 762u)) * select(0.7, 0.0, isGold);
  let colour = mix(paint, vec3f(0.16, 0.07, 0.03), rust);
  let mirrored = skyAmbient(reflect(-view, n), sun) * select(0.12, 0.55, isGold) * paint;
  return vec4f(colour * (sunLight * max(dot(n, sun), 0.0) * 0.6 + skyFacing(n, up, sun) * 0.5) + paint * gleamOf(Material(select(0.5, 0.3, isGold), 0.04), n, view, sun) * sunLight * 14.0 + mirrored, 1.0);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn masonryFragment(in: MasonryOut) -> @location(0) vec4f {
  let across = dpdx(in.world);
  let down = dpdy(in.world);
  let on = in.on.xy / ${f(STONE_TILE)};
  let dx = dpdx(on);
  let dy = dpdy(on);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = frame.camera.xyz - in.world;
  let away = length(toEye);
  let view = toEye / away;
  let flat_ = normalize(in.normal);
  if (in.stone == ${code('banner')}) {
    return clothSeen(in, flat_, sun, view, length(vec2f(dx.y, dy.y)) * ${f(STONE_TILE * MASONRY.fortress.banner.tall)});
  }
  if (in.stone == ${code('pane')}) {
    return paneSeen(in, flat_, sun, view);
  }
  if (in.stone >= ${code('gold')}) {
    return metalSeen(in, flat_, sun, view, in.stone == ${code('gold')});
  }
  let layer = i32(in.stone);
  let close = 1.0 - smoothstep(${f(L.relief.near * 0.55)}, ${f(L.relief.near)}, away);
  let grid = gridOf(flat_, across, down, dx, dy);
  let deep = RELIEF[in.stone];
  let onFace = vec3f(dot(view, grid.right), dot(view, grid.over), max(dot(view, flat_), 0.02));
  let spot = reliefAt(on, dx, dy, onFace, layer, deep * close);
  let face = textureSampleGrad(faces, facesSampler, spot, layer, dx, dy);
  let finer = ${f(STONE_TILE / STONE_PICTURE.grainTile)};
  let grain = textureSampleGrad(faces, facesSampler, spot * finer + 0.31, ${STONE_LAYERS.indexOf('grain')}, dx * finer, dy * finer);
  let growth = textureSampleGrad(faces, facesSampler, spot * 0.43 + 0.17, ${STONE_LAYERS.indexOf('grain')}, dx * 0.43, dy * 0.43).w;
  let lean = (face.xy * 2.0 - 1.0) * ${f(L.leans)} + (grain.xy * 2.0 - 1.0) * ${f(L.grain)};
  let n = normalize(flat_ * sqrt(max(1.0 - min(dot(lean, lean), 0.92), 0.0)) + grid.right * lean.x + grid.over * lean.y);
  let isSlate = in.stone == ${code('slate')};
  let broad = gradientNoise3(in.local * 0.11, 763u) + 0.5 * gradientNoise3(in.local * 0.43, 764u);
  let patch_ = gradientNoise3(in.local * 1.7, 765u);
  let own = fract(face.w * 7.31);
  let kind = in.stone * 3u;
  var paint = mix(PAINTS[kind], PAINTS[kind + 1u], smoothstep(0.35, 0.9, own + 0.35 * broad));
  paint = mix(paint, PAINTS[kind + 2u], smoothstep(0.55, 1.0, fract(face.w * 3.77) + 0.25 * patch_) * 0.75);
  paint *= (0.78 + 0.44 * face.w) * (1.0 + 0.16 * broad) * (0.7 + 0.42 * grain.z);
  let joint = 1.0 - smoothstep(0.1, 0.42, face.z);
  paint = mix(paint, ${vec3([...P.mortar])}, select(joint * 0.7, 0.0, isSlate));
  let steep = 1.0 - smoothstep(0.35, 0.75, abs(dot(flat_, up)));
  let isInside = in.tower > 0u;
  let outdoors = select(1.0, 0.25, isInside);
  let height = in.local.y;
  let runs = smoothstep(0.02, 0.5, gradientNoise3(vec3f(in.local.x * 1.15, height * 0.055, in.local.z * 1.15), 766u) + 0.25 * patch_) * steep * outdoors;
  paint = mix(paint, ${vec3([...P.streak])}, 0.4 * runs);
  let damp = smoothstep(${f(L.dampBelow[0])}, ${f(L.dampBelow[1])}, height);
  let shelf = smoothstep(0.5, 0.95, dot(flat_, up));
  let settled = clamp(joint * (0.35 + 0.65 * damp) + shelf * 0.25 + damp * 0.5 + 0.6 * broad - 0.1, 0.0, 1.0) * outdoors * select(1.0, 0.55, in.stone == ${code('paving')});
  let moss = smoothstep(0.32, 0.72, settled * (0.55 + growth) + 0.22 * patch_);
  paint = mix(paint, ${vec3([...P.moss])} * (0.7 + 0.8 * grain.z), moss * 0.85);
  let lichen = smoothstep(0.3, 0.75, growth + 0.35 * patch_ + 0.2 * shelf - 0.35 * damp) * (1.0 - moss) * outdoors * in.on.z * (1.0 - 0.6 * joint);
  paint = mix(paint, mix(${vec3([...P.lichen[0]])}, ${vec3([...P.lichen[1]])}, smoothstep(0.3, 0.6, patch_ + 0.4 * broad)), lichen * select(select(0.42, 0.25, isSlate), 0.22, in.stone == ${code('paving')}));
  let wet = clamp(0.65 * runs + 0.5 * damp + select(0.0, 0.45, isSlate) + select(0.0, 0.2, in.stone == ${code('paving')}), 0.0, 1.0) * (1.0 - moss) * (1.0 - 0.7 * lichen);
  paint *= 1.0 - 0.25 * wet;
  let rough = mix(${f(L.rough.dry)}, ${f(L.rough.wet)}, wet * (0.4 + 0.6 * smoothstep(0.35, 0.8, grain.z)));
  let crevice = mix(1.0 - ${f(L.joints)}, 1.0, smoothstep(0.02, 0.6, face.z)) * (0.75 + 0.25 * smoothstep(0.2, 0.7, grain.z));
  let light = lightReaching(in.world, n, flat_, in.tower, in.on.z);
  let toSun = vec3f(dot(sun, grid.right), dot(sun, grid.over), dot(sun, flat_));
  let shade = faceShade(spot, dx, dy, toSun, layer, face.z, deep * close);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * light.sun * shade * smoothstep(-0.06, 0.12, dot(flat_, sun));
  let bounced = groundLight(n, up, sun, sunLightAt(in.world, sun, frame.sun.w)) * select(1.0, ${f(L.insideBounce)}, isInside);
  let sky = skyFacing(n, up, sun) * select(0.62 + 0.38 * dot(n, up), 1.0, isInside) * light.sky;
  let felt = 1.0 + ${f(L.shadeRelief)} * dot(n - flat_, normalize(up + 0.8 * sun));
  let mirrored = reflect(-view, n);
  let glaze = (0.04 + 0.5 * pow(max(1.0 - dot(n, view), 0.0), 5.0)) * (1.0 - rough);
  var lit = paint * (sunLight * max(dot(n, sun), 0.0) + (sky + bounced * (0.4 + 0.6 * in.on.z)) * crevice * max(felt, 0.2));
  lit += sunLight * gleamOf(Material(rough, 0.04), n, view, sun) * ${f(L.gloss * 3)} * crevice;
  lit += skyAmbient(mirrored, sun) * glaze * light.sky * crevice;
  lit += paint * vec3f(moonlight(n, up, light, isInside)) * crevice;
  if (isInside) {
    let ward = in.tower - 1u;
    lit += paint * lampsWithin(wardLocal(ward, in.world), spanWay(n), wardTall(ward), frame.camera.w) * lampsKindled(dot(up, sun)) * crevice;
  }
  return vec4f(lit, 1.0);
}
`;
