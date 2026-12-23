/** @central Saturn seen from one of its moons, which is what this planet is. RING_BANDS holds the measured edges and optical depths of the real rings in kilometres from Saturn's centre, and the planet rides the Encke gap in the A ring. SATURN sets the one scale that turns kilometres into metres here. `ringOpticalDepth` says how thick the rings are at a radius, `ringLight` how bright a layer of that thickness looks when the sun and the eye are on the same side or on opposite sides, and `driftSpeed` how fast ring matter slides past the planet, by Kepler's third law. The WGSL twins are held to these by npm run verify:gpu. */
import { DAY_SECONDS, SKY_FRAME } from './sky.ts';
import { add, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const SATURN = {
  metresPerKilometre: 5,
  orbitKilometres: 133584,
  equatorKilometres: 60268,
  poleShare: 0.902,
  gapHalfKilometres: 161,
  bearingDegrees: -58,
  albedo: 0.62,
  backscatter: { share: 0.596, g: 0.5 },
  forwardScatter: { share: 0.404, g: -0.5 },
  wakeMetres: 46,
  wakeFadesOver: 14000,
  ringTint: [1, 0.86, 0.68],
  dustTint: [0.2, 0.15, 0.12],
  cloudTint: [0.95, 0.8, 0.55],
  bandTint: [0.6, 0.4, 0.22],
  brightness: 1.05,
} as const;

export const RING_GRAIN = {
  octaves: 5,
  narrowestMetres: 26,
  widensBy: 5.5,
  strength: 1.5,
  clumpLength: 38,
  reweavesEverySeconds: 110,
} as const;

type RingBand = readonly [inner: number, outer: number, depth: number];

export const RING_BANDS: readonly RingBand[] = [
  [74491, 91975, 0.12],
  [91975, 99000, 1.3],
  [99000, 104000, 2.2],
  [104000, 110000, 3],
  [110000, 117500, 2.4],
  [117930, 122050, 0.12],
  [122050, 136487, 0.6],
  [136522, 136770, 0.6],
  [139826, 140612, 0.1],
];

const SECONDS_PER_ORBIT = DAY_SECONDS;
const TAU = 2 * Math.PI;
const bearing = (SATURN.bearingDegrees * Math.PI) / 180;

export const TO_SATURN: Vec3 = normalize(add(scale(SKY_FRAME.home, Math.cos(bearing)), scale(SKY_FRAME.west, Math.sin(bearing))));
export const RING_AHEAD: Vec3 = normalize(cross(SKY_FRAME.axis, scale(TO_SATURN, -1)));
export const ORBIT_METRES = SATURN.orbitKilometres * SATURN.metresPerKilometre;

const smoothstep = (from: number, to: number, value: number): number => {
  const share = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};

export function ringOpticalDepth(kilometres: number, blur: number): number {
  const reach = Math.max(blur, 1);
  return RING_BANDS.reduce((sum, [inner, outer, depth]) => sum + depth * smoothstep(inner - reach, inner + reach, kilometres) * (1 - smoothstep(outer - reach, outer + reach, kilometres)), 0);
}

export function ringLight(depth: number, sunSlope: number, eyeSlope: number, sameSide: boolean): number {
  if (sameSide) return (sunSlope / (sunSlope + eyeSlope)) * (1 - Math.exp(-depth * (1 / sunSlope + 1 / eyeSlope)));
  const apart = Math.abs(eyeSlope - sunSlope) < 1e-3 ? 1e-3 : eyeSlope - sunSlope;
  const eye = sunSlope + apart;
  return Math.max(0, (sunSlope / apart) * (Math.exp(-depth / eye) - Math.exp(-depth / sunSlope)));
}

export function driftSpeed(offsetMetres: number): number {
  const radius = ORBIT_METRES + offsetMetres;
  return ((radius * TAU) / SECONDS_PER_ORBIT) * ((ORBIT_METRES / radius) ** 1.5 - 1);
}

const f = (value: number): string => value.toFixed(8);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const KM = SATURN.metresPerKilometre;
const GAP = SATURN.gapHalfKilometres * KM;
const WAKE_LENGTH = 3 * Math.PI * GAP;

export const SATURN_WGSL = `
const TO_SATURN = ${vec3(TO_SATURN)};
const RING_NORMAL = ${vec3(SKY_FRAME.axis)};
const RING_AHEAD = ${vec3(RING_AHEAD)};
const ORBIT_METRES = ${f(ORBIT_METRES)};
const RING_COUNT = ${RING_BANDS.length};
const RING_BANDS = array<vec3f, RING_COUNT>(${RING_BANDS.map(vec3).join(', ')});

fn ringOpticalDepth(kilometres: f32, blur: f32) -> f32 {
  let reach = max(blur, 1.0);
  var depth = 0.0;
  for (var i = 0; i < RING_COUNT; i++) {
    let band = RING_BANDS[i];
    depth += band.z * smoothstep(band.x - reach, band.x + reach, kilometres) * (1.0 - smoothstep(band.y - reach, band.y + reach, kilometres));
  }
  return depth;
}

fn ringLight(depth: f32, sunSlope: f32, eyeSlope: f32, sameSide: bool) -> f32 {
  if (sameSide) {
    return sunSlope / (sunSlope + eyeSlope) * (1.0 - exp(-depth * (1.0 / sunSlope + 1.0 / eyeSlope)));
  }
  let apart = select(eyeSlope - sunSlope, 1e-3, abs(eyeSlope - sunSlope) < 1e-3);
  return max(0.0, sunSlope / apart * (exp(-depth / (sunSlope + apart)) - exp(-depth / sunSlope)));
}

fn driftSpeed(offset: f32) -> f32 {
  let root = sqrt(1.0 + offset / ORBIT_METRES);
  return -offset * ${f(TAU / SECONDS_PER_ORBIT)} * (root * root + root + 1.0) / (root * (root + 1.0));
}
`;

export const SATURN_SKY_WGSL = `
const SATURN_RADIUS = ${f(SATURN.equatorKilometres * KM)};
const RING_ALBEDO = ${f(SATURN.albedo)};

struct RingSpot {
  offset: f32,
  along: f32,
}

struct RingLook {
  light: vec3f,
  passes: f32,
}

fn ringSpot(p: vec3f) -> RingSpot {
  let outward = -dot(p, TO_SATURN);
  let ahead = dot(p, RING_AHEAD);
  let radius = length(vec2f(ORBIT_METRES + outward, ahead));
  let offset = (outward * (2.0 * ORBIT_METRES + outward) + ahead * ahead) / (radius + ORBIT_METRES);
  return RingSpot(offset, atan2(ahead, ORBIT_METRES + outward) * ORBIT_METRES);
}

fn ringPhase(cosine: f32) -> f32 {
  return 4.0 * PI * (${f(SATURN.backscatter.share)} * henyeyGreenstein(cosine, -${f(SATURN.backscatter.g)}) + ${f(SATURN.forwardScatter.share)} * henyeyGreenstein(cosine, ${f(-SATURN.forwardScatter.g)}));
}

fn ringGrain(spot: RingSpot, across: f32, lengthwise: f32, seconds: f32) -> f32 {
  var grain = 0.0;
  var width = ${f(RING_GRAIN.narrowestMetres)};
  let drift = driftSpeed(spot.offset);
  let beat = seconds / ${f(RING_GRAIN.reweavesEverySeconds)};
  for (var octave = 0; octave < ${RING_GRAIN.octaves}; octave++) {
    let sharp = 1.0 - smoothstep(0.25, 0.9, across / width);
    if (sharp > 0.0) {
      let place = spot.offset / width + 0.37;
      var woven = 0.7 * gradientNoise3(vec3f(place, f32(octave) * 7.3 + 0.41, 0.63), 201u);
      let reach = width * ${f(RING_GRAIN.clumpLength)};
      let clumped = 1.0 - smoothstep(0.25, 0.9, lengthwise / reach);
      if (clumped > 0.0) {
        for (var weave = 0; weave < 2; weave++) {
          let turn = beat + 0.5 * f32(weave) + 0.21 * f32(octave);
          let since = (fract(turn) - 0.5) * ${f(RING_GRAIN.reweavesEverySeconds)};
          let strength = 1.0 - abs(2.0 * fract(turn) - 1.0);
          let carried = (spot.along - drift * since) / reach;
          woven += clumped * strength * gradientNoise3(vec3f(place, carried, f32(octave) * 3.7), 211u + bitcast<u32>(i32(floor(turn))) * 2u + u32(weave));
        }
      }
      grain += woven * sharp;
    }
    width *= ${f(RING_GRAIN.widensBy)};
  }
  return grain;
}

fn ringThickness(spot: RingSpot, across: f32, grain: f32) -> f32 {
  let kilometres = (ORBIT_METRES + spot.offset) / ${f(KM)};
  let bands = ringOpticalDepth(kilometres, across / ${f(KM)});
  if (bands < 1e-4) {
    return 0.0;
  }
  let trailing = select(-spot.along, spot.along, spot.offset < 0.0);
  let wake = select(0.0, ${f(SATURN.wakeMetres)} * exp(-trailing / ${f(SATURN.wakeFadesOver)}) * sin(trailing * ${f(TAU / WAKE_LENGTH)}), trailing > 0.0);
  let edge = ${f(GAP)} + wake;
  let soft = max(across, 6.0);
  let open = smoothstep(edge - soft, edge + soft, abs(spot.offset));
  return max(bands * open * exp(${f(RING_GRAIN.strength)} * grain), rubbleThickness(spot.along, grain) * (1.0 - open));
}

fn saturnHit(origin: vec3f, direction: vec3f) -> vec2f {
  let stretch = ${f(1 / SATURN.poleShare - 1)};
  let seat = origin / SATURN_RADIUS - TO_SATURN * (ORBIT_METRES / SATURN_RADIUS);
  let start = seat + RING_NORMAL * dot(seat, RING_NORMAL) * stretch;
  let along = direction + RING_NORMAL * dot(direction, RING_NORMAL) * stretch;
  let a = dot(along, along);
  let b = dot(start, along);
  let nearest = start - along * (b / a);
  let inside = 1.0 - dot(nearest, nearest);
  if (inside < 0.0 || b > 0.0) {
    return vec2f(-1.0, inside);
  }
  return vec2f((-b / a - sqrt(inside / a)) * SATURN_RADIUS, inside);
}

fn ringsAt(origin: vec3f, direction: vec3f, sun: vec3f, sunLight: vec3f, seconds: f32, pixel: f32, nearest: f32) -> RingLook {
  let height = dot(origin, RING_NORMAL);
  let slope = dot(direction, RING_NORMAL);
  let clear = RingLook(vec3f(0.0), 1.0);
  if (height * slope >= 0.0 || abs(slope) < 1e-6) {
    return clear;
  }
  let far = -height / slope;
  if (nearest > 0.0 && far > nearest) {
    return clear;
  }
  let p = origin + direction * far;
  let spot = ringSpot(p);
  let outward = normalize(p - TO_SATURN * ORBIT_METRES);
  let level = normalize(direction - RING_NORMAL * slope);
  let radial = abs(dot(level, outward));
  let spread = far * pixel;
  let deep = min(spread / abs(slope), 1e7);
  let across = deep * radial + spread;
  let grain = ringGrain(spot, across, deep * sqrt(max(1.0 - radial * radial, 0.0)) + spread, seconds);
  let depth = ringThickness(spot, across, grain);
  let ice = mix(${vec3(SATURN.dustTint)}, ${vec3(SATURN.ringTint)}, smoothstep(-0.55, 0.5, grain));
  let sunSlope = max(abs(dot(sun, RING_NORMAL)), 0.02);
  let eyeSlope = max(abs(slope), 0.004);
  let sameSide = height * dot(sun, RING_NORMAL) > 0.0;
  let shadow = saturnHit(p, sun);
  let sunlit = select(1.0, 1.0 - smoothstep(0.0, 0.03, shadow.y), shadow.x > 0.0);
  let scattered = ringLight(depth, sunSlope, eyeSlope, sameSide) * ringPhase(dot(direction, sun)) * RING_ALBEDO * 0.25;
  let softened = RING_ALBEDO * 0.12 * (1.0 - exp(-depth / eyeSlope)) * select(exp(-depth), 1.0, sameSide);
  let light = ice * sunLight * (scattered + softened) * sunlit * ${f(SATURN.brightness)};
  return RingLook(light, exp(-depth / eyeSlope));
}

fn saturnSurface(origin: vec3f, direction: vec3f, hit: vec2f, sun: vec3f, sunLight: vec3f, pixel: f32) -> vec3f {
  let p = (origin + direction * hit.x) / SATURN_RADIUS - TO_SATURN * (ORBIT_METRES / SATURN_RADIUS);
  let latitude = dot(p, RING_NORMAL);
  let flattened = 1.0 / ${f(SATURN.poleShare ** 2)};
  let normal = normalize(p + RING_NORMAL * latitude * (flattened - 1.0));
  let swirl = 0.012 * gradientNoise3(vec3f(dot(p, RING_AHEAD) * 5.0, latitude * 30.0, dot(p, TO_SATURN) * 5.0), 221u);
  let belts = gradientNoise3(vec3f((latitude + swirl) * 9.0, 0.3, 0.7), 222u) + 0.5 * gradientNoise3(vec3f((latitude + swirl) * 27.0, 0.8, 0.2), 223u);
  let color = mix(${vec3(SATURN.cloudTint)}, ${vec3(SATURN.bandTint)}, smoothstep(-0.45, 0.45, belts));
  let facing = dot(normal, sun);
  let toward = max(dot(normal, -direction), 0.0);
  let daylight = max(facing, 0.0) / (max(facing, 0.0) + 0.35 * toward + 0.12) * smoothstep(-0.04, 0.16, facing);
  let rise = -latitude / dot(sun, RING_NORMAL);
  let crossing = p + sun * rise;
  let kilometres = length(crossing) * ${f(SATURN.equatorKilometres)};
  let ringShade = select(1.0, exp(-ringOpticalDepth(kilometres, 120.0) / max(abs(dot(sun, RING_NORMAL)), 0.05)), rise > 0.0);
  let edge = smoothstep(0.0, max(pixel * 8.0, 0.002), hit.y);
  return color * sunLight * daylight * mix(0.06, 1.0, ringShade) * edge * ${f(SATURN.brightness)} * 0.85;
}
`;
