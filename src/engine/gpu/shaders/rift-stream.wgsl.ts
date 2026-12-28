/** @central The water of the rift's stream and of the river in the far caves. Its ripples are those of every running water, the walls stand in it as in the salt lake and the rivers, and where nothing is mirrored it takes the light of the mist. It is dark and clear like water under trees: the bed shows by the shore and is lost in the deep. */
import { MATERIALS_WGSL, RUNNING_WATER_WGSL } from '../../techniques/index.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { mirroredRayWgsl, SALT_MIRROR } from './salt-mirror.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const RIFT_STREAM = {
  shallow: [0.07, 0.13, 0.1],
  deep: [0.012, 0.036, 0.034],
  foam: [0.7, 0.76, 0.76],
  hidesBedOver: 0.42,
  lively: [0.28, 0.9],
  calmsBy: [18, 70],
  mirrors: { least: 0.1, most: 0.82, shows: 0.2, calmer: 0.55 },
  froth: [0.74, 0.95],
  frothShines: 0.22,
  melts: [0.01, 0.16],
  surface: 'Material(0.09, 0.02)',
  glint: 0.4,
  stoneOver: 0.12,
} as const;

const L = RIFT_STREAM;

export const RIFT_STREAM_WGSL = `
${ROOTS_COMMON_WGSL}
${GRADIENT_NOISE_WGSL}
${SCREEN_WGSL}
${MATERIALS_WGSL}
@group(1) @binding(0) var mirrorPicture: texture_2d<f32>;
@group(1) @binding(1) var mirrorDepth: texture_depth_2d;
@group(1) @binding(2) var lutSampler: sampler;
${mirroredRayWgsl('frame.mirror.y')}

fn noise(p: vec3f) -> f32 {
  return clamp(0.5 + 0.72 * gradientNoise3(p, 470u), 0.0, 1.0);
}
${RUNNING_WATER_WGSL}

struct StreamOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) place: vec2f,
  @location(3) water: vec2f,
}

@vertex
fn streamVertex(@location(0) at: vec3f, @location(1) place: vec2f, @location(2) water: vec2f) -> StreamOut {
  let world = rootsWorld(at);
  return StreamOut(frame.viewProjection * vec4f(world, 1.0), world, at, place, water);
}

fn overStream(world: vec3f, toward: vec3f, unheld: vec3f) -> vec3f {
  let held = frame.mirror.z * (1.0 - smoothstep(0.2, 0.6, abs(length(world) - frame.mirror.y)));
  if (held <= 0.0) {
    return unheld;
  }
  let up = normalize(world);
  return mix(unheld, mirroredAlong(world, normalize(toward + up * max(${f(SALT_MIRROR.liftsOffSalt)} - dot(toward, up), 0.0))), held);
}

@fragment
fn streamFragment(in: StreamOut) -> @location(0) vec4f {
  if (cutAway(in.world) || in.water.x <= 0.0) {
    discard;
    return vec4f(0.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let current = currentAt(in.place, in.water.y, frame.camera.w);
  let lively = (${f(L.lively[0])} + ${f(L.lively[1])} * in.water.y) * mix(1.0, 0.25, smoothstep(${L.calmsBy.map(f).join(', ')}, away));
  let n = normalize(vec3f(-current.slope.x * lively, 1.0, -current.slope.y * lively));
  let calm = normalize(mix(vec3f(0.0, 1.0, 0.0), n, ${f(L.mirrors.calmer)}));
  let view = normalize(roots.eye.xyz - in.local);
  let made = ${L.surface};
  let glance = clamp(${f(L.mirrors.least)} + ${f(L.mirrors.shows)} * frame.mirror.z + grazingShare(made.headOn, max(dot(calm, view), 0.0)), 0.0, ${f(L.mirrors.most)});
  let bounced = reflect(-view, calm);
  let deep = deepShare(in.local);
  let sky = mix(mistToward(bounced), deepLit(in.local, bounced, 1.0) * ${f(L.stoneOver)}, deep);
  let sun = roots.sunlight.rgb * sunAt(in.local);
  let mirrored = overStream(in.world, rootsTurned(bounced), sky) + sun * gleamOf(made, n, view, roots.sunWay.xyz) * ${f(L.glint)};
  let lit = mix(litByMist(n, 0.85), deepLit(in.local, n, 0.85), deep) + sun * max(dot(n, roots.sunWay.xyz), 0.0) * 0.5 + roots.skyFill.rgb * skyOver(in.local);
  let hides = 1.0 - exp(-in.water.x / ${f(L.hidesBedOver)});
  let froth = smoothstep(${L.froth.map(f).join(', ')}, current.froth + 0.12 * in.water.y) * ${f(L.frothShines)};
  let body = mix(mix(${vec3([...L.shallow])}, ${vec3([...L.deep])}, hides), ${vec3([...L.foam])}, froth) * lit;
  let edge = smoothstep(${L.melts.map(f).join(', ')}, in.water.x + 0.05 * (current.froth - 0.5));
  return vec4f(mix(body, mirrored, glance), max(0.25 + 0.75 * hides, glance) * edge);
}
`;
