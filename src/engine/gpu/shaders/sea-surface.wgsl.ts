/** @central What the composite and the film of the salt flat share about the surface of the water: where a ray meets the sea, the air in front of it as the sky pass left it, and the rings that feet, hulls and falling things draw. */
import { GRAVITY } from '../../gravity/pull.ts';
import { FALL_WAVES, HULL_WAVES, RIPPLE, RIPPLE_SLOTS, THRUST_WAKE } from '../../world/ripple-params.ts';
import { RING_LAW, RING_WAVES_WGSL } from '../../techniques/index.ts';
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
${RING_WAVES_WGSL}struct Ripple {
  place: vec4f,
  force: vec4f,
}
@group(0) @binding(${binding}) var<uniform> ripples: array<Ripple, ${RIPPLE_SLOTS}>;
const DRY_MARK_ABOVE = ${f((1 + DRY_MARK) / 2)};
const CREST_FROM_SIZE = 2.0;
const CREST_FULL_SIZE = 6.0;
const CREST_FOCUS = 0.45;
const HULL_CREST = 4.0;
const RING_REACHES = vec3f(${[RIPPLE, HULL_WAVES.push, HULL_WAVES.swell].map(({ middle }) => f(middle * RING_LAW.reaches)).join(', ')});

struct RippleWave { slope: vec3f, crest: f32, foam: f32 }

fn ringWave(ripple: Ripple, distance: f32, age: f32, size: f32) -> vec2f {
  let middle = ${f(RIPPLE.middle)};
  let soft = ringSoftly(distance, middle);
  let behind = ringsPassed(${f(RIPPLE.metresPerSecond)} * age, middle) - ringsPassed(distance, middle);
  let trails = behind / select(${f(RIPPLE.wide * RIPPLE.ahead)}, ${f(RIPPLE.wide * RIPPLE.crests)}, behind > 0.0);
  let high = ripple.force.x * ringHeight(distance, middle) * exp(-trails * trails) * smoothstep(0.0, ${f(RIPPLE.risesSeconds)}, age);
  let phase = behind * ${f((2 * Math.PI) / RIPPLE.wide)};
  return high * vec2f(${f((2 * Math.PI * RIPPLE.height) / RIPPLE.wide)} / soft * cos(phase), smoothstep(CREST_FROM_SIZE, CREST_FULL_SIZE, size) * sin(phase));
}

fn swellWave(ripple: Ripple, distance: f32) -> vec2f {
  let middle = ${f(HULL_WAVES.swell.middle)};
  let off = (ringsPassed(distance, middle) - ringsPassed(${f(HULL_WAVES.swell.metresPerSecond)} * ripple.place.w, middle)) / ${f(HULL_WAVES.swell.wide)};
  let high = ripple.force.x * ${f(HULL_WAVES.swell.height)} * ringHeight(distance, middle) * exp(-off * off);
  return high * vec2f(-2.0 * off / (${f(HULL_WAVES.swell.wide)} * ringSoftly(distance, middle)), HULL_CREST);
}

fn pushWave(ripple: Ripple, distance: f32) -> vec2f {
  let age = ripple.place.w;
  let k = ${f(GRAVITY)} * age * age / (4.0 * distance * distance);
  let share = k / ${f(HULL_WAVES.push.busiest)};
  let high = ripple.force.x * ${f(HULL_WAVES.push.height)} * ringHeight(distance, ${f(HULL_WAVES.push.middle)}) * share * share * exp(1.0 - share * share);
  let phase = k * distance;
  return high * vec2f(k * sin(phase), HULL_CREST * cos(phase));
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
  if (apart > ripple.force.w + ${f(RING_LAW.reaches)} * (wave + 0.5 * ripple.force.w) || abs(high) > ${f(2 * FALL_WAVES.level)}) {
    return RippleWave(vec3f(0.0), 0.0, 0.0);
  }
  let runs = sqrt(${f(GRAVITY)} * wave / 6.2831853);
  let flow = current * min(1.0, ${f(FALL_WAVES.carried)} * runs / max(length(current), 1e-3));
  let away = level * (max(apart - ripple.force.w, 1e-3) / apart);
  let still = runs * runs - dot(flow, flow);
  let along = dot(away, flow);
  let since = (sqrt(along * along + still * dot(away, away)) - along) / still;
  let beyond = runs * since;
  let middle = wave + 0.5 * ripple.force.w;
  let spread = ringsPassed(beyond, middle) * middle / runs;
  let wander = ${f(FALL_WAVES.wanders)} * (sin(1.7 * level.x / wave) + sin(2.3 * level.y / wave + 1.1) + sin(1.9 * level.z / wave + 2.4));
  let long = fallTrain(1.0, spread, wave, wander);
  let short = fallTrain(sqrt(1.0 / ${f(FALL_WAVES.shorter)}), spread, wave * ${f(FALL_WAVES.shorter)}, 1.7 - 1.3 * wander) * ${f(FALL_WAVES.fainter)};
  let stands = ripple.force.x * ${f(FALL_WAVES.steep)} * ringHeight(beyond, middle) * exp(-high * high / ${f(FALL_WAVES.level ** 2)});
  return RippleWave(normalize(away - flow * since + up * 1e-5) * stands * middle / ringSoftly(beyond, middle) * (long.x + short.x), stands * (long.y + short.y) * wave / 6.2831853 * HULL_CREST, 0.0);
}

struct Trail { nears: f32, age: f32, force: f32, spread: f32, off: vec3f }
const NO_TRAIL = Trail(1.0, 0.0, 0.0, 0.0, vec3f(0.0));

fn nearerTrail(nearest: Trail, i: i32, p: vec3f, up: vec3f, current: vec3f) -> Trail {
  let newer = ripples[i];
  let older = ripples[min(i + i32(newer.force.y), ${RIPPLE_SLOTS - 1})];
  let start = newer.place.xyz + current * newer.place.w;
  let back = older.place.xyz + current * older.place.w - start;
  let away = p - start;
  let share = clamp(dot(away, back) / max(dot(back, back), 1e-4), 0.0, 1.0);
  let apart = away - back * share;
  let off = apart - up * dot(apart, up);
  let node = mix(vec3f(newer.place.w, newer.force.xw), vec3f(older.place.w, older.force.xw), share);
  let nears = length(off) / (${f(THRUST_WAKE.dent.wider + 0.5)} + 2.0 * node.z + ${f(THRUST_WAKE.spreads * 1.6)} * node.x);
  if (nears >= nearest.nears || abs(dot(apart, up)) > ${f(RIPPLE.level)}) {
    return nearest;
  }
  return Trail(nears, node.x, node.y, node.z, off);
}

fn wakeWave(trail: Trail, up: vec3f) -> RippleWave {
  let middle = ${f(THRUST_WAKE.middle)};
  let far = length(trail.off);
  let out = trail.off / max(far, 1e-3);
  let aside = max(far - trail.spread, 0.0);
  let soft = ringSoftly(aside, middle);
  let behind = ringsPassed(${f(THRUST_WAKE.spreads)} * trail.age, middle) - ringsPassed(aside, middle);
  let trails = behind / select(${f(THRUST_WAKE.wide * THRUST_WAKE.ahead)}, ${f(THRUST_WAKE.wide * THRUST_WAKE.crests)}, behind > 0.0);
  let struck = frame.camera.w - trail.age;
  let feathers = sin(6.2831853 * (${f(THRUST_WAKE.feathers.perSecond)} * struck + 0.9 * aside / soft));
  let ends = 1.0 - smoothstep(0.7, 1.0, trail.nears);
  let high = trail.force * ${f(THRUST_WAKE.height)} * ringHeight(aside, middle) * exp(-trails * trails) * (1.0 + ${f(THRUST_WAKE.feathers.by)} * feathers) * smoothstep(0.02, 0.25, trail.age) * ends;
  let phase = behind * ${f((2 * Math.PI) / THRUST_WAKE.wide)} + 1.2;
  let inside = trail.spread + ${f(THRUST_WAKE.dent.wider)};
  let hollow = trail.force * ${f(THRUST_WAKE.dent.deep)} * exp(-far * far / (inside * inside) - trail.age / ${f(THRUST_WAKE.dent.seconds)});
  let churned = trail.spread + 0.08 + ${f(THRUST_WAKE.foam.widens)} * sqrt(trail.age);
  let lane = vec3f(dot(trail.off, vec3f(0.577)) * ${f(THRUST_WAKE.foam.streaks)}, struck * 4.5, far * 9.0);
  let streaks = smoothstep(-0.25, 0.2, gradientNoise3(lane, 161u) + 0.6 * gradientNoise3(lane * vec3f(2.7, 4.1, 2.7), 162u));
  let churn = (1.0 - smoothstep(0.3 * churned, churned, far)) * exp(-trail.age / ${f(THRUST_WAKE.foam.lasts)}) * mix(1.0, 0.12 + 0.88 * streaks, smoothstep(0.0, 0.35, trail.age));
  let breaks = smoothstep(0.02, 0.07, high * sin(phase)) * exp(-trail.age / ${f(THRUST_WAKE.foam.edges)});
  let slope = high * ${f((2 * Math.PI) / THRUST_WAKE.wide)} / soft * cos(phase) + 2.0 * far / (inside * inside) * hollow;
  return RippleWave(out * slope * far / (far + 0.05), (high * sin(phase) - hollow) * HULL_CREST, clamp(${f(THRUST_WAKE.foam.most)} * sqrt(trail.force) * churn + breaks, 0.0, 1.0));
}

fn rippleWave(p: vec3f, up: vec3f, current: vec3f) -> RippleWave {
  var wave = RippleWave(vec3f(0.0), 0.0, 0.0);
  var trail = NO_TRAIL;
  let count = i32(frame.screen.w);
  for (var i = 0; i < min(count, ${RIPPLE_SLOTS}); i++) {
    let ripple = ripples[i];
    if (ripple.force.z > 3.5) {
      trail = nearerTrail(trail, i, p, up, current);
      continue;
    }
    if (ripple.force.z > 2.5) {
      let fall = fallWave(ripple, p, up, current);
      wave.slope += fall.slope;
      wave.crest += fall.crest;
      continue;
    }
    let size = ripple.force.y;
    let age = ripple.place.w / sqrt(size);
    let outward = (p - ripple.place.xyz - current * ripple.place.w) / size;
    let high = dot(outward, up);
    let across = outward - up * high;
    let distance = max(length(across), 1e-3);
    if (abs(high) > ${f(RIPPLE.level)} || distance > RING_REACHES[u32(ripple.force.z)]) {
      continue;
    }
    var ring: vec2f;
    if (ripple.force.z > 1.5) {
      ring = swellWave(ripple, distance);
    } else if (ripple.force.z > 0.5) {
      ring = pushWave(ripple, distance);
    } else {
      ring = ringWave(ripple, distance, age, size);
    }
    wave.slope += across * ring.x / ringSoftly(distance, ${f(RIPPLE.middle)});
    wave.crest += ring.y;
  }
  if (trail.nears < 1.0) {
    let wake = wakeWave(trail, up);
    wave.slope += wake.slope;
    wave.crest += wake.crest;
    wave.foam = wake.foam;
  }
  return wave;
}
`;
