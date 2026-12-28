/** @central The air and water of the caves. One full-screen pass lays the chamber's glow over distance and draws its pool: a dark mirror that shows the lit rock above it, or the whole cave where the water is a film over the floor, and carries a ring for everything that breaks it, a limb or a drop from the roof. Then the light that hangs around every moss patch is added, worked out exactly along each line of sight and stopped by the rock, and last what hangs in the air of the climate, drifting light, spores, embers or snow, which shows only where the light of the moss or of the day reaches it, and the drops on their way down. Only the box of air that is drawn goes with the eye: every mote keeps its own place in the caves, and how far it has fallen is gathered frame by frame, never worked out from the clock, or a step into another climate would sweep them all along. */
import { CAVE_MOSS } from '../../world/cave/cave-life.ts';
import { POOL_SHORE } from '../../world/cave/cave-view.ts';
import { RIPPLE, RIPPLE_SLOTS } from '../../world/ripple-params.ts';
import { SPORE_LIGHT_WGSL, SPORE_PLACE_WGSL } from '../../techniques/index.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CREATURE_PATH_WGSL } from './cave-growth.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { ROOTS_LOOK } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const CAVE_AIR = {
  haloReach: 3.6,
  halo: 0.05,
  haloCore: 0.45,
  creatureHalo: 0.028,
  creatureReach: 1.5,
  motes: 1500,
  moteLight: { patches: 32, reach: 7, softens: 0.7, gain: 0.55, day: 0.5 },
  box: 15,
  tall: 9,
  mirrorSteps: 14,
  mirrorStride: 0.45,
  mirrorGrows: 1.32,
  beingReach: 1.1,
  wide: 2.4,
  doorReach: 9,
} as const;

export const ROOT_MIST = { fades: 24, reach: 90, steps: 8, metres: 52, share: 0.4 } as const;
const ROOT_MIST_COLOUR = ROOTS_LOOK.mist.deep.map((deep, axis) => ROOTS_LOOK.mist.high[axis]! + (deep - ROOTS_LOOK.mist.high[axis]!) * ROOT_MIST.share);

export const MOST_DROPS = 32;
export const WATER_FILM = { gleam: 0.3, falls: 3, bends: 0.55, behind: 20, beingTall: 2.1 } as const;
export const FALLING_DROP = { wide: 0.011, shine: 0.75 } as const;
export const POOL_RINGS = { wide: 0.7, tight: 19, steep: 0.42, fades: 0.75, thins: 0.35, glint: 0.38 } as const;

export const CAVE_AIR_WGSL = `
${CAVE_COMMON_WGSL}
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
@group(1) @binding(2) var sceneSampler: sampler;
@group(1) @binding(3) var mirror: texture_2d<f32>;
struct PoolRing {
  place: vec4f,
  force: vec4f,
}
@group(0) @binding(5) var<uniform> ripples: array<PoolRing, ${RIPPLE_SLOTS}>;
@group(0) @binding(6) var<uniform> falling: array<vec4f, ${MOST_DROPS}>;
${SCREEN_WGSL}

fn metresTo(pixel: vec2i, direction: vec3f, ndc: vec2f) -> f32 {
  let depth = textureLoad(sceneDepth, pixel, 0);
  if (depth <= 0.0) {
    return 1000.0;
  }
  return dot(unproject(ndc, depth) - frame.camera.xyz, direction);
}

fn onScreen(world: vec3f) -> vec3f {
  let clip = frame.viewProjection * vec4f(world, 1.0);
  return vec3f(clip.xy / max(clip.w, 1e-4) * vec2f(0.5, -0.5) + 0.5, clip.w);
}

fn metresToWater(direction: vec3f) -> f32 {
  let over = cave.eye.y - cave.pool.y;
  let level = cave.up.w + cave.pool.y;
  let falls = -dot(frame.camera.xyz, direction);
  let far = over * (2.0 * level + over);
  let left = falls * falls - far;
  if (over <= 0.0 || falls <= 0.0 || left <= 0.0) {
    return -1.0;
  }
  return far / (falls + sqrt(left));
}

fn breathOf(p: vec2f, seconds: f32) -> vec2f {
  var slope = vec2f(0.0);
  slope += cos(dot(p, vec2f(1.7, 2.3)) + seconds * 0.9) * vec2f(1.7, 2.3) * 0.004;
  slope += cos(dot(p, vec2f(-3.1, 1.3)) + seconds * 1.3) * vec2f(-3.1, 1.3) * 0.003;
  slope += cos(dot(p, vec2f(2.2, -4.7)) - seconds * 1.7) * vec2f(2.2, -4.7) * 0.0016;
  return slope;
}

fn ringsAt(p: vec2f) -> vec2f {
  var slope = vec2f(0.0);
  for (var index = 0u; index < min(u32(frame.screen.w), ${RIPPLE_SLOTS}u); index++) {
    let ring = ripples[index];
    if (ring.force.z > 0.5) {
      continue;
    }
    let at = caveLocal(ring.place.xyz);
    let away = p - at.xz;
    let reach = length(away);
    let front = ring.place.w * ${f(RIPPLE.metresPerSecond)};
    let off = reach - front;
    if (abs(at.y - cave.pool.y) > 1.5 || abs(off) > ${f(POOL_RINGS.wide)}) {
      continue;
    }
    let fades = exp(-ring.place.w * ${f(POOL_RINGS.fades)}) * smoothstep(0.0, 0.08, ring.place.w) / (1.0 + front * ${f(POOL_RINGS.thins)});
    let band = 1.0 - off * off * ${f(1 / POOL_RINGS.wide ** 2)};
    slope += away / max(reach, 0.05) * cos(off * ${f(POOL_RINGS.tight)}) * band * band * ring.force.x * fades * ${f(POOL_RINGS.steep)};
  }
  return slope;
}

fn mirrored(origin: vec3f, way: vec3f) -> vec4f {
  var travelled = ${f(CAVE_AIR.mirrorStride)};
  var stride = ${f(CAVE_AIR.mirrorStride)};
  let size = vec2f(textureDimensions(sceneDepth));
  for (var i = 0; i < ${CAVE_AIR.mirrorSteps}; i++) {
    let seen = onScreen(origin + way * travelled);
    if (seen.z <= 0.05 || any(seen.xy < vec2f(0.0)) || any(seen.xy > vec2f(1.0))) {
      break;
    }
    let depth = textureLoad(sceneDepth, vec2i(seen.xy * size), 0);
    let there = unproject(seen.xy * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), max(depth, 1e-6));
    let behind = distance(frame.camera.xyz, origin + way * travelled) - distance(frame.camera.xyz, there);
    if (behind > 0.0 && behind < stride * 2.4) {
      let fade = smoothstep(0.0, 0.12, min(min(seen.x, 1.0 - seen.x), min(seen.y, 1.0 - seen.y)));
      return vec4f(textureSampleLevel(sceneColor, sceneSampler, seen.xy, 0.0).rgb, fade);
    }
    travelled += stride;
    stride *= ${f(CAVE_AIR.mirrorGrows)};
  }
  return vec4f(0.0);
}

fn filmMirror(uv: vec2f, slope: vec2f, origin: vec3f, way: vec3f, reach: f32) -> vec3f {
  let bent = clamp(uv + vec2f(slope.x, -abs(slope.y)) * ${f(WATER_FILM.bends)} / (1.0 + reach * 0.12), vec2f(0.001), vec2f(0.999));
  let above = hazeOver(textureSampleLevel(mirror, sceneSampler, bent, 0.0).rgb, ${f(WATER_FILM.behind)});
  let toBeing = cave.being.xz - origin.xz;
  let facing = normalize(cave.being.xz - cave.eye.xz + vec2f(1e-4, 0.0));
  let along = dot(toBeing, facing) / max(dot(way.xz, facing), 1e-3);
  let there = origin + way * along;
  if (along < 0.0 || there.y > cave.being.y + ${f(WATER_FILM.beingTall)} || distance(there.xz, cave.being.xz) > ${f(CAVE_AIR.beingReach)}) {
    return above;
  }
  let place = onScreen(caveWorld(there));
  if (any(place.xy < vec2f(0.0)) || any(place.xy > vec2f(1.0))) {
    return above;
  }
  let found = textureLoad(sceneDepth, vec2i(place.xy * vec2f(textureDimensions(sceneDepth))), 0);
  let met = caveLocal(unproject(place.xy * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), max(found, 1e-6)));
  let isBeing = length(met.xz - cave.being.xz) < ${f(CAVE_AIR.beingReach)} && met.y > cave.pool.y;
  return select(above, textureSampleLevel(sceneColor, sceneSampler, place.xy, 0.0).rgb, isBeing);
}

fn rootMistOver(color: vec3f, direction: vec3f, start: f32, reach: f32) -> vec3f {
  if (cave.eye.z > ${f(ROOT_MIST.fades * 4)}) {
    return color;
  }
  let long = clamp(reach - start, 0.0, ${f(ROOT_MIST.reach)});
  var thick = 0.0;
  for (var step = 0; step < ${ROOT_MIST.steps}; step++) {
    let spot = caveLocal(frame.camera.xyz + direction * (start + long * (f32(step) + 0.5) / ${f(ROOT_MIST.steps)}));
    thick += exp(-dot(spot, spot) / ${f(ROOT_MIST.fades ** 2)});
  }
  let share = 1.0 - exp(-thick * long / ${f(ROOT_MIST.steps * ROOT_MIST.metres)});
  return mix(color, ${vec3(ROOT_MIST_COLOUR)} * cave.day.w, share);
}

fn airOver(color: vec3f, direction: vec3f, start: f32, reach: f32) -> vec3f {
  return rootMistOver(hazeOver(color, max(reach - start, 0.0)), direction, start, reach);
}

@fragment
fn airFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let direction = normalize(unproject(ndc, 0.5) - frame.camera.xyz);
  let scene = textureLoad(sceneColor, vec2i(at.xy), 0);
  let metres = metresTo(vec2i(at.xy), direction, ndc);
  var color = scene.rgb;
  var mark = scene.a;
  var reach = metres;
  let toWater = select(-1.0, metresToWater(direction), cave.pool.w > 0.0);
  if (toWater > 0.0) {
    let wet = frame.camera.xyz + direction * toWater;
    let spot = caveLocal(wet);
    let up = normalize(wet);
    let right = normalize(cave.across.xyz - up * dot(cave.across.xyz, up));
    let ahead = normalize(cave.inward.xyz - up * dot(cave.inward.xyz, up));
    let local = vec3f(dot(direction, right), dot(direction, up), dot(direction, ahead));
    let spread = distance(spot.xz, cave.pool.xz);
    if (toWater < metres && spread < cave.pool.w * ${f(POOL_SHORE)}) {
      let rings = ringsAt(spot.xz) * exp(-toWater * 0.03);
      let slope = rings + breathOf(spot.xz, frame.camera.w) * exp(-toWater * 0.03);
      let lit = max(dot(rings, normalize(local.xz + vec2f(1e-5, 0.0))), 0.0);
      let n = normalize(vec3f(-slope.x, 1.0, -slope.y));
      let deep = metres - toWater;
      let bentUv = clamp(uv + slope * 0.35 * min(deep, 1.0) / (1.0 + toWater * 0.2), vec2f(0.001), vec2f(0.999));
      let below = textureSampleLevel(sceneColor, sceneSampler, bentUv, 0.0);
      let tinted = below.rgb * exp(-deep * vec3f(0.9, 0.45, 0.38)) + caveNeon(cave.inward.w) * 0.035 * (1.0 - exp(-deep * 0.8));
      let bounced = reflect(local, n);
      let way = vec3f(bounced.x, max(bounced.y, 0.02), bounced.z);
      let glow = caveInk(cave.inward.w, 0.3 + 0.12 * way.y) * 0.55;
      let isFilm = cave.film.x > 0.5;
      var seen: vec3f;
      if (isFilm) {
        seen = filmMirror(uv, slope, spot, way, toWater);
      } else {
        let above = mirrored(wet, right * way.x + up * way.y + ahead * way.z);
        seen = mix(glow, above.rgb, above.a);
      }
      let gleam = select(0.05, ${f(WATER_FILM.gleam)}, isFilm);
      let fresnel = gleam + (1.0 - gleam) * pow(1.0 - clamp(dot(-local, n), 0.0, 1.0), select(5.0, ${f(WATER_FILM.falls)}, isFilm));
      color = mix(tinted, seen, fresnel) + mix(caveNeon(cave.inward.w), vec3f(0.8), 0.2) * lit / (lit + 0.25) * ${f(POOL_RINGS.glint)};
      mark = max(mark, smoothstep(0.02, 0.25, deep));
      reach = toWater;
    }
  }
  if (mark < 0.5) {
    return vec4f(color, mark);
  }
  let start = entryMetres(frame.camera.xyz, direction);
  return vec4f(airOver(color, direction, start, reach), mark);
}

@fragment
fn openingFragment(@builtin(position) at: vec4f) -> @location(0) vec4f {
  let uv = at.xy / frame.screen.xy;
  let direction = normalize(unproject(vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0), 0.5) - frame.camera.xyz);
  let metres = -dot(frame.camera.xyz, cave.inward.xyz) / dot(direction, cave.inward.xyz);
  let met = caveLocal(frame.camera.xyz + direction * metres);
  if (textureLoad(sceneColor, vec2i(at.xy), 0).r >= 0.0 || metres <= 0.0 || length(met) > ${f(CAVE_AIR.doorReach)}) {
    discard;
    return vec4f(0.0);
  }
  let start = entryMetres(frame.camera.xyz, direction);
  let gathered = airOver(vec3f(0.0), direction, start, metres);
  let passes = airOver(vec3f(1.0), direction, start, metres) - gathered;
  return vec4f(gathered, 1.0 - passes.g);
}

struct TorchRow {
  at: vec4f,
  colour: vec4f,
}
${CREATURE_PATH_WGSL}
@group(2) @binding(0) var<storage, read> torches: array<TorchRow>;
@group(2) @binding(1) var<storage, read> creatures: array<CreatureRow>;
@group(2) @binding(2) var<storage, read> newtJoints: array<vec4f>;

struct HaloOut {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) centre: vec3f,
  @location(1) @interpolate(flat) light: vec4f,
}

fn haloQuad(vertex: u32, local: vec3f, reach: f32, light: vec3f) -> HaloOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let world = caveWorld(local);
  let away = distance(world, frame.camera.xyz);
  let facing = normalize(frame.camera.xyz - world);
  let right = normalize(cross(cave.up.xyz, facing));
  let over = cross(facing, right);
  let wide = reach * 1.05 * max(1.0, away / sqrt(max(away * away - reach * reach, 0.05 * away * away)));
  let corner = corners[vertex];
  var out: HaloOut;
  out.clip = frame.viewProjection * vec4f(world + (right * corner.x + over * corner.y) * wide, 1.0);
  if (away < reach * 1.3) {
    out.clip = vec4f(corner, 0.0, 1.0);
  }
  out.centre = world;
  out.light = vec4f(light, reach);
  return out;
}

@vertex
fn mossHaloVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> HaloOut {
  let torch = torches[index];
  let breath = 1.0 + 0.16 * sin(frame.camera.w * 0.9 + torch.at.x * 0.35 + torch.at.z * 0.27);
  return haloQuad(vertex, torch.at.xyz, ${f(CAVE_AIR.haloReach)}, torch.colour.rgb * torch.at.w * breath * ${f(CAVE_AIR.halo / CAVE_MOSS.power)});
}

@vertex
fn creatureHaloVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> HaloOut {
  let row = creatures[index];
  return haloQuad(vertex, creatureAt(row, frame.camera.w), ${f(CAVE_AIR.creatureReach)}, caveNeon(row.habit.w) * ${f(CAVE_AIR.creatureHalo)} * (0.4 + row.home.w));
}

@fragment
fn haloFragment(in: HaloOut) -> @location(0) vec4f {
  let uv = in.clip.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let direction = normalize(unproject(ndc, 0.5) - frame.camera.xyz);
  let metres = metresTo(vec2i(in.clip.xy), direction, ndc);
  let toward = in.centre - frame.camera.xyz;
  let along = dot(toward, direction);
  let reach = in.light.w;
  let aside = dot(toward, toward) - along * along;
  let half = sqrt(max(reach * reach - aside, 0.0));
  let origin = max(along - half, entryMetres(frame.camera.xyz, direction));
  let until = min(along + half, metres);
  if (until <= origin || cutAway(in.centre)) {
    discard;
    return vec4f(0.0);
  }
  let h = sqrt(max(aside, 0.0) + ${f(CAVE_AIR.haloCore ** 2)});
  let gathered = (atan((until - along) / h) - atan((origin - along) / h)) / h;
  let edge = 1.0 - clamp(aside / (reach * reach), 0.0, 1.0);
  let nearness = smoothstep(0.4, 1.6, length(toward) / reach);
  let veil = nearness * exp(-max(along, 0.0) / cave.air.z);
  return vec4f(in.light.rgb * gathered * edge * edge * veil * (1.0 - cave.eye.w), 0.0);
}

@group(0) @binding(7) var<uniform> patches: array<vec4f, ${CAVE_AIR.moteLight.patches * 2}>;

fn lightInAir(local: vec3f) -> vec3f {
  var light = cave.day.rgb * ${f(CAVE_AIR.moteLight.day)} * exp(-dot(local, local) / ${f(ROOT_MIST.fades ** 2)});
  for (var which = 0; which < ${CAVE_AIR.moteLight.patches}; which++) {
    let place = patches[which * 2];
    let apart = place.xyz - local;
    let square = dot(apart, apart);
    let fades = max(1.0 - square * ${f(1 / CAVE_AIR.moteLight.reach ** 2)}, 0.0);
    light += patches[which * 2 + 1].rgb * place.w * fades * fades / (${f(CAVE_AIR.moteLight.softens)} + square);
  }
  return light;
}

struct MoteOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec4f,
}

${SPORE_PLACE_WGSL}
${SPORE_LIGHT_WGSL}
@vertex
fn moteVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> MoteOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let corner = corners[vertex];
  let seconds = frame.camera.w;
  let own = sporeOwn(index);
  let wide = select(1.0, ${f(CAVE_AIR.wide)}, index >= ${CAVE_AIR.motes}u);
  let start = sporeFromEye(own, cave.eye.xyz / wide, cave.fall.x / wide, cave.fall.y / wide, seconds, vec3f(${f(CAVE_AIR.box)}, ${f(CAVE_AIR.tall)}, ${f(CAVE_AIR.box)})) * wide;
  let local = cave.eye.xyz + start;
  let world = caveWorld(local);
  let away = distance(world, frame.camera.xyz);
  let facing = (frame.camera.xyz - world) / max(away, 1e-3);
  let right = normalize(cross(cave.up.xyz, facing));
  let size = max(cave.fall.w * (0.6 + 0.8 * own.z) * sqrt(wide), away / frame.screen.y * 0.9);
  let tall = size * cave.fall.z;
  let over = select(cross(facing, right), cave.up.xyz, cave.fall.z > 1.2);
  let shown = smoothstep(0.5, 1.4, away) * (1.0 - smoothstep(${f(CAVE_AIR.box * 0.3)}, ${f(CAVE_AIR.box * 0.5)}, away / wide)) * (1.0 - smoothstep(${f(CAVE_AIR.tall * 0.4)}, ${f(CAVE_AIR.tall * 0.5)}, abs(start.y) / wide)) * (1.0 - cave.eye.w) * sporeTwinkle(own, seconds) * select(1.0, 0.0, cutAway(world));
  var out: MoteOut;
  out.clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world + right * corner.x * size + over * corner.y * tall, 1.0), shown > 0.0 && f32(index) < cave.air.x * ${f(CAVE_AIR.motes)});
  out.spot = corner;
  out.light = vec4f(select(vec3f(0.0), sporeLit(lightInAir(local)), shown > 0.0) * cave.air.y * ${f(CAVE_AIR.moteLight.gain)} * shown, away);
  return out;
}

@vertex
fn dropVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> MoteOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let corner = corners[vertex];
  let drop = falling[index];
  let centre = caveWorld(drop.xyz);
  let away = distance(centre, frame.camera.xyz);
  let right = normalize(cross(cave.up.xyz, (frame.camera.xyz - centre) / max(away, 1e-3)));
  let swollen = clamp(1.0 + drop.w, 0.0, 1.0);
  let size = max(${f(FALLING_DROP.wide)} * swollen, away / frame.screen.y * 1.1);
  let tall = max(size, max(drop.w - 1.0, 0.0) * 0.5);
  var out: MoteOut;
  out.clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(centre + right * corner.x * size + cave.up.xyz * (corner.y + 1.0) * tall, 1.0), !cutAway(centre));
  out.spot = corner;
  out.light = vec4f(mix(caveNeon(cave.inward.w), vec3f(1.0), 0.45) * ${f(FALLING_DROP.shine)} * swollen, away);
  return out;
}

@fragment
fn moteFragment(in: MoteOut) -> @location(0) vec4f {
  let uv = in.clip.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let direction = normalize(unproject(ndc, 0.5) - frame.camera.xyz);
  let gap = metresTo(vec2i(in.clip.xy), direction, ndc) - in.light.w;
  let soft = max(1.0 - dot(in.spot, in.spot), 0.0);
  return vec4f(in.light.rgb * soft * soft * smoothstep(0.0, 0.25, gap), 0.0);
}
`;
