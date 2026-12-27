/** @central How stairs, stupas, flags and fences on the mountains are painted: carved stone with worn grit, lime plaster with rain streaks below the roofs, wood grown old and grey (old-wood.wgsl.ts), gold that catches the sun, and cloth that moves in the wind and lets light through. WORK_LOOK holds the strengths. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { WORK_MATTERS } from '../../mesh/work-shapes.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f } from './wgsl-values.ts';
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
  grit: 0.2,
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

struct WorkOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) local: vec3f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) @interpolate(flat) along: vec3f,
  @location(6) facing: vec3f,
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
  let world = work.foot.xyz + rockTurned(work, local * work.foot.w);
  return WorkOut(frame.viewProjection * vec4f(world, 1.0), world, rockTurned(work, normal), paint.rgb, at + vec3f(work.ahead.w * 40.0, 0.0, 0.0), made, alongOf(paint.w), normal);
}

@fragment
fn workFragment(in: WorkOut) -> @location(0) vec4f {
  let pixel = Pixel(dpdx(in.local), dpdy(in.local));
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
    let grit = gradientNoise3(in.local * 4.2, 321u) + 0.6 * gradientNoise3(in.local * 14.0, 322u) * near;
    albedo *= 1.0 + ${f(WORK_LOOK.grit)} * grit;
  } else if (in.matter == ${matter('plaster')}) {
    let streak = smoothstep(0.0, 0.6, gradientNoise3(in.local * vec3f(3.4, 0.35, 3.4), 323u));
    albedo *= 1.0 - ${f(WORK_LOOK.streaks)} * streak + 0.06 * gradientNoise3(in.local * 6.0, 324u) * near;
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
