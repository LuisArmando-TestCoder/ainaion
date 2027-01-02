/** @central How stairs, stupas, flags and fences on the mountains are painted: laid stone with moss and lichen (mappings/textures/laid-stone.wgsl.ts), lime plaster with rain streaks below the roofs, wood grown old and grey (old-wood.wgsl.ts), gold that catches the sun, and cloth that moves in the wind and lets light through. WORK_LOOK holds the strengths. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WORK_MATTERS } from '../../mesh/work-shapes.ts';
import { laidStoneWgsl } from '../../mappings/textures/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { MASONRY_PAINT } from './masonry.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';
import { WIND, windBend } from '../../world/wind-params.ts';
import { WIND_WGSL } from '../../world/wind.wgsl.ts';
import { WORK_MATERIALS_WGSL } from './work-materials.wgsl.ts';

export const WORK_LOOK = {
  waves: 0.055,
  waveSpeed: 3.1,
  stillest: 0.12,
  goldShine: 0.9,
  goldSharpness: 34,
  goldSky: 0.4,
  clothGlow: 0.45,
  streaks: 0.28,
  stone: { mossy: 0.14, worn: 0.5, pale: 1.1 },
  block: [0.95, 0.46],
  slab: [1.05, 0.72],
  joint: 0.022,
} as const;

const matter = (name: (typeof WORK_MATTERS)[number]): string => `${WORK_MATTERS.indexOf(name)}u`;

export function mountainWorksWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${ROCK_PLACEMENT_WGSL}
${WIND_WGSL}
${WORK_MATERIALS_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@group(1) @binding(1) var grit: texture_3d<f32>;
@group(1) @binding(2) var gritSampler: sampler;
@group(1) @binding(3) var lumps: texture_3d<f32>;
${laidStoneWgsl()}

struct WorkOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) local: vec3f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) @interpolate(flat) along: vec3f,
  @location(6) facing: vec3f,
  @location(7) @interpolate(flat) place: vec4f,
  @location(8) fromFoot: vec3f,
}

fn layingOn(p: vec3f, facing: vec3f) -> vec3f {
  return select(vec3f(p.y, dot(p, facing), p.z * facing.x - p.x * facing.z), p, abs(facing.y) > 0.7);
}

fn masonryAt(p: vec3f, n: vec3f, paint: vec3f, pixel: f32, block: vec2f) -> vec3f {
  let aside = normalize(vec3f(-n.z, 0.0, n.x) + vec3f(1e-4, 0.0, 0.0));
  let isLevel = abs(n.y) > 0.8;
  let wall = select(vec2f(dot(p, aside), p.y), p.xz, isLevel) / block;
  let course = floor(wall.y);
  let shifted = wall.x + 0.5 * course + 0.2 * f32(hash3(vec3i(i32(course), 3, 1), 580u) & 255u) / 255.0;
  let own = f32(hash3(vec3i(i32(floor(shifted)), i32(course), 7), 581u) & 1023u) / 1023.0;
  let inside = vec2f(0.5 - abs(fract(shifted) - 0.5), 0.5 - abs(fract(wall.y) - 0.5)) * block;
  let ragged = 0.012 * gradientNoise3(p * 9.0, 582u);
  let joint = 1.0 - smoothstep(${f(WORK_LOOK.joint * 0.4)}, ${f(WORK_LOOK.joint * 1.6)}, min(inside.x, inside.y) + ragged);
  let stone = stoneAt(p + own * 11.0, n, paint, pixel) * mix(1.0, 0.76 + 0.48 * own, keptAt(block.y, pixel));
  return stone * mix(1.0 - 1.2 * ${f(WORK_LOOK.joint)} / block.y, 1.0 - 0.62 * joint, keptAt(0.09, pixel));
}

@vertex
fn workVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) paint: vec4f, @builtin(instance_index) index: u32) -> WorkOut {
  var work = works[index];
  let made = matterOf(paint.w);
  var local = at;
  if (made == ${matter('cloth')}) {
    let blown = max(${f(WORK_LOOK.stillest)}, windBend(length(windOver(work.foot.xyz + rockTurned(work, at * work.foot.w)))) / ${f(windBend(WIND.breeze))});
    local += normal * blown * sin(frame.camera.w * ${f(WORK_LOOK.waveSpeed)} + dot(at, vec3f(1.9, 2.6, 1.7)) + work.ahead.w * 20.0) * ${f(WORK_LOOK.waves)};
  }
  let fromFoot = rockTurned(work, local * work.foot.w);
  let world = work.foot.xyz + fromFoot;
  return WorkOut(frame.viewProjection * vec4f(world, 1.0), world, rockTurned(work, normal), paint.rgb, at + vec3f(work.ahead.w * 40.0, 0.0, 0.0), made, alongOf(paint.w), normal, work.place, fromFoot);
}

@fragment
fn workFragment(in: WorkOut) -> @location(0) vec4f {
  let pixel = Pixel(dpdx(in.local), dpdy(in.local));
  let acrossFoot = dpdx(in.fromFoot);
  let downFoot = dpdy(in.fromFoot);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let sun = frame.sun.xyz;
  let view = normalize(frame.camera.xyz - in.world);
  let away = distance(frame.camera.xyz, in.world);
  let near = 1.0 - smoothstep(12.0, 45.0, away);
  let facing = normalize(in.normal);
  let isCloth = in.matter == ${matter('cloth')};
  let n = select(facing, -facing, isCloth && dot(facing, view) < 0.0);
  var albedo = in.paint;
  if (in.matter == ${matter('stone')}) {
    let side = normalize(in.facing);
    let facesUp = dot(n, normalize(in.world));
    let lies = Spot(layingOn(in.local, side), layingOn(pixel.right, side), layingOn(pixel.down, side));
    let stone = laidStone(lies, Spot(in.local, pixel.right, pixel.down), false, LaidPaint(albedo * ${f(WORK_LOOK.stone.pale)}, albedo, albedo * 0.45, ${vec3(MASONRY_PAINT.moss)}, ${f(WORK_LOOK.stone.mossy)} * (1.0 - max(in.place.z, 0.0))),
      LaidStance(n, acrossFoot, downFoot, facesUp, 0.0, 1.0, in.place.x, 0.0, in.place.w, ${f(WORK_LOOK.stone.worn)} * max(facesUp, 0.0), 0.0));
    return vec4f(litSurface(in.world, stone.normal, stone.paint, 1.0), 1.0);
  } else if (in.matter == ${matter('plaster')}) {
    let streak = smoothstep(0.0, 0.6, gradientNoise3(in.local * vec3f(3.4, 0.35, 3.4), 323u));
    albedo *= 1.0 - ${f(WORK_LOOK.streaks)} * streak + 0.06 * gradientNoise3(in.local * 6.0, 324u) * near;
  } else if (in.matter == ${matter('brick')}) {
    let wall = masonryAt(in.local, normalize(in.facing), albedo, max(length(pixel.right), length(pixel.down)), vec2f(${f(WORK_LOOK.block[0])}, ${f(WORK_LOOK.block[1])}));
    return vec4f(litSurface(in.world, n, wall, 1.0), 1.0);
  } else if (in.matter == ${matter('paving')}) {
    albedo = masonryAt(in.local.yxz, vec3f(1.0, 0.0, 0.0), albedo, max(length(pixel.right), length(pixel.down)), vec2f(${f(WORK_LOOK.slab[0])}, ${f(WORK_LOOK.slab[1])}));
  } else if (in.matter == ${matter('wood')}) {
    let aged = agedWood(in.local, normalize(in.facing), in.along, albedo, 0.85, 0.0, pixel);
    return vec4f(drySurface(in.world, n, aged.colour, 1.0), 1.0);
  }
  var lit = litSurface(in.world, n, albedo, 1.0);
  if (in.matter == ${matter('gold')}) {
    let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world + n * 0.05, sun, SHADOW_STEPS_NEAR);
    lit += in.paint * (pow(max(dot(n, normalize(sun + view)), 0.0), ${f(WORK_LOOK.goldSharpness)}) * ${f(WORK_LOOK.goldShine)} * sunLight + skyAmbient(reflect(-view, n), sun) * ${f(WORK_LOOK.goldSky)});
  } else if (isCloth) {
    lit += albedo * sunLightAt(in.world, sun, frame.sun.w) * max(-dot(n, sun), 0.0) * ${f(WORK_LOOK.clothGlow)};
  }
  return vec4f(lit, 1.0);
}
`;
}
