/** @central What hangs in the air of a lantern room, added over the picture once the rock and the things stand: the clear glass of the oil lamps with the flame in it, the thin sheets of light between a laser and its figure, and the smoke. Smoke and lasers ask each other: a sheet of light is faint in clean air and blazes up on every ribbon of smoke it cuts, in just the line where it cuts it. The smoke takes its light from the same lamps as the room. Everything fades softly where it meets a surface, and with distance. */
import { LASER_FIGURE, SMOKE_RIBBON, SMOKE_RIBBON_WGSL } from '../../techniques/index.ts';
import { OIL_FLAME } from '../../world/cave/lantern-things.ts';
import { METRES_TO_WGSL } from './cave-air.wgsl.ts';
import { CAVE_COMMON_WGSL } from './cave-common.wgsl.ts';
import { LANTERN_ROOM_LIGHT_WGSL, ROOM_HOLDS } from './lantern-room-light.wgsl.ts';
import { LANTERN_CORNER_WGSL } from './lantern-room.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const LANTERN_AIR = {
  flame: { shines: 14, hazes: 0.5, hazeReach: 0.03, leans: 0.006, quick: 9.1, slow: 3.7 },
  glass: { rim: 0.5, glint: 2.5 },
  beam: { shines: 0.055, near: 0.35, hazeEach: 0.55, drifts: 0.05, fades: [24, 32] },
  smoke: { shines: 0.5, ambient: 0.05, laser: 7, pale: 0.35, fades: [11, 16], breaks: 1.7, soft: 0.06 },
} as const;

const A = LANTERN_AIR;
const beamCorners = LASER_FIGURE.steps * 3;
export const BEAM_DRAW = { corners: beamCorners, strands: LASER_FIGURE.strands } as const;
export const SMOKE_DRAW = SMOKE_RIBBON.levels.map(({ rows, columns }) => ({ corners: rows * columns * 6 }));
const gridOf = (value: 'rows' | 'columns'): string => `select(${SMOKE_RIBBON.levels[1][value]}u, ${SMOKE_RIBBON.levels[0][value]}u, isNear)`;

export const LANTERN_AIR_WGSL = `
${CAVE_COMMON_WGSL}
@group(0) @binding(3) var grain: texture_3d<f32>;
@group(0) @binding(4) var grainSampler: sampler;
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}${METRES_TO_WGSL}${LANTERN_ROOM_LIGHT_WGSL}${SMOKE_RIBBON_WGSL}${LANTERN_CORNER_WGSL}
fn metresBehind(clip: vec4f, local: vec3f) -> f32 {
  let uv = clip.xy / frame.screen.xy;
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let direction = normalize(unproject(ndc, 0.5) - frame.camera.xyz);
  return metresTo(vec2i(clip.xy), direction, ndc) - distance(local, cave.eye.xyz);
}

@vertex
fn glassVertex(in: ThingIn) -> ThingOut {
  return standing(in, true);
}

@fragment
fn glassFragment(in: ThingOut) -> @location(0) vec4f {
  let behind = metresBehind(in.clip, in.local);
  let way = normalize(in.inThing - in.eye);
  let n = normalize(in.ownNormal);
  let facing = -dot(n, way);
  if (behind < -0.004 || facing <= 0.0 || cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let seconds = frame.camera.w;
  let wide = distance(in.inThing, in.eye) * ${f(0.0011)};
  let nearest = in.inThing - way * dot(in.inThing.xz, way.xz) / max(dot(way.xz, way.xz), 0.02);
  let share = clamp((nearest.y - ${f(OIL_FLAME.low)}) / ${f(OIL_FLAME.tall)}, 0.0, 1.0);
  let tongue = flameWavers(0.14, seconds * ${f(A.flame.quick)} + in.own * 20.0, seconds * ${f(A.flame.slow)});
  let lean = ${f(A.flame.leans)} * share * vec2f(sin(seconds * 2.9 + in.own * 9.0), cos(seconds * 3.3));
  let aside = length(nearest.xz - lean);
  let half = ${f(OIL_FLAME.half * 2.1)} * sqrt(share) * pow(max(1.0 - share, 0.0), 0.8) * tongue;
  let within = smoothstep(-wide - 0.0015, wide + 0.0015, half - aside) * step(0.0, share) * step(share, 0.999);
  let hot = mix(vec3f(0.12, 0.22, 0.7) * 0.2, mix(vec3f(1.0, 0.5, 0.12), vec3f(1.0, 0.82, 0.5), smoothstep(half, half * 0.2, aside)), smoothstep(0.03, 0.22, share));
  let middle = vec3f(0.0, ${f(OIL_FLAME.low + OIL_FLAME.tall * 0.4)}, 0.0);
  let haze = exp(-length(nearest - middle) / ${f(A.flame.hazeReach)}) * ${f(A.flame.hazes)};
  let rim = pow(max(1.0 - facing, 0.0), 3.0);
  let mirrored = caveInk(room.counts.w, 0.5) * rim * ${f(A.glass.rim)};
  let glint = pow(max(1.0 - abs(atan2(n.x, n.z) - atan2(-way.x, -way.z) - 0.5) * 7.0, 0.0), 2.0) * in.tint * 0.12 * ${f(A.glass.glint)};
  return vec4f(hot * within * ${f(A.flame.shines)} + in.tint * (haze + rim * 0.35) + mirrored + glint, 0.0);
}

struct AirOut {
  @builtin(position) clip: vec4f,
  @location(0) local: vec3f,
  @location(1) normal: vec3f,
  @location(2) light: vec3f,
  @location(3) along: vec2f,
  @location(4) @interpolate(flat) which: u32,
  @location(5) thick: f32,
}

@vertex
fn beamVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> AirOut {
  let laser = roomLaser(index / ${BEAM_DRAW.strands}u);
  let strand = i32(index % ${BEAM_DRAW.strands}u);
  let corner = beamCorner(laser, room.heart.xyz, vertex, strand);
  let first = vertex - vertex % 3u;
  let one = beamCorner(laser, room.heart.xyz, first + 1u, strand).xyz - laser.source.xyz;
  let other = beamCorner(laser, room.heart.xyz, first + 2u, strand).xyz - laser.source.xyz;
  let world = caveWorld(corner.xyz);
  var out: AirOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.local = corner.xyz;
  out.normal = normalize(cross(one, other) + vec3f(1e-6));
  out.light = laser.tint.rgb * laser.source.w;
  out.along = vec2f(corner.w, 0.0);
  out.which = index;
  out.thick = 1.0;
  return out;
}

@fragment
fn beamFragment(in: AirOut) -> @location(0) vec4f {
  let away = in.local - cave.eye.xyz;
  let metres = length(away);
  let soft = smoothstep(0.0, 0.08, metresBehind(in.clip, in.local)) * (1.0 - smoothstep(${A.beam.fades.map(f).join(', ')}, metres)) * smoothstep(0.05, 0.5, metres);
  if (soft <= 0.0 || cutAway(caveWorld(in.local))) {
    discard;
    return vec4f(0.0);
  }
  let haze = textureSampleLevel(grain, grainSampler, in.local * ${f(A.beam.hazeEach)} + vec3f(0.6, -0.35, 0.4) * frame.camera.w * ${f(A.beam.drifts)}, 0.0);
  let dust = 0.25 + 1.6 * smoothstep(0.35, 0.8, haze.g * 0.6 + haze.b * 0.4);
  let spread = 1.0 / (${f(A.beam.near)} + in.along.x);
  return vec4f(in.light * sheetSeen(dot(normalize(in.normal), away / max(metres, 1e-3))) * dust * spread * soft * ${f(A.beam.shines)}, 0.0);
}

fn smokePlace(share: vec2f, source: vec4f, own: f32) -> vec3f {
  var at = source.xyz + smokeAt(share, frame.camera.w, own, source.w);
  for (var nth = 0u; nth < ${ROOM_HOLDS.stirs}u; nth++) {
    at += stirredBy(Stir(room.stirs[nth * 2u], room.stirs[nth * 2u + 1u]), at) * smoothstep(0.0, 0.12, share.y);
  }
  return at;
}

@vertex
fn smokeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> AirOut {
  let isNear = index < ${ROOM_HOLDS.smokes}u;
  let rows = ${gridOf('rows')};
  let columns = ${gridOf('columns')};
  let source = room.smokes[index % ${ROOM_HOLDS.smokes}u];
  let own = fract(source.x * 1.37 + source.z * 2.11);
  let cell = vertex / 6u;
  let corner = array<vec2u, 6>(vec2u(0u, 0u), vec2u(1u, 0u), vec2u(0u, 1u), vec2u(0u, 1u), vec2u(1u, 0u), vec2u(1u, 1u))[vertex % 6u];
  let spot = vec2u(cell % columns, cell / columns) + corner;
  let step = vec2f(2.0 / f32(columns), 1.0 / f32(rows));
  let share = vec2f(f32(spot.x) * step.x - 1.0, pow(f32(spot.y) * step.y, 1.25));
  let at = smokePlace(share, source, own);
  let aside = smokePlace(share + vec2f(0.02, 0.0), source, own) - at;
  let above = smokePlace(share + vec2f(0.0, 0.004), source, own) - at;
  var light = mix(caveNeon(room.counts.w), vec3f(0.7), 0.4) * ${f(A.smoke.ambient)};
  for (var nth = 0u; nth < u32(room.counts.x); nth++) {
    light += lampOn(nth, at, vec3f(0.0), 0.02).light;
  }
  let world = caveWorld(at);
  var out: AirOut;
  out.clip = frame.viewProjection * vec4f(world, 1.0);
  out.local = at;
  out.normal = normalize(cross(above, aside) + vec3f(1e-9));
  out.light = mix(light, vec3f(dot(light, vec3f(0.3, 0.55, 0.15))), ${f(A.smoke.pale)});
  out.along = share;
  out.which = index;
  out.thick = smokeThick(share, frame.camera.w, own, source.w);
  return out;
}

@fragment
fn smokeFragment(in: AirOut) -> @location(0) vec4f {
  let away = in.local - cave.eye.xyz;
  let metres = length(away);
  let soft = smoothstep(0.0, ${f(A.smoke.soft)}, metresBehind(in.clip, in.local)) * (1.0 - smoothstep(${A.smoke.fades.map(f).join(', ')}, metres)) * smoothstep(0.1, 0.4, metres);
  if (soft <= 0.0 || in.thick <= 0.0 || cutAway(caveWorld(in.local))) {
    discard;
    return vec4f(0.0);
  }
  let strands = textureSampleLevel(grain, grainSampler, vec3f(in.along.x * 0.9, in.along.y * 0.5 - frame.camera.w * 0.045, f32(in.which % 2u) * 0.37 + in.along.x * 0.2), 0.0);
  let broken = mix(1.0, smoothstep(0.25, 0.75, strands.g * 0.55 + strands.b * 0.45) * ${f(A.smoke.breaks)}, smoothstep(0.12, 0.6, in.along.y));
  let seen = in.thick * broken * sheetSeen(dot(normalize(in.normal), away / max(metres, 1e-3)));
  let pixel = metres * 0.0011;
  return vec4f((in.light * ${f(A.smoke.shines)} + lasersOn(in.local, pixel) * ${f(A.smoke.laser)}) * seen * soft, 0.0);
}
`;
