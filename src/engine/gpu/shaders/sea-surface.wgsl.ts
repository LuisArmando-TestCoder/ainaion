/** @central What the composite and the film of the salt flat share about the surface of the water: where a ray meets the sea, the air in front of it as the sky pass left it, and the rings that feet, hulls and falling things draw. */
import { GRAVITY } from '../../gravity/pull.ts';
import { FALL_WAVES, HULL_WAVES, RIPPLE, RIPPLE_SLOTS } from '../../world/ripple-params.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { DRY_MARK } from './rowboat.wgsl.ts';
import { UNDERWATER } from './underwater.wgsl.ts';
import { f } from './wgsl-values.ts';

export const SKY_DOWNSCALE = 2;
export const SKY = { atmosphereSteps: 16, nearAtmosphereSteps: 4, nearAtmosphereReach: 400, cloudSteps: 24, cloudLightSteps: 5, farthest: 60000 };

export const SEA_WGSL = `
${CUT_WGSL}
const LENS_METRES = 0.12;
const WATER_TO_AIR = ${f(UNDERWATER.waterToAir)};
const SKY_FARTHEST = ${SKY.farthest.toFixed(1)};

fn seaCeiling(lens: vec3f, direction: vec3f) -> vec3f {
  return lens + direction * max(raySphere(lens, direction, SEA_RADIUS).y, 0.01);
}

fn lensMetres(origin: vec3f, direction: vec3f) -> f32 {
  return max(entryMetres(origin, direction), LENS_METRES);
}

fn isUnderSea(lens: vec3f) -> bool {
  return !isMirrored() && length(lens) < SEA_RADIUS;
}

fn seaLimit(origin: vec3f, direction: vec3f, limit: f32) -> f32 {
  if (isMirrored()) {
    return limit;
  }
  let start = lensMetres(origin, direction);
  let entry = origin + direction * start;
  let sea = raySphere(entry, direction, SEA_RADIUS);
  return select(limit, start + sea.x, length(entry) > SEA_RADIUS && sea.x > 0.0 && start + sea.x < min(limit, 1e8));
}
`;

export const SKY_AT_WGSL = `
struct Sky {
  light: vec3f,
  transmittance: vec3f,
  pastClouds: f32,
}

fn skyAt(pixel: vec2i, limit: f32) -> Sky {
  let extent = vec2i(textureDimensions(skyLight)) - vec2i(1);
  let position = (vec2f(pixel) + vec2f(0.5)) / ${SKY_DOWNSCALE}.0 - vec2f(0.5);
  let base = vec2i(floor(position));
  let blend = position - floor(position);
  var sky = Sky(vec3f(0.0), vec3f(0.0), 0.0);
  var total = 0.0;
  for (var k = 0; k < 4; k++) {
    let corner = vec2i(k & 1, k >> 1);
    let texel = clamp(base + corner, vec2i(0), extent);
    let light = textureLoad(skyLight, texel, 0);
    let across = mix(1.0 - blend.x, blend.x, f32(corner.x));
    let down = mix(1.0 - blend.y, blend.y, f32(corner.y));
    let weight = (across * down + 1e-3) / (0.02 + abs(light.a - limit) / max(limit, 1e-3));
    sky.light += light.rgb * weight;
    let passes = textureLoad(skyTransmittance, texel, 0);
    sky.transmittance += passes.rgb * weight;
    sky.pastClouds += passes.a * weight;
    total += weight;
  }
  return Sky(sky.light / total, sky.transmittance / total, sky.pastClouds / total);
}

`;

export const ringsWgsl = (binding = 8): string => `
struct Ripple {
  place: vec4f,
  force: vec4f,
}
@group(0) @binding(${binding}) var<uniform> ripples: array<Ripple, ${RIPPLE_SLOTS}>;
const DRY_MARK_ABOVE = ${f((1 + DRY_MARK) / 2)};
const RIPPLE_SPEED = ${RIPPLE.metresPerSecond.toFixed(3)};
const RIPPLE_HEIGHT = 0.0035;
const CREST_FROM_SIZE = 2.0;
const CREST_FULL_SIZE = 6.0;
const CREST_FOCUS = 0.45;
const HULL_CREST = 4.0;

struct RippleWave { slope: vec3f, crest: f32 }

fn hullWave(ripple: Ripple, distance: f32) -> vec2f {
  let age = ripple.place.w;
  let near = 1.0 / sqrt(1.0 + distance);
  if (ripple.force.z > 1.5) {
    let width = ${f(HULL_WAVES.swell.wide)} + ${f(HULL_WAVES.swell.widens)} * age;
    let off = (distance - ${f(HULL_WAVES.swell.metresPerSecond)} * age) / width;
    let rise = ripple.force.x * near * exp(-off * off - age * ${f(HULL_WAVES.swell.fades)}) * ${f(HULL_WAVES.swell.height)};
    return vec2f(-2.0 * off / width * rise, rise);
  }
  let k = ${f(GRAVITY)} * age * age / (4.0 * distance * distance);
  let share = k / ${f(HULL_WAVES.push.busiest)};
  let rise = ripple.force.x * near * share * share * exp(1.0 - share * share - age * ${f(HULL_WAVES.push.fades)}) * ${f(HULL_WAVES.push.height)};
  let phase = k * distance;
  return vec2f(k * sin(phase), cos(phase)) * rise;
}

fn fallTrain(slowness: f32, since: f32, wave: f32, wander: f32) -> vec2f {
  let k = 6.2831853 / wave;
  let phase = sqrt(${f(GRAVITY)} * k) * (since * slowness - frame.camera.w) + wander;
  let crest = exp(sin(phase) - 1.0);
  return vec2f(crest * cos(phase), crest - 0.45);
}

fn fallWave(ripple: Ripple, p: vec3f, up: vec3f, current: vec3f) -> RippleWave {
  let wave = ripple.force.y;
  let off = p - ripple.place.xyz;
  let high = dot(off, up);
  let level = off - up * high;
  let apart = max(length(level), 1e-3);
  if (apart > ripple.force.w + ${f(FALL_WAVES.reaches)} * wave || abs(high) > ${f(2 * FALL_WAVES.level)}) {
    return RippleWave(vec3f(0.0), 0.0);
  }
  let runs = sqrt(${f(GRAVITY)} * wave / 6.2831853);
  let flow = current * min(1.0, ${f(FALL_WAVES.carried)} * runs / max(length(current), 1e-3));
  let away = level * (max(apart - ripple.force.w, 1e-3) / apart);
  let still = runs * runs - dot(flow, flow);
  let along = dot(away, flow);
  let since = (sqrt(along * along + still * dot(away, away)) - along) / still;
  let spread = runs * since / wave;
  let wander = ${f(FALL_WAVES.wanders)} * (sin(1.7 * level.x / wave) + sin(2.3 * level.y / wave + 1.1) + sin(1.9 * level.z / wave + 2.4));
  let long = fallTrain(1.0, since, wave, wander);
  let short = fallTrain(sqrt(1.0 / ${f(FALL_WAVES.shorter)}), since, wave * ${f(FALL_WAVES.shorter)}, 1.7 - 1.3 * wander) * ${f(FALL_WAVES.fainter)};
  let fade = ripple.force.x * ${f(FALL_WAVES.steep)} * exp(-spread / ${f(FALL_WAVES.fades)} - high * high / ${f(FALL_WAVES.level ** 2)}) / sqrt(1.0 + spread) * (1.0 - smoothstep(0.7, 1.0, (apart - ripple.force.w) / (${f(FALL_WAVES.reaches)} * wave)));
  return RippleWave(normalize(away - flow * since + up * 1e-5) * fade * (long.x + short.x), fade * (long.y + short.y) * wave / 6.2831853 * HULL_CREST);
}

fn rippleWave(p: vec3f, up: vec3f, current: vec3f) -> RippleWave {
  var wave = RippleWave(vec3f(0.0), 0.0);
  let count = i32(frame.screen.w);
  for (var i = 0; i < min(count, ${RIPPLE_SLOTS}); i++) {
    let ripple = ripples[i];
    if (ripple.force.z > 2.5) {
      let fall = fallWave(ripple, p, up, current);
      wave.slope += fall.slope;
      wave.crest += fall.crest;
      continue;
    }
    let size = ripple.force.y;
    let age = ripple.place.w / sqrt(size);
    let outward = (p - ripple.place.xyz - current * ripple.place.w) / size;
    let across = outward - up * dot(outward, up);
    let distance = max(length(across), 1e-3);
    if (ripple.force.z > 0.5) {
      if (distance < 1.0 + age * ${f(HULL_WAVES.swell.metresPerSecond)}) {
        let hull = hullWave(ripple, distance);
        wave.slope += (across / distance) * hull.x;
        wave.crest += hull.y * HULL_CREST;
      }
      continue;
    }
    let front = RIPPLE_SPEED * age;
    let behind = front - distance;
    let spacing = 0.28 + 0.16 * distance;
    let width = 0.25 + 0.5 * front;
    let ring = exp(-(behind * behind) / (width * width)) * step(-0.5 * spacing, behind);
    let fade = ripple.force.x * exp(-age * 0.7) / (1.0 + distance * 0.9);
    let k = 6.2831853 / spacing;
    wave.slope += (across / distance) * RIPPLE_HEIGHT * fade * ring * k * cos(behind * k);
    wave.crest += smoothstep(CREST_FROM_SIZE, CREST_FULL_SIZE, size) * fade * ring * sin(behind * k);
  }
  return wave;
}
`;
