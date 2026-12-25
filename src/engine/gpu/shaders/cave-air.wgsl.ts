/** @central The air and water of the caves. One full-screen pass lays the chamber's glow over distance and draws its pool: a dark mirror that ripples around the being and shows the lit rock above it. Then the light that hangs around every moss patch is added, worked out exactly along each line of sight and stopped by the rock, and last the weather of the climate: rain, drifting light, spores, embers or snow. Only the box of air that is drawn goes with the eye: every mote keeps its own place in the caves, and how far it has fallen is gathered frame by frame, never worked out from the clock, or a step into another climate would sweep them all along. */
import { CAVE_MOSS } from '../../world/cave/cave-life.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { CREATURE_PATH_WGSL } from './cave-growth.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const CAVE_AIR = {
  haloReach: 3.6,
  halo: 0.05,
  haloCore: 0.45,
  creatureHalo: 0.028,
  creatureReach: 1.5,
  motes: 1500,
  box: 15,
  tall: 9,
  mirrorSteps: 14,
  mirrorStride: 0.45,
  mirrorGrows: 1.32,
} as const;

export const MOTE_PLACE_WGSL = `
fn dice(index: u32, salt: u32) -> f32 {
  var h = index * 747796405u + salt * 2891336453u;
  h = ((h >> ((h >> 28u) + 4u)) ^ h) * 277803737u;
  return f32((h >> 22u) ^ h) / 4294967296.0;
}

fn moteOwn(index: u32) -> vec3f {
  return vec3f(dice(index, 1u), dice(index, 2u), dice(index, 3u));
}

fn moteFromEye(own: vec3f, eye: vec3f, fallen: f32, drift: f32, seconds: f32) -> vec3f {
  let box = vec3f(${f(CAVE_AIR.box)}, ${f(CAVE_AIR.tall)}, ${f(CAVE_AIR.box)});
  let wander = vec3f(sin(seconds * 0.23 + own.x * 40.0), 0.4 * sin(seconds * 0.31 + own.y * 40.0), cos(seconds * 0.19 + own.z * 40.0)) * drift;
  let spread = own * box - vec3f(0.0, fallen * (0.7 + 0.6 * own.x), 0.0) + wander - eye;
  return (fract(spread / box + 0.5) - 0.5) * box;
}
`;

export const CAVE_AIR_WGSL = `
${CAVE_COMMON_WGSL}
@group(1) @binding(0) var sceneColor: texture_2d<f32>;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
@group(1) @binding(2) var sceneSampler: sampler;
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

fn ripplesAt(p: vec2f, seconds: f32) -> vec2f {
  var slope = vec2f(0.0);
  slope += cos(dot(p, vec2f(1.7, 2.3)) + seconds * 0.9) * vec2f(1.7, 2.3) * 0.004;
  slope += cos(dot(p, vec2f(-3.1, 1.3)) + seconds * 1.3) * vec2f(-3.1, 1.3) * 0.003;
  slope += cos(dot(p, vec2f(2.2, -4.7)) - seconds * 1.7) * vec2f(2.2, -4.7) * 0.0016;
  let origin = p - cave.being.xz;
  let metres = length(origin);
  let stirred = exp(-metres * 0.75) * smoothstep(0.05, 0.9, cave.being.w) * step(cave.being.y, cave.pool.y);
  slope += origin / max(metres, 0.1) * cos(metres * 7.0 - seconds * 8.0) * 0.17 * stirred;
  for (var drop = 0; drop < 5; drop++) {
    let own = f32(drop) * 1.7 + 0.37;
    let beat = seconds * (0.23 + 0.05 * f32(drop)) + own;
    let turn = floor(beat) * 2.399 + own * 5.0;
    let at = cave.pool.xz + vec2f(cos(turn), sin(turn)) * cave.pool.w * fract(floor(beat) * 0.618 + own) * 0.9;
    let away = p - at;
    let reach = length(away);
    let ring = fract(beat) * 3.2;
    slope += away / max(reach, 0.05) * cos((reach - ring) * 13.0) * exp(-abs(reach - ring) * 5.0) * 0.12 * (1.0 - fract(beat));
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
  let local = vec3f(dot(direction, cave.across.xyz), dot(direction, cave.up.xyz), dot(direction, cave.inward.xyz));
  if (cave.pool.w > 0.0 && local.y < -0.001 && cave.eye.y > cave.pool.y) {
    let toWater = (cave.pool.y - cave.eye.y) / local.y;
    let spot = cave.eye.xyz + local * toWater;
    let spread = distance(spot.xz, cave.pool.xz);
    if (toWater < metres && spread < cave.pool.w * 1.25) {
      let slope = ripplesAt(spot.xz, frame.camera.w) * exp(-toWater * 0.03);
      let n = normalize(vec3f(-slope.x, 1.0, -slope.y));
      let deep = metres - toWater;
      let bentUv = clamp(uv + slope * 0.35 * min(deep, 1.0) / (1.0 + toWater * 0.2), vec2f(0.001), vec2f(0.999));
      let below = textureSampleLevel(sceneColor, sceneSampler, bentUv, 0.0);
      let tinted = below.rgb * exp(-deep * vec3f(0.9, 0.45, 0.38)) + caveNeon(cave.inward.w) * 0.035 * (1.0 - exp(-deep * 0.8));
      let bounced = reflect(local, n);
      let way = vec3f(bounced.x, max(bounced.y, 0.02), bounced.z);
      let glow = caveInk(cave.inward.w, 0.3 + 0.12 * way.y) * 0.55;
      let above = mirrored(frame.camera.xyz + direction * toWater, caveTurned(way));
      let fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(-local, n), 0.0, 1.0), 5.0);
      color = mix(tinted, mix(glow, above.rgb, above.a), fresnel);
      mark = max(mark, smoothstep(0.02, 0.25, deep));
      reach = toWater;
    }
  }
  if (mark < 0.5) {
    return vec4f(color, mark);
  }
  return vec4f(hazeOver(color, max(reach - entryMetres(frame.camera.xyz, direction), 0.0)), mark);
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

struct MoteOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec4f,
}

${MOTE_PLACE_WGSL}
@vertex
fn moteVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> MoteOut {
  let corners = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
  let corner = corners[vertex];
  let seconds = frame.camera.w;
  let own = moteOwn(index);
  let start = moteFromEye(own, cave.eye.xyz, cave.fall.x, cave.fall.y, seconds);
  let local = cave.eye.xyz + start;
  let world = caveWorld(local);
  let away = distance(world, frame.camera.xyz);
  let facing = (frame.camera.xyz - world) / max(away, 1e-3);
  let right = normalize(cross(cave.up.xyz, facing));
  let size = max(cave.fall.w * (0.6 + 0.8 * own.z), away / frame.screen.y * 0.9);
  let tall = size * cave.fall.z;
  let over = select(cross(facing, right), cave.up.xyz, cave.fall.z > 1.2);
  let twinkle = 0.55 + 0.45 * sin(seconds * (0.8 + own.x * 2.0) + own.y * 30.0);
  let shown = smoothstep(0.5, 1.4, away) * (1.0 - smoothstep(${f(CAVE_AIR.box * 0.3)}, ${f(CAVE_AIR.box * 0.5)}, away)) * (1.0 - smoothstep(${f(CAVE_AIR.tall * 0.4)}, ${f(CAVE_AIR.tall * 0.5)}, abs(start.y))) * (1.0 - cave.eye.w) * twinkle * select(1.0, 0.0, cutAway(world));
  var out: MoteOut;
  out.clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world + right * corner.x * size + over * corner.y * tall, 1.0), shown > 0.0 && f32(index) < cave.air.x * ${f(CAVE_AIR.motes)});
  out.spot = corner;
  out.light = vec4f(mix(caveNeon(cave.inward.w), vec3f(0.7), 0.25) * cave.air.y * 0.42 * shown, away);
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
