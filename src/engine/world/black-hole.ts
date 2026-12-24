/** @central The black hole far beyond Saturn's rings. Lengths are in its own horizon radii. A light ray is bent by the exact pull of the Schwarzschild metric on light, `a = -1.5 h² x / r⁵`, stepped by `bentRay` on the CPU and by its WGSL twin on the GPU: rays that pass closer than 2.598 fall in and leave the shadow, the rest cross a thin disk of glowing gas once, twice or more and draw the ring over and under the hole. The gas turns by Kepler's law, so the side coming towards us is brighter. */
import { add, cross, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { SKY_FRAME } from './sky.ts';

export const BLACK_HOLE = {
  bearingDegrees: 50,
  aboveRingsDegrees: 6,
  distance: 58,
  tiltDegrees: 5,
  rollDegrees: -14,
  diskFrom: 3,
  diskTo: 13,
  reach: 16,
  steps: 72,
  firstStep: 0.09,
  brightness: 9,
  gasOpacity: 0.85,
  turnsPerSecond: 0.35,
  reweavesEverySeconds: 40,
  haloStrength: 0.05,
  haloTint: [0.55, 0.7, 1],
} as const;

export const CRITICAL_IMPACT = Math.sqrt(27) / 2;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export interface BentRay {
  readonly captured: boolean;
  readonly direction: Vec3;
}

export function bentRay(from: Vec3, toward: Vec3, reach: number = BLACK_HOLE.reach): BentRay {
  let x = from;
  let v = toward;
  const spin = cross(from, toward);
  const pull = -1.5 * dot(spin, spin);
  for (let i = 0; i < BLACK_HOLE.steps; i++) {
    const r = length(x);
    if (r < 1) return { captured: true, direction: v };
    if (r > reach + 0.5 && dot(x, v) > 0) break;
    const step = BLACK_HOLE.firstStep * r;
    const half = add(v, scale(x, (pull / r ** 5) * step * 0.5));
    x = add(x, scale(half, step));
    v = add(half, scale(x, (pull / length(x) ** 5) * step * 0.5));
  }
  return { captured: false, direction: normalize(v) };
}

const bearing = radians(BLACK_HOLE.bearingDegrees);
const level = add(scale(SKY_FRAME.home, Math.cos(bearing)), scale(SKY_FRAME.west, Math.sin(bearing)));
const above = radians(BLACK_HOLE.aboveRingsDegrees);
export const TO_BLACK_HOLE: Vec3 = normalize(add(scale(level, Math.cos(above)), scale(SKY_FRAME.axis, Math.sin(above))));

const side = normalize(cross(SKY_FRAME.axis, TO_BLACK_HOLE));
const over = cross(TO_BLACK_HOLE, side);
const tilt = radians(BLACK_HOLE.tiltDegrees);
const roll = radians(BLACK_HOLE.rollDegrees);
const upright = add(scale(over, Math.cos(roll)), scale(side, Math.sin(roll)));
export const DISK_NORMAL: Vec3 = normalize(add(scale(upright, Math.cos(tilt)), scale(TO_BLACK_HOLE, -Math.sin(tilt))));

const f = (value: number): string => value.toFixed(6);
const vec3 = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;
const B = BLACK_HOLE;

const marchWgsl = (toward: string, captured: string, crossing: string): string => `
  var x = origin;
  var v = ${toward};
  let spin = cross(origin, ${toward});
  let pull = -1.5 * dot(spin, spin);
  for (var i = 0; i < ${B.steps}; i++) {
    let r = length(x);
    if (r < 1.0) {
      return ${captured};
    }
    if (r > ${f(B.reach + 0.5)} && dot(x, v) > 0.0) {
      break;
    }
    let stride = ${f(B.firstStep)} * r;
    let half = v + x * (pull / pow(max(r, 0.0), 5.0) * stride * 0.5);
    let before = x;
    x += half * stride;
    v = half + x * (pull / pow(length(x), 5.0) * stride * 0.5);${crossing}
  }`;

export const BENT_RAY_WGSL = `
fn bentRay(origin: vec3f, toward: vec3f) -> vec4f {${marchWgsl('toward', 'vec4f(v, 1.0)', '')}
  return vec4f(normalize(v), 0.0);
}
`;

const CROSSING = `
    let above = dot(before, DISK_NORMAL);
    let below = dot(x, DISK_NORMAL);
    if (above * below < 0.0) {
      let gas = diskGas(mix(before, x, above / (above - below)), normalize(half), seconds);
      light += gas.rgb * passes;
      passes *= 1.0 - gas.a;
    }`;

export const BLACK_HOLE_WGSL = `
const TO_BLACK_HOLE = ${vec3(TO_BLACK_HOLE)};
const DISK_NORMAL = ${vec3(DISK_NORMAL)};
const HOLE_WINDOW = ${f(Math.cos(Math.atan(B.reach / B.distance)))};

struct HoleSky {
  light: vec3f,
  passes: f32,
  direction: vec3f,
}

fn heatColor(heat: f32) -> vec3f {
  return vec3f(1.0, 0.8 * pow(max(heat, 0.0), 1.6), 0.75 * pow(max(heat, 0.0), 4.0)) * pow(max(heat, 0.0), 4.5);
}

fn diskGas(p: vec3f, travel: vec3f, seconds: f32) -> vec4f {
  let r = length(p);
  if (r < ${f(B.diskFrom)} || r > ${f(B.diskTo)}) {
    return vec4f(0.0);
  }
  let first = normalize(cross(DISK_NORMAL, vec3f(0.31, 0.77, 0.55)));
  let second = cross(DISK_NORMAL, first);
  let angle = atan2(dot(p, second), dot(p, first));
  let turning = ${f(B.turnsPerSecond * 5.2 * 2 * Math.PI)} * pow(max(r, 0.0), -1.5);
  var streaks = 0.0;
  for (var weave = 0; weave < 2; weave++) {
    let turn = seconds / ${f(B.reweavesEverySeconds)} + 0.5 * f32(weave);
    let at = angle - turning * (fract(turn) - 0.5) * ${f(B.reweavesEverySeconds)};
    let strength = 1.0 - abs(2.0 * fract(turn) - 1.0);
    streaks += strength * (gradientNoise3(vec3f(r * 3.1, cos(at) * 1.6, sin(at) * 1.6), 231u + u32(weave)) + 0.6 * gradientNoise3(vec3f(r * 9.0, cos(at) * 2.4, sin(at) * 2.4), 233u + u32(weave)));
  }
  let u = 1.0 / r;
  let warmth = pow(max(max(pow(max(u, 0.0), 3.0) * (1.0 - sqrt(${f(B.diskFrom * 0.97)} * u)), 0.0) / 0.00305, 0.0), 0.25);
  let speed = sqrt(0.5 / (r - 1.0));
  let gasMoves = normalize(cross(DISK_NORMAL, p)) * speed;
  let shift = sqrt(max(1.0 - 1.5 * u, 0.01)) / (1.0 + dot(gasMoves, travel));
  let edge = smoothstep(${f(B.diskFrom)}, ${f(B.diskFrom + 0.35)}, r) * (1.0 - smoothstep(${f(B.diskTo * 0.45)}, ${f(B.diskTo)}, r));
  let gas = edge * clamp(0.75 + 0.9 * streaks, 0.05, 1.4);
  let seen = warmth * mix(1.0, shift, 0.75);
  return vec4f(heatColor(clamp(seen, 0.0, 1.35)) * gas * ${f(B.brightness)}, clamp(gas * ${f(B.gasOpacity)}, 0.0, 1.0));
}

fn holeSky(direction: vec3f, seconds: f32) -> HoleSky {
  let ahead = dot(direction, TO_BLACK_HOLE);
  let aside = direction - TO_BLACK_HOLE * ahead;
  let apart = length(aside);
  if (ahead <= 0.0) {
    return HoleSky(vec3f(0.0), 1.0, direction);
  }
  let impact = max(apart / ahead * ${f(B.distance)}, 1e-4);
  let halo = ${vec3(B.haloTint)} * ${f(B.haloStrength)} * exp(-impact / 7.0) * smoothstep(2.0, 5.0, impact);
  if (ahead < HOLE_WINDOW) {
    let eased = 1.0 - smoothstep(${f(B.reach)}, ${f(B.reach * 3)}, impact);
    return HoleSky(halo, 1.0, normalize(direction - aside / apart * (2.0 / impact) * eased));
  }
  let gone = ahead * ${f(B.distance)} - sqrt(max(${f((B.reach + 0.4) ** 2)} - apart * apart * ${f(B.distance ** 2)}, 0.0));
  let origin = direction * gone - TO_BLACK_HOLE * ${f(B.distance)};
  var light = vec3f(0.0);
  var passes = 1.0;
${marchWgsl('direction', 'HoleSky(light + halo * passes, 0.0, v)', CROSSING)}
  let within = sqrt(max(1.0 - impact * impact / ${f(B.reach ** 2)}, 0.0));
  let yetToBend = 2.0 / impact * (1.0 - within * (1.5 - 0.5 * within * within));
  return HoleSky(light + halo * passes, passes, normalize(normalize(v) - aside / max(apart, 1e-6) * yetToBend));
}
`;
