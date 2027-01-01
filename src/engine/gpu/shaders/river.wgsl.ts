/** @central The water of a river, running toward the next point of its net. Its layers, from the boils to the shivers, are those of techniques/worn-water.wgsl.ts, and whatever breaks it throws the same rings as on the sea, only that the current carries them off: they crowd together upstream and draw apart downstream. Shallow water shows its bed and deep water hides it, and its edge wanders and thins out over `melts` metres, so no shore is a straight cut. Foam grows where the net says the water is white, in rapids and pools, and as a thin line that comes and goes along the banks. Falling water is painted by techniques/falling-water.wgsl.ts. Beside the lens the banks stand in the water: the picture that a salt lake mirrors is made at the height of the nearest reach, and water lying near that height looks its own mirrored ray up in it, bent by a calmer current but by the whole of every ring, or no ring could be seen. Far away the ground is drawn more coarsely than a river is wide, so the water is moved toward the eye there: it stays in its place on the screen and only passes in front of that ground. What the land says of itself (world/land-place.ts) tells a river what it carries: dark earth out of rich land, pale sand out of bare land, and the milk of ground stone where it is cold; fast shallow reaches lift it, still and deep ones run clear. It asks at every corner of its mesh, as if no river were there, for the bed of a river is bare stone everywhere. RIVER_LOOK holds every knob. */
import { MURK, STILL_WATER_WGSL, THROUGH_LIGHT_WGSL, WATER_NOISE_WGSL, WATERFALL_WGSL, wornWaterWgsl } from '../../techniques/index.ts';
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { landPlaceWgsl } from '../../world/land-place.ts';
import { RIVER_LAND } from '../../world/rivers/index.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { withoutRivers } from './bare-land.wgsl.ts';
import { biomeWgsl } from './biome.wgsl.ts';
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
  falls: { probe: 0.12 },
  hidesBedOver: 0.32,
  murk: { from: 0.5, full: 2.6, most: 1.1 },
  silts: { rich: [0.085, 0.06, 0.03], cold: [0.36, 0.45, 0.46], bare: MURK.silt, clouds: { least: 0.35, rich: 0.5, aged: 0.25, cold: 0.6 }, stainsFoam: 0.35 },
  net: { light: 0.06, until: 1.6, pixels: 0.12 },
  rings: { light: 0.5 },
  mirrors: 1.7,
  glitter: 0.2,
  bankFoam: 0.22,
  melts: { over: 0.375 },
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
${biomeWgsl(withoutRivers(plan))}
${landPlaceWgsl(withoutRivers(plan))}

${WATER_NOISE_WGSL}
${THROUGH_LIGHT_WGSL}
${wornWaterWgsl('river', { lies: 'carried', focuses: { Bed: 0.2 } })}
${STILL_WATER_WGSL}
${WATERFALL_WGSL}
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
  @location(6) silt: vec4f,
}

fn siltFrom(at: vec3f) -> vec4f {
  let up = normalize(at);
  let land = landPlace(at, up, biomeAt(at, up));
  let rich = max(land.rich, 0.0);
  let earth = mix(${vec3(L.silts.bare)}, ${vec3(L.silts.rich)}, rich);
  let lifted = ${f(L.silts.clouds.least)} + ${f(L.silts.clouds.rich)} * rich + ${f(L.silts.clouds.aged)} * land.aged + ${f(L.silts.clouds.cold)} * land.cold;
  return vec4f(mix(earth, ${vec3(L.silts.cold)}, land.cold), clamp(lifted, 0.0, 1.0));
}

@vertex
fn riverVertex(@location(0) at: vec4f, @location(1) along: vec4f, @location(2) water: vec4f, @location(3) ends: vec2f) -> RiverOut {
  let toEye = frame.camera.xyz - at.xyz;
  let away = length(toEye);
  let nearer = smoothstep(${f(L.seenThrough.from)}, ${f(L.seenThrough.full)}, away) * ${f(L.seenThrough.metres)};
  let drawn = at.xyz + toEye / max(away, 1e-3) * nearer;
  return RiverOut(frame.viewProjection * vec4f(drawn, 1.0), at.xyz, along.xyz, vec2f(at.w, along.w), water.xyz, water.w, ends, siltFrom(at.xyz));
}

fn overBanks(world: vec3f, up: vec3f, bounced: vec3f, sky: vec3f, glance: f32) -> vec3f {
  let held = frame.mirror.z * (1.0 - smoothstep(${L.banks.level.map(f).join(', ')}, abs(length(world) - frame.mirror.y)));
  if (held <= 0.0 || glance < ${f(L.banks.least)}) {
    return sky;
  }
  let toward = normalize(bounced + up * max(${f(SALT_MIRROR.liftsOffSalt)} - dot(bounced, up), 0.0));
  return mix(sky, mirroredAlong(world, toward), held);
}

fn netUnder(bed: vec2f, deep: f32, metresPerPixel: f32, speed: f32, seconds: f32) -> f32 {
  let shows = smoothstep(0.03, 0.3, deep) * (1.0 - smoothstep(${f(L.net.until / 2)}, ${f(L.net.until)}, deep)) * stillSeen(${f(L.net.pixels)}, metresPerPixel);
  if (shows <= 0.0) {
    return 0.0;
  }
  return max(riverSkinBedFocus(bed, deep, metresPerPixel, Stir(0.0, speed), seconds) - 1.0, 0.0) * shows;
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
  let away = distance(frame.camera.xyz, in.world);
  let ground = groundBehind(in.clip);
  let ahead = normalize(in.along);
  let aside = normalize(cross(ahead, up));
  let metresPerPixel = away * 2.0 / frame.screen.y;
  let foot = levelFoot(footOn(-toEye, up, metresPerPixel), aside, ahead);
  let sunLight = sunLightAt(in.world, sun, frame.sun.w) * sunVisibility(in.world + up * 0.3, sun, SHADOW_STEPS_FAR);
  if (in.water.z < 0.0) {
    let sheet = fallingSheet(in.place.x, in.half, -in.water.z, in.water.x, in.ends.y, metresPerPixel, ahead, up, aside);
    let flow = sheet.flow;
    let glassy = glassyAt(-in.water.z, flow.white);
    let ripples = riverSkin(in.place, foot, Stir(0.0, in.water.x), seconds).slope;
    let n = normalize(mix(sheet.normal, rippledBy(up, vec3f(0.0), aside, ahead, ripples), glassy));
    let grazes = 1.0 - clamp(dot(n, toEye), 0.0, 1.0);
    let glance = mix(min(pow(max(grazes, 0.0), 4.0), ${f(L.mostMirror)}) * (1.0 - flow.white), min(0.03 + 0.97 * pow(max(grazes, 0.0), 5.0), ${f(L.mostMirror)}), glassy);
    let mirrored = skyAmbient(normalize(reflect(-toEye, n) + up * 0.15), sun) * ${f(L.mirrors)} + sunLight * pow(max(dot(reflect(-toEye, n), sun), 0.0), 60.0) * 0.6;
    let falling = mix(sheet.paint, ${vec3(L.deep)}, glassy) * whiteInLight(sunLight, skyAmbient(n, sun), dot(n, sun), dot(-toEye, sun));
    let covers = clamp(flow.covers * mix(mix(0.72, 0.95, glassy), 1.05, flow.white), 0.0, 1.0) * againstGround(ground, away);
    if (isBarelyThere(covers)) {
      discard;
      return vec4f(0.0);
    }
    return vec4f(mix(falling, mirrored, glance), covers);
  }
  let across = abs(in.place.x) / in.half;
  let depth = in.water.z * pow(max(1.0 - across * across, 0.0), ${f(RIVER_LAND.round)});
  let toBank = in.half - abs(in.place.x);
  let measured = max(metresOver(ground, in.world - frame.camera.xyz, up), 0.0);
  let standing = mix(min(depth, measured), depth, smoothstep(30.0, 60.0, away));
  let shore = shoreOf(in.world, measured, toBank, in.half, away, metresPerPixel, seconds);
  let bank = aside * sign(in.place.x);
  let speed = heldByBank(in.water.x, standing);
  let drift = driftOf(in.place, vec4f(in.water, in.half), in.ends.y);
  let current = riverSkin(drift.place, foot, Stir(0.0, speed), seconds);
  let rings = rippleWave(in.world, up, ahead * speed);
  let running = current.slope;
  let n = turnedToEye(lippedBy(rippledBy(up, rings.slope, aside, ahead, running), bank, shore.lip), toEye);
  let calm = rippledBy(up, rings.slope, aside, ahead, running * ${f(L.banks.calmer)});
  let edge = ${f(L.bankFoam)} * shore.laps * smoothstep(0.3, 1.2, in.water.x);
  let froth = frothCarried(drift.place, clamp(rapidFoam(drift.white, frothOn(current.froth, rings.crest)) + edge, 0.0, 1.0), foot, speed, seconds);
  let foam = froth.covers;
  let glance = min(0.03 + ${f(L.banks.shows)} * frame.mirror.z + 0.97 * glancingShare(max(dot(n, toEye), 0.0), 5.0, current.rough), ${f(L.mostMirror)});
  let streak = smoothstep(${f(L.streaks.from)}, ${f(L.streaks.full)}, current.froth) * ${f(L.streaks.light)} * clamp(speed, 0.4, 1.4);
  let bounced = reflect(-toEye, n);
  let mirrored = overBanks(in.world, up, reflect(-toEye, calm), skyAmbient(normalize(bounced + up * 0.15), sun) * ${f(L.mirrors)}, glance) * shore.mirrors + sunLight * sunOnWater(n, toEye, sun, current.rough) * ${f(L.glitter)};
  let paled = mix(mirrored, vec3f(dot(mirrored, vec3f(0.3, 0.5, 0.2))), frame.midnightDark.w * ${f(L.mirrorsPaleAtMidnight)});
  let lit = sunLight * max(dot(n, sun), 0.0) * 0.6 + skyAmbient(n, sun);
  let murk = murkOf(smoothstep(${f(L.murk.from)}, ${f(L.murk.full)}, speed) * ${f(L.murk.most)} * in.silt.a * (0.5 + current.froth), depth);
  let hides = lostBelow(standing, dot(up, toEye), ${f(L.hidesBedOver)} / (1.0 + ${f(MURK.hides)} * murk));
  let paint = mix(mix(${vec3(L.shallow)}, ${vec3(L.deep)}, smoothstep(0.1, 1.3, depth)), in.silt.rgb, murk);
  let foamed = mix(${vec3(L.foam)}, in.silt.rgb, ${f(L.silts.stainsFoam)} * in.silt.a * (1.0 - foam));
  let body = mix(paint * filmDarkens(hides), ${vec3(L.foam)}, streak) * lit;
  let bed = drift.place - vec2f(dot(toEye, aside), dot(toEye, ahead)) * 0.75 * measured / max(dot(toEye, up), 0.25);
  let net = netUnder(bed, measured, metresPerPixel, speed, seconds) * (1.0 - hides) * (1.0 - foam);
  let water = sunLight * net * ${f(L.net.light)} + lit * max(rings.crest, 0.0) * ${f(L.rings.light)} + mix(mix(body, paled, glance) * troughShade(rings.crest), foamed * whiteInLight(sunLight, skyAmbient(up, sun), dot(n, sun), dot(-toEye, sun)) * frothLit(froth, aside, ahead, up, sun), foam);
  let covers = max(max(coversBed(hides), glance), foam) * shore.covers * staysUntil(in.ends.x, across, current.froth);
  return vec4f(water, covers);
}
`;
