/** @central The lip of rock around the way into the caves, under the open sky. It is painted by the same beds as the mountain it stands in and takes the world's own light, and deeper in its throat that light dies away and the glow of the first moss takes over, in the same stone and by the same rules as the caves behind it. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { CAVE_MESH } from '../../mesh/cave/cave-mesh.ts';
import { CHAMBERS } from '../../world/cave/cave-look.ts';
import { CAVE_INK_WGSL, CAVE_LIGHT } from './cave-common.wgsl.ts';
import { CAVE_ROCK_LOOK, CAVE_STONE_WGSL } from './cave-rock.wgsl.ts';
import { linearOf } from '../../world/colour.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { CANYON_STONE_WGSL, ROCK_LOOK, ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { SCATTER_HELPERS_WGSL } from './scatter-helpers.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const MOUTH_LOOK = { grain: 0.35 } as const;

const paint = (hex: string): string => vec3(linearOf(hex));

export function caveMouthWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${ROCK_PLACEMENT_WGSL}
${SCATTER_HELPERS_WGSL}
${CANYON_STONE_WGSL}
@group(1) @binding(0) var<storage, read> mouths: array<RockInstance>;
@group(1) @binding(1) var grain: texture_3d<f32>;
@group(1) @binding(2) var grainSampler: sampler;

const FIRST_INKS = array<vec3f, 3>(${CHAMBERS[0]!.inks.map(paint).join(', ')});

fn paintOf(depth: f32, row: u32) -> vec3f {
  return FIRST_INKS[row];
}
${CAVE_INK_WGSL}
${CAVE_STONE_WGSL}
struct MouthOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) light: vec4f,
  @location(4) dress: vec4f,
  @location(5) toLight: vec3f,
}

@vertex
fn mouthVertex(@location(0) at: vec3f, @location(1) normal: vec4f, @location(2) light: vec4f, @location(3) dress: vec4f, @location(4) toLight: vec4f) -> MouthOut {
  let mouth = mouths[0];
  let world = mouth.foot.xyz + rockTurned(mouth, at);
  return MouthOut(frame.viewProjection * vec4f(world, 1.0), world, rockTurned(mouth, normal.xyz), at, light, vec4f(dress.xyz, normal.w * 0.5 + 0.5), rockTurned(mouth, toLight.xyz));
}

@fragment
fn mouthFragment(in: MouthOut) -> @location(0) vec4f {
  let away = distance(frame.camera.xyz, in.world);
  let near = 1.0 - smoothstep(14.0, 60.0, away);
  if (cutAway(in.world + frame.clip.xyz * ${f(CAVE_ROCK_LOOK.runsOn)})) {
    discard;
    return vec4f(0.0);
  }
  let smoothed = normalize(in.normal);
  let up = normalize(in.world);
  let deep = in.dress.x;
  let close = 1.0 - smoothstep(${f(CAVE_ROCK_LOOK.detailUntil * 0.3)}, ${f(CAVE_ROCK_LOOK.detailUntil)}, away);
  let canyon = canyonStone(in.world, in.local, length(in.world) - PLANET_RADIUS - terrainHeight(up), up, smoothed, near);
  let inner = roughAt(in.local, close);
  let e = ${f(CAVE_ROCK_LOOK.step)} * (1.0 + away * 0.12);
  let steps = array<vec3f, 3>(vec3f(e, 0.0, 0.0), vec3f(0.0, e, 0.0), vec3f(0.0, 0.0, e));
  var slope = vec3f(0.0);
  for (var axis = 0; axis < 3; axis++) {
    let there = in.local + steps[axis];
    slope[axis] = (roughAt(there, close) - inner) * max(deep, ${f(MOUTH_LOOK.grain)}) * ${f(CAVE_ROCK_LOOK.relief * 0.1)} / e;
  }
  let turnedSlope = rockTurned(mouths[0], slope);
  let bulged = rockBulge(in.world, smoothed, canyon.relief * ${f(ROCK_LOOK.relief)} * near * (1.0 - deep));
  let n = normalize(bulged + turnedSlope - smoothed * dot(turnedSlope, smoothed));
  let day = in.light.a * in.light.a;
  let stone = canyon.paint * (0.86 + 0.14 * smoothstep(-0.6, 0.4, canyon.relief));
  let own = stoneAt(in.local, inner, away);
  let baked = intoDark(in.light.rgb * in.light.rgb * ${f(CAVE_MESH.lightScale * CAVE_LIGHT.gain)}, 0.0);
  let toLight = normalize(in.toLight + vec3f(1e-4));
  let turned = (0.22 + max(dot(n, toLight), 0.0)) / (0.22 + max(dot(smoothed, toLight), 0.0));
  let ambient = mix(paintOf(0.0, 1u), vec3f(0.5), 0.3) * ${f(CAVE_LIGHT.ambient)};
  let brightest = max(max(baked.r, baked.g), max(baked.b, 1e-4));
  let patchOfMoss = smoothstep(${f(CAVE_ROCK_LOOK.mossFrom)}, ${f(CAVE_ROCK_LOOK.mossTo)}, in.dress.y + (inner - 0.72) * ${f(CAVE_ROCK_LOOK.mossRagged)}) * step(0.02, in.dress.y);
  let localN = vec3f(dot(n, rockTurned(mouths[0], vec3f(1.0, 0.0, 0.0))), dot(n, up), dot(n, rockTurned(mouths[0], vec3f(0.0, 0.0, 1.0))));
  let under = own * skyFacing(up, up, frame.sun.xyz) * dayFacing(localN) * in.dress.w * ${f(CAVE_ROCK_LOOK.byDay * 0.6)};
  var color = mix(litSurface(in.world, n, stone, mix(1.0, in.dress.w, 0.75)), under, deep) * day;
  color += inkedLight(own * (baked * turned * (0.35 + 0.65 * in.dress.w) + ambient) * 2.6, 0.0, 0.0) * step(0.001, 1.0 - day);
  color = mix(color, baked / brightest * ${f(CAVE_ROCK_LOOK.mossGain)} * 0.8, patchOfMoss);
  return vec4f(color, 1.0);
}
`;
}
