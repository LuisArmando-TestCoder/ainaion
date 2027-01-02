/** @central The sea seen from below. A pixel is under water when the point where its ray leaves the lens is, so the waterline sweeps across the picture instead of switching it. `shadeFromBelow` gives what such a pixel shows: the bed or a swimmer with light playing on it, or the rippling underside of the surface. Straight up the surface is a window that holds the whole sky, bent; outside that circle it is a mirror of the deep. Water between swallows red first and fills with its own light. UNDERWATER holds every knob. */
import { f } from './wgsl-values.ts';

export const UNDERWATER = {
  waterToAir: 1.333,
  dimsPerMetre: 0.16,
  scatters: 0.7,
  brightestSun: 14,
  waves: 1.3,
  swayPixels: 60,
  shaftSteps: 5,
  shaftReach: 9,
  shafts: 0.9,
  deepBelow: 3,
  lineHalfWidth: 0.004,
  lineShade: 0.55,
} as const;

export const UNDERWATER_WGSL = `
fn waterline(lens: vec3f) -> f32 {
  let away = abs(length(lens) - SEA_RADIUS);
  return 1.0 - ${f(UNDERWATER.lineShade)} * smoothstep(${f(UNDERWATER.lineHalfWidth)}, 0.0, away);
}

fn depthAt(p: vec3f) -> f32 {
  return max(SEA_RADIUS - length(p), 0.0);
}

fn lightShafts(lens: vec3f, direction: vec3f, path: f32, up: vec3f, sun: vec3f) -> f32 {
  let height = dot(up, sun);
  let reach = min(path, ${f(UNDERWATER.shaftReach)});
  var light = 0.0;
  for (var i = 0; i < ${UNDERWATER.shaftSteps}; i++) {
    let p = lens + direction * reach * (f32(i) + 0.5) / ${UNDERWATER.shaftSteps}.0;
    let below = depthAt(p);
    let over = sunEntersOver(p, up, below, sun) - frame.camera.xyz;
    light += max(seaSkinShaftFocusOnBall(frame.camera.xyz, over, up, below, 0.0, seaStir(), frame.camera.w) - 1.0, 0.0) * exp(-below * 0.35);
  }
  return light / ${UNDERWATER.shaftSteps}.0 * smoothstep(0.0, 0.3, height);
}

fn aboveTheWater(pixel: vec2i, p: vec3f, toward: vec3f, sun: vec3f, sway: vec2f) -> vec3f {
  let hit = tracedScene(p, toward);
  let swayed = clamp(pixel + vec2i(sway), vec2i(0), vec2i(frame.screen.xy) - vec2i(1));
  let sky = skyAt(swayed, SKY_FARTHEST);
  let far = farthestLight(p, toward, sun, pixelSpread(p), sunShown(1.0, sky.pastClouds));
  let light = sky.light + min(far.light + far.faint + auroraSeen(swayed), vec3f(${f(UNDERWATER.brightestSun)})) * sky.transmittance;
  return mix(light, hit.light, hit.found);
}

fn undersideOfTheSea(pixel: vec2i, p: vec3f, direction: vec3f, metres: f32, deep: vec3f, sun: vec3f) -> vec3f {
  let up = normalize(p);
  let skin = seaSkinOnBall(frame.camera.xyz, p - frame.camera.xyz, up, footOn(direction, up, metres * 2.0 / frame.screen.y), seaStir(), frame.camera.w);
  let slope = (skin.slope + rippleWave(p, up, vec3f(0.0)).slope) * ${f(UNDERWATER.waves)};
  let n = normalize(up - slope);
  let facing = select(-n, n, dot(direction, n) > 0.0);
  let hit = tracedScene(p, reflect(direction, facing));
  let kept = exp(-hit.metres * SEA_WATER.absorbs * 1.5) * hit.found;
  let mirrored = mix(deep, hit.light, kept * 0.7);
  let leaving = refract(direction, -facing, WATER_TO_AIR);
  if (dot(leaving, leaving) < 0.5) {
    return mirrored;
  }
  let reflectance = 0.02 + 0.98 * pow(1.0 - clamp(dot(leaving, facing), 0.0, 1.0), 5.0);
  let calm = refract(direction, -up, WATER_TO_AIR);
  if (dot(calm, calm) < 0.5) {
    return mix(unseenSky(p, normalize(leaving + up * 0.02), sun), mirrored, max(reflectance, 0.5));
  }
  let east = eastOf(up);
  let sway = vec2f(dot(slope, east), dot(slope, cross(up, east))) * ${f(UNDERWATER.swayPixels)} * frame.screen.y / 720.0;
  let outward = normalize(leaving + up * max(0.02 - dot(leaving, up), 0.0));
  return mix(aboveTheWater(pixel, p, outward, sun, sway), mirrored, reflectance);
}

fn shadeFromBelow(pixel: vec2i, lens: vec3f, direction: vec3f, seen: vec3f, limit: f32, sun: vec3f) -> vec3f {
  let up = normalize(lens);
  let ceiling = distance(seaCeiling(lens, direction), lens);
  let path = min(limit, ceiling);
  let daylight = sunLightAt(lens, sun, frame.sun.w) * max(dot(up, sun), 0.0) + skyAmbient(up, sun);
  let deepness = depthAt(lens + direction * min(path, 8.0) * 0.6);
  let dimmed = daylight * ${f(UNDERWATER.scatters)} * exp(-deepness * ${f(UNDERWATER.dimsPerMetre)});
  let tint = mix(SEA_WATER.shallow, SEA_WATER.deep, smoothstep(0.0, ${f(UNDERWATER.deepBelow)}, deepness)) * dimmed;
  let end = lens + direction * path;
  var light = seen * netOnBed(end, up, depthAt(end), path * 2.0 / frame.screen.y, sun) * exp(-depthAt(end) * SEA_WATER.absorbs * 0.6);
  if (limit > ceiling) {
    light = undersideOfTheSea(pixel, end, direction, path, tint, sun);
  }
  let absorbed = exp(-path * SEA_WATER.absorbs);
  let shafts = lightShafts(lens, direction, path, up, sun) * ${f(UNDERWATER.shafts)};
  return light * absorbed + tint * (1.0 + shafts) * (1.0 - absorbed);
}
`;
