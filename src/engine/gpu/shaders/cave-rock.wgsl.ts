/** @central The rock of the caves, painted by the one wall that cave-wall gives. The light was baked when the rock was carved, and near the door it hands over to the patches of moss that grow on through the rift. Where the last hall squares itself the rock turns to clean white plaster in patches, until it is a wall of the gallery. */
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CAVE_ROCK_LOOK, CAVE_WALL_WGSL, MOSS_ROUND_WGSL } from './cave-wall.wgsl.ts';
import { CAVE_MEADOW } from '../../world/cave/cave-turf.ts';
import { CAVE_MESH } from '../../mesh/cave/cave-mesh.ts';
import { MATERIALS_WGSL } from '../../techniques/index.ts';
import { CAVE_SPACE } from '../../world/cave/cave-space.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { turfUnderground } from '../../world/turf-plan.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { LANTERN_ROOM_LIGHT_WGSL } from './lantern-room-light.wgsl.ts';
import { turfGroundWgsl } from './turf-ground.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const L = CAVE_ROCK_LOOK;

export const caveRockWgsl = (plan: PlanetPlan): string => `
${CAVE_COMMON_WGSL}
@group(0) @binding(4) var grainSampler: sampler;
@group(0) @binding(7) var grit: texture_3d<f32>;
@group(0) @binding(8) var lumps: texture_3d<f32>;
${GRADIENT_NOISE_WGSL}${MATERIALS_WGSL}${LANTERN_ROOM_LIGHT_WGSL}

struct RockIn {
  @location(0) at: vec3f,
  @location(1) normal: vec4f,
  @location(2) light: vec4f,
  @location(3) dress: vec4f,
  @location(4) toLight: vec4f,
}

struct RockOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) light: vec4f,
  @location(3) dress: vec4f,
  @location(4) toLight: vec3f,
  @location(5) world: vec3f,
}

${MOSS_ROUND_WGSL}
${CAVE_WALL_WGSL}
@vertex
fn rockVertex(in: RockIn) -> RockOut {
  let world = caveWorld(in.at + in.normal.xyz * wallStands(in.at, normalize(in.normal.xyz), distance(in.at, cave.eye.xyz), in.dress.w));
  return RockOut(frame.viewProjection * vec4f(world, 1.0), in.at, in.normal.xyz, in.light, vec4f(in.dress.xyz, in.normal.w * 0.5 + 0.5), in.toLight.xyz, world);
}

${turfGroundWgsl(turfUnderground(plan, CAVE_SPACE.radius))}
fn overPool(local: vec3f) -> f32 {
  let toPool = local - cave.pool.xyz;
  return toPool.y + 40.0 * smoothstep(cave.pool.w, cave.pool.w + 6.0, length(toPool.xz)) + select(0.0, 40.0, cave.pool.w <= 0.0);
}

@fragment
fn rockFragment(in: RockOut) -> @location(0) vec4f {
  let pixel = pixelOf(dpdx(in.world), dpdy(in.world));
  let metresPerPixel = length(fwidth(in.world));
  let lying = Spot(in.local, dpdx(in.local), dpdy(in.local));
  if (cutAway(in.world + frame.clip.xyz * ${f(L.runsOn)})) {
    discard;
    return vec4f(0.0);
  }
  let away = cave.eye.xyz - in.local;
  let metres = length(away);
  let square = in.dress.z;
  let smoothed = normalize(in.normal);
  let white = smoothstep(0.8, 1.0, square + 0.34 * gritAslant(in.local, 0.16, pixel).w + smoothstep(-7.0, -2.0, in.local.z - cave.gallery.z) * step(0.5, square));
  let depth = in.dress.x * DEEPEST;
  let sownWith = 1.0 - smoothstep(${f(CAVE_MEADOW.thinsFrom)}, ${f(CAVE_MEADOW.goneAt)}, depth);
  var at = caveGroundAt(lying, smoothed, pixel, overPool(in.local), mix(${f(L.mossy[0])}, ${f(L.mossy[1])}, sownWith));
  at.n = normalize(mix(at.n, smoothed, white));
  let open = in.dress.w;
  let own = mix(vec4f(${L.stone.map(f).join(', ')}, 0.0), stoneOf(depth), smoothstep(${f(L.ownFrom)}, ${f(L.ownTo)}, in.local.z));
  var light = WallLight(in.light.rgb * in.light.rgb * ${f(CAVE_MESH.lightScale)}, in.toLight, in.dress.y);
  let sown = sownShare(in.local.z);
  if (sown < 1.0) {
    let grown = mossRound(in.local, smoothed);
    light = WallLight(mix(grown.baked, light.baked, sown), mix(grown.toLight, light.toLight, sown), mix(grown.moss, light.moss, sown));
  }
  let grass = grassShare(smoothed.y, overPool(in.local), sownWith * (1.0 - white));
  light = mossBesideGrass(light, grass);
  let day = in.light.a * in.light.a * cave.day.rgb * dayFacing(at.n);
  let wall = wallLit(at, in.local, smoothed, away / max(metres, 1e-3), depth, own, light, day, open);
  let spill = whiteReach(in.local.z - cave.gallery.z) * smoothstep(0.0, 0.25, square);
  let clean = ${vec3([...L.white])} * (${f(L.whiteLight)} * spill * (0.45 + 0.55 * open) + brightnessOf(wall.baked) * 0.4);
  let color = mix(wall.color + wall.stone * spill * (0.4 + 0.6 * open) * ${f(L.spill)}, clean, white);
  var turf = vec3f(0.0);
  if (grass > 0.0) {
    turf = turfGround(in.world, caveTurned(smoothed), metres, metresPerPixel);
  }
  let roomLit = roomGlow(in.local, at.n, pixel) * mix(wall.stone, turf, grass) * (0.35 + 0.65 * open);
  return vec4f(withMeadow(color, at, wall, depth, day, open, grass, turf) + roomLit, 1.0);
}
`;
