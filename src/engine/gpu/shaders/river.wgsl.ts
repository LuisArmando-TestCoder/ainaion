/** @central The water of a river, running toward the next point of its net. Its ripples are those of techniques/running-water.wgsl.ts, and whatever breaks it throws the same rings as on the sea, only that the current carries them off: they crowd together upstream and draw apart downstream. Shallow water shows its bed and deep water hides it, and its edge wanders and thins out over `melts` metres, so no shore is a straight cut. Foam grows where the net says the water is white, in rapids and pools, and as a thin line that comes and goes along the banks. Falling water is painted by techniques/falling-water.wgsl.ts. Beside the lens the banks stand in the water: the picture that a salt lake mirrors is made at the height of the nearest reach, and water lying near that height looks its own mirrored ray up in it, bent by a calmer current but by the whole of every ring, or no ring could be seen. Far away the ground is drawn more coarsely than a river is wide, so the water is moved toward the eye there: it stays in its place on the screen and only passes in front of that ground. RIVER_LOOK holds every knob. */
import { RUNNING_WATER_WGSL, THROUGH_LIGHT_WGSL, WATER_NOISE_WGSL, WATERFALL_WGSL } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { RIVER_LAND } from '../../world/rivers/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { riverWaterWgsl } from './river-water.wgsl.ts';
import { mirroredRayWgsl, SALT_MIRROR } from './salt-mirror.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { ringsWgsl } from './sea-surface.wgsl.ts';
import { RIPPLES_AT } from '../ripple-binding.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const RIVER_LOOK = {
  shallow: [0.05, 0.16, 0.13],
  deep: [0.008, 0.052, 0.06],
  foam: [0.8, 0.85, 0.86],
  sheet: [0.09, 0.2, 0.2],
  falls: { probe: 0.12, evenly: 0.24, facing: 0.42, sky: 1.7, landing: 1.7 },
  hidesBedOver: 0.32,
  livelier: [0.7, 0.55],
  rings: { light: 0.5 },
  mirrors: 1.7,
  glitter: { sharp: 260, gain: 2.2 },
  bankFoam: 0.35,
  melts: { over: 0.375, wanders: 0.4 },
  streaks: { from: 0.5, full: 0.78, light: 0.16 },
  mostMirror: 0.62,
  mirrorsPaleAtMidnight: 0.85,
  banks: { level: [0.25, 1.1], least: 0.02, calmer: 0.3, shows: 0.16 },
  seenThrough: { from: 45, full: 220, metres: 5 },
} as const;

const L = RIVER_LOOK;

export const riverWgsl = (plan: PlanetPlan): string => `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}

${WATER_NOISE_WGSL}
${THROUGH_LIGHT_WGSL}
${WATERFALL_WGSL}
${RUNNING_WATER_WGSL}
${SCREEN_WGSL}
${ringsWgsl(RIPPLES_AT)}
${riverWaterWgsl({ sheet: L.sheet, foam: L.foam, probe: L.falls.probe, melts: L.melts.over })}
@group(1) @binding(0) var mirrorPicture: texture_2d<f32>;
@group(1) @binding(1) var mirrorDepth: texture_depth_2d;
${mirroredRayWgsl('frame.mirror.y')}

struct RiverOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) along: vec3f,
  @location(2) place: vec2f,
  @location(3) water: vec3f,
  @location(4) half: f32,
  @location(5) ends: vec2f,
}

@vertex
fn riverVertex(@location(0) at: vec4f, @location(1) along: vec4f, @location(2) water: vec4f, @location(3) ends: vec2f) -> RiverOut {
  let toEye = frame.camera.xyz - at.xyz;
  let away = length(toEye);
  let nearer = smoothstep(${f(L.seenThrough.from)}, ${f(L.seenThrough.full)}, away) * ${f(L.seenThrough.metres)};
  let drawn = at.xyz + toEye / max(away, 1e-3) * nearer;
  return RiverOut(frame.viewProjection * vec4f(drawn, 1.0), at.xyz, along.xyz, vec2f(at.w, along.w), water.xyz, water.w, ends);
}

fn overBanks(world: vec3f, up: vec3f, bounced: vec3f, sky: vec3f, glance: f32) -> vec3f {
  let held = frame.mirror.z * (1.0 - smoothstep(${L.banks.level.map(f).join(', ')}, abs(length(world) - frame.mirror.y)));
  if (held <= 0.0 || glance < ${f(L.banks.least)}) {
    return sky;
  }
  let toward = normalize(bounced + up * max(${f(SALT_MIRROR.liftsOffSalt)} - dot(bounced, up), 0.0));
  return mix(sky, mirroredAlong(world, toward), held);
}

@fragment
fn riverFragment(in: RiverOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(in.world);
  let toEye = normalize(frame.camera.xyz - in.world);
  let seconds = frame.camera.w;
  let ahead = normalize(in.along);
  let aside = normalize(cross(ahead, up));
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world + up * 0.3, sun, SHADOW_STEPS_FAR);
  if (in.water.z < 0.0) {
    let sheet = fallingSheet(in.place.x, in.half, -in.water.z, in.ends.y, ahead, up, aside);
    let flow = sheet.flow;
    let n = sheet.normal;
    let through = veilGlow(dot(-toEye, sun)) * (0.25 + 0.5 * flow.white);
    let glance = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 4.0) * (1.0 - flow.white);
    let mirrored = skyAmbient(reflect(-toEye, n), sun) * ${f(L.mirrors)} + sunLight * pow(max(dot(reflect(-toEye, n), sun), 0.0), 60.0) * 0.6;
    let falling = sheet.paint * (sunLight * (${f(L.falls.evenly)} + ${f(L.falls.facing)} * max(dot(n, sun), 0.0) + through) + skyAmbient(n, sun) * ${f(L.falls.sky)});
    return vec4f(mix(falling, mirrored, glance), clamp(flow.covers * mix(0.72, 1.05, flow.white), 0.0, 1.0));
  }
  let speed = in.water.x;
  let drift = driftOf(in.place, vec4f(in.water, in.half), in.ends.y);
  let current = currentAt(drift.place, speed, seconds);
  let lively = ${f(L.livelier[0])} + ${f(L.livelier[1])} * speed;
  let far = 1.0 - smoothstep(30.0, 160.0, distance(frame.camera.xyz, in.world));
  let rings = rippleWave(in.world, up, ahead * speed);
  let running = current.slope * lively * mix(0.35, 1.0, far);
  let n = rippledBy(up, rings.slope, aside, ahead, running);
  let calm = rippledBy(up, rings.slope, aside, ahead, running * ${f(L.banks.calmer)});
  let across = abs(in.place.x) / in.half;
  let depth = in.water.z * pow(max(1.0 - across * across, 0.0), ${f(RIVER_LAND.round)});
  let toBank = in.half - abs(in.place.x) + ${f(L.melts.wanders)} * shoreWanders(in.world);
  let breathing = 0.16 + 0.1 * sin(in.place.y * 0.7 - seconds * 1.3) + 0.35 * (current.froth - 0.5);
  let edge = ${f(L.bankFoam)} * (1.0 - smoothstep(0.0, max(breathing, 0.02), abs(toBank - 0.12))) * smoothstep(0.3, 1.2, speed);
  let foam = clamp(rapidFoam(drift.white, current.froth) + edge, 0.0, 1.0);
  let glance = min(0.03 + ${f(L.banks.shows)} * frame.mirror.z + 0.97 * pow(max(1.0 - max(dot(n, toEye), 0.0), 0.0), 5.0), ${f(L.mostMirror)});
  let streak = smoothstep(${f(L.streaks.from)}, ${f(L.streaks.full)}, current.froth) * ${f(L.streaks.light)} * clamp(speed, 0.4, 1.4);
  let bounced = reflect(-toEye, n);
  let mirrored = overBanks(in.world, up, reflect(-toEye, calm), skyAmbient(normalize(bounced + up * 0.15), sun) * ${f(L.mirrors)}, glance) + sunLight * pow(max(dot(bounced, sun), 0.0), ${f(L.glitter.sharp)}) * ${f(L.glitter.gain)};
  let paled = mix(mirrored, vec3f(dot(mirrored, vec3f(0.3, 0.5, 0.2))), frame.midnightDark.w * ${f(L.mirrorsPaleAtMidnight)});
  let lit = sunLight * max(dot(n, sun), 0.0) * 0.6 + skyAmbient(n, sun);
  let hides = 1.0 - exp(-depth / ${f(L.hidesBedOver)});
  let paint = mix(${vec3(L.shallow)}, ${vec3(L.deep)}, smoothstep(0.1, 1.3, depth));
  let body = mix(paint, ${vec3(L.foam)}, streak) * lit;
  let water = lit * max(rings.crest, 0.0) * ${f(L.rings.light)} + mix(mix(body, paled, glance), ${vec3(L.foam)} * (lit + skyAmbient(up, sun) * (${f(L.falls.landing)} - 1.0)), foam);
  let covers = max(max(0.3 + 0.7 * hides, glance), foam) * meltsAtShore(toBank) * staysUntil(in.ends.x, across, current.froth);
  return vec4f(water, covers);
}
`;
