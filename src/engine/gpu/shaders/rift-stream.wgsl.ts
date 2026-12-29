/** @central The water of every river, fall and lake under the plateau. Its ripples are those of every running water, it falls like every waterfall, whatever breaks it throws rings that the current carries off, the walls stand in it as in the salt lake and the rivers, and where nothing is mirrored it takes the light of the mist. It is dark and clear like water under trees: the bed shows by the shore and is lost in the deep. The shore is a soft line that follows how far the bank is, never the edge of a triangle. */
import { MATERIALS_WGSL, RUNNING_WATER_WGSL, THROUGH_LIGHT_WGSL, WATER_NOISE_WGSL, WATERFALL_WGSL } from '../../techniques/index.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { riverWaterWgsl } from './river-water.wgsl.ts';
import { mirroredRayWgsl, SALT_MIRROR } from './salt-mirror.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { ringsWgsl } from './sea-surface.wgsl.ts';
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
  shore: { over: 0.38, wanders: 0.3 },
  rings: { light: 0.4 },
  falls: { probe: 0.06, clear: [0.06, 0.12, 0.12] },
  surface: 'Material(0.09, 0.02)',
  glint: 0.4,
  stoneOver: 0.42,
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

${WATER_NOISE_WGSL}
${RUNNING_WATER_WGSL}
${THROUGH_LIGHT_WGSL}
${WATERFALL_WGSL}
${ringsWgsl()}
${riverWaterWgsl({ sheet: L.falls.clear, foam: L.foam, probe: L.falls.probe, melts: L.shore.over })}

struct StreamOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) along: vec3f,
  @location(3) place: vec2f,
  @location(4) water: vec4f,
  @location(5) ends: vec2f,
}

@vertex
fn streamVertex(@location(0) at: vec4f, @location(1) along: vec4f, @location(2) water: vec4f, @location(3) ends: vec2f) -> StreamOut {
  let world = rootsWorld(at.xyz);
  return StreamOut(frame.viewProjection * vec4f(world, 1.0), world, at.xyz, along.xyz, vec2f(at.w, along.w), water, ends);
}

fn fallingStream(in: StreamOut) -> vec4f {
  let up = vec3f(0.0, 1.0, 0.0);
  let sheet = fallingSheet(in.place.x, in.water.w, -in.water.z, in.ends.y, in.along, up, cross(in.along, up));
  let n = sheet.normal;
  let deep = deepShare(in.local);
  let sun = roots.sunlight.rgb * sunAt(in.local);
  let view = normalize(roots.eye.xyz - in.local);
  let lit = mix(litByMist(n, 0.85), deepLit(in.local, n, 0.85, UNSHADED), deep) + sun * (0.3 + 0.4 * max(dot(n, roots.sunWay.xyz), 0.0) + veilGlow(dot(-view, roots.sunWay.xyz)) * 0.5) + roots.skyFill.rgb * skyOver(in.local);
  let glint = mix(mistToward(reflect(-view, n)), deepLit(in.local, reflect(-view, n), 1.0, UNSHADED), deep) * pow(max(1.0 - max(dot(n, view), 0.0), 0.0), 4.0) * 0.4;
  return vec4f(sheet.paint * lit + glint, clamp(sheet.flow.covers * mix(0.62, 1.0, sheet.flow.white), 0.0, 1.0));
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
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  if (in.water.z < 0.0) {
    return fallingStream(in);
  }
  let isStill = in.ends.y < -0.5;
  let half = in.water.w;
  let toBank = half - abs(in.place.x);
  let share = clamp(abs(in.place.x) / half, 0.0, 1.0);
  let depth = in.water.z * (1.0 - share * share);
  let speed = in.water.x;
  let away = distance(frame.camera.xyz, in.world);
  let up = vec3f(0.0, 1.0, 0.0);
  let aside = cross(in.along, up);
  let current = currentAt(select(in.place, in.local.xz, isStill), speed, frame.camera.w);
  let lively = (${f(L.lively[0])} + ${f(L.lively[1])} * min(speed, 1.4)) * mix(1.0, 0.25, smoothstep(${L.calmsBy.map(f).join(', ')}, away));
  let rings = rippleWave(in.world, normalize(in.world), rootsTurned(in.along) * speed);
  let ringed = vec3f(dot(rings.slope, roots.across.xyz), 0.0, dot(rings.slope, roots.inward.xyz));
  let n = rippledBy(up, ringed, aside, in.along, current.slope * lively);
  let calm = normalize(mix(up, n, ${f(L.mirrors.calmer)}));
  let view = normalize(roots.eye.xyz - in.local);
  let made = ${L.surface};
  let glance = clamp(${f(L.mirrors.least)} + ${f(L.mirrors.shows)} * frame.mirror.z + grazingShare(made.headOn, max(dot(calm, view), 0.0)), 0.0, ${f(L.mirrors.most)});
  let bounced = reflect(-view, calm);
  let deep = deepShare(in.local);
  let sky = mix(mistToward(bounced), deepLit(in.local, bounced, 1.0, UNSHADED) * ${f(L.stoneOver)}, deep);
  let sun = roots.sunlight.rgb * sunAt(in.local);
  let mirrored = overStream(in.world, rootsTurned(bounced), sky) + sun * gleamOf(made, n, view, roots.sunWay.xyz) * ${f(L.glint)};
  let lit = mix(litByMist(n, 0.85), deepLit(in.local, n, 0.85, UNSHADED), deep) + sun * max(dot(n, roots.sunWay.xyz), 0.0) * 0.5 + roots.skyFill.rgb * skyOver(in.local);
  let hides = 1.0 - exp(-depth / ${f(L.hidesBedOver)});
  let froth = smoothstep(${L.froth.map(f).join(', ')}, current.froth + 0.12 * min(speed, 1.2)) * ${f(L.frothShines)};
  let rapid = rapidFoam(in.water.y, current.froth);
  let foam = clamp(max(froth, rapid), 0.0, 1.0);
  let body = mix(mix(${vec3([...L.shallow])}, ${vec3([...L.deep])}, hides), ${vec3([...L.foam])}, foam) * lit;
  let wanders = ${f(L.shore.wanders)} * (current.froth - 0.5) + ${f(L.shore.wanders)} * shoreWanders(in.local);
  let shown = mix(body, mirrored, glance * (1.0 - rapid)) + lit * max(rings.crest, 0.0) * ${f(L.rings.light)};
  return vec4f(shown, max(max(0.25 + 0.75 * hides, glance), foam) * meltsAtShore(toBank + wanders) * staysUntil(in.ends.x, share, current.froth));
}
`;
