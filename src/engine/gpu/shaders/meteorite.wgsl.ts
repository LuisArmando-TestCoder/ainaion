/** @central The meteorites of the strand. The vertex stage finds each rock from its number alone: its family, its orbit, its size, its tumble and its lumpy, cratered shape, and never lets it shrink below a pixel but thins its cover instead. The fragment stage lights bare rock with ice in its hollows, with no air to soften the shadow side. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { GONE_WORDS, METEORITE_COUNT, METEORITES as M, MOST_SHARDS, STRAND_WGSL } from '../../world/meteorites.ts';
import { SATURN_WGSL } from '../../world/saturn.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { IN_PICTURE_WGSL } from './in-picture.wgsl.ts';
import { PIXEL_ANGLE_WGSL } from '../../techniques/index.ts';
import { spaceLightWgsl } from './space-light.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export function meteoriteWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${SATURN_WGSL}
${STRAND_WGSL}
${spaceLightWgsl()}
${PIXEL_ANGLE_WGSL}
${IN_PICTURE_WGSL}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;
struct Struck {
  gone: array<u32, ${GONE_WORDS}>,
  shards: array<vec4f, ${MOST_SHARDS}>,
}
@group(1) @binding(1) var<storage, read> struck: Struck;

struct RockOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) local: vec3f,
  @location(3) @interpolate(flat) turn: vec4f,
  @location(4) @interpolate(flat) cover: f32,
  @location(5) @interpolate(flat) salt: f32,
}

fn chances(number: u32, salt: u32) -> vec4f {
  let one = hash3(vec3i(i32(number), 17, 5), salt);
  let two = hash3(vec3i(i32(number), 31, 9), salt + 1u);
  return vec4f(f32(one & 0xffffu), f32(one >> 16u), f32(two & 0xffffu), f32(two >> 16u)) / 65535.0;
}

fn rockShape(way: vec3f, salt: f32) -> f32 {
  let at = way * 1.15 + vec3f(salt * 91.7, salt * 37.1, salt * 53.3);
  let lumps = gradientNoise3(at, 301u) + 0.45 * gradientNoise3(at * 2.3, 302u);
  let bitten = smoothstep(0.12, 0.42, gradientNoise3(at * 1.9 + vec3f(5.0), 303u));
  return 1.0 + ${f(M.rough)} * lumps - 0.2 * bitten;
}

fn spun(v: vec3f, axis: vec3f, angle: f32) -> vec3f {
  return v * cos(angle) + cross(axis, v) * sin(angle) + axis * dot(axis, v) * (1.0 - cos(angle));
}

@vertex
fn rockVertex(@location(0) way: vec3f, @builtin(instance_index) number: u32) -> RockOut {
  let isShard = number >= ${METEORITE_COUNT}u;
  if (!isShard && ((struck.gone[number / 32u] >> (number % 32u)) & 1u) == 1u) {
    return RockOut();
  }
  let shard = struck.shards[select(0u, number - ${METEORITE_COUNT}u, isShard)];
  let own = chances(number, 311u);
  let build = chances(number, 313u);
  let family = chances(number / ${M.familyOf}u, 315u);
  let isBoulder = number < ${M.boulders}u;
  let offset = (family.x * 2.0 - 1.0) * ${f(M.halfWidthMetres - M.familySpreadMetres)};
  let apart = (vec3f(own.xy, build.x) - 0.5) * ${f(M.familySpreadMetres * 2)};
  let seconds = frame.camera.w;
  let along = alongAt(offset, (family.y * 2.0 - 1.0) * ${f(M.reachMetres)} + apart.y * 3.0, seconds);
  let height = (family.z + family.w - 1.0) * ${f(M.thickMetres)} + apart.z * 0.3;
  let centre = select(strandPlace(offset + apart.x, along, height), shard.xyz, isShard);
  let range = select(vec2f(${f(M.stoneMetres[0])}, ${f(M.stoneMetres[1])}), vec2f(${f(M.boulderMetres[0])}, ${f(M.boulderMetres[1])}), isBoulder);
  let trueSize = select(mix(range.x, range.y, pow(max(own.z, 0.0), ${f(M.smallShare)})), shard.w, isShard);
  let away = distance(centre, frame.camera.xyz);
  let least = away * pixelAngle() * ${f(M.leastPixels)};
  let size = max(trueSize, least);
  if (!inPicture(centre, size * 2.5)) {
    return RockOut();
  }
  let ends = select(smoothstep(${f(M.reachMetres)}, ${f(M.reachMetres * 0.9)}, abs(along)), 1.0, isShard);
  let stretch = vec3f(1.0, mix(0.6, 1.0, build.y), mix(0.7, 1.45, build.z));
  let axis = normalize(build.wzy - 0.5 + vec3f(1e-3));
  let angle = seconds * select(1.0, 14.0, isShard) * ${f(2 * Math.PI)} / mix(${f(M.tumbleSeconds[0])}, ${f(M.tumbleSeconds[1])}, own.w) + own.w * 40.0;
  let side = normalize(cross(way, select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(way.y) > 0.9)));
  let other = cross(way, side);
  let at = way * rockShape(way, own.z) * stretch;
  let bySide = normalize(way + side * 0.12);
  let byOther = normalize(way + other * 0.12);
  let normal = normalize(cross(bySide * rockShape(bySide, own.z) * stretch - at, byOther * rockShape(byOther, own.z) * stretch - at));
  let world = centre + spun(at, axis, angle) * size * ends;
  var out: RockOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.world = world;
  out.normal = spun(normal, axis, angle);
  out.local = at;
  out.turn = vec4f(axis, angle);
  let thinned = trueSize / size;
  out.cover = thinned * thinned;
  out.salt = own.z + build.w;
  return out;
}

@fragment
fn rockFragment(in: RockOut) -> @location(0) vec4f {
  let grainAt = in.local * 5.0 + vec3f(in.salt * 19.0);
  let fine = 1.0 - smoothstep(0.1, 0.6, length(fwidth(grainAt)));
  if (cutAway(in.world) || textureLoad(sceneDepth, vec2i(in.clip.xy), 0) > in.clip.z) {
    discard;
    return vec4f(0.0);
  }
  let grain = vec3f(gradientNoise3(grainAt, 305u), gradientNoise3(grainAt + 7.0, 306u), gradientNoise3(grainAt + 13.0, 307u));
  let n = normalize(in.normal + 0.55 * fine * spun(grain, in.turn.xyz, in.turn.w));
  let hollow = smoothstep(1.12, 0.78, length(in.local)) * 0.6 + 0.5 * grain.x * fine;
  let rock = mix(${vec3(M.dust)}, ${vec3(M.ice)}, clamp(0.25 + 0.5 * fract(in.salt * 7.0) + hollow * 0.6, 0.0, 1.0));
  let light = spaceLightAt(in.world);
  let sunward = smoothstep(-0.03, 0.12, dot(n, frame.sun.xyz)) * max(dot(n, frame.sun.xyz), 0.0);
  let lit = rock * (light.sun * sunward * 0.9 + light.saturn * towardLight(n, TO_SATURN) * 1.6 + light.hole * towardLight(n, SPACE_TO_HOLE) * 0.35 + STARLIGHT);
  return vec4f(lit, 1.0) * in.cover;
}
`;
}
