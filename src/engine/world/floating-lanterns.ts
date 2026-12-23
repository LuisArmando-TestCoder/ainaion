/** @central Lanterns that leave their lamp posts by day. As the sun comes up each lantern goes dark, lifts off its iron post, which stays planted, and hangs in the air, drifting, turning and swaying a little; as the sun goes down it settles back onto the same post and lights up until the next dawn. How high it hangs is a function of the sun over the post, and its drift a function of the time, so nothing is stored and every view agrees. FLOATING_LANTERN_WGSL is the same pose for the GPU, held to this one by verify/floating-lantern-agreement.ts. */
import type { Vec3 } from '../math/index.ts';
import { smoothstep } from './noise.ts';

export const FLOATING_LANTERNS = {
  earliestSun: -0.06,
  staggerSun: 0.07,
  liftSun: 0.16,
  darkBySun: 0.04,
  lowestMetres: 1.2,
  higherMetres: 5,
  driftMetres: 0.9,
  driftSeconds: 23,
  bobMetres: 0.22,
  bobSeconds: 7,
  swayRadians: 0.09,
  swaySeconds: 11,
  turnRadians: 0.6,
  hangsFromMetres: 2.95,
} as const;

export interface FloatingLanternPose {
  readonly lift: number;
  readonly lit: number;
  readonly turn: number;
  readonly offset: Vec3;
  readonly sway: readonly [number, number];
}

export function floatingLanternPose(elevation: number, seconds: number, own: number): FloatingLanternPose {
  const F = FLOATING_LANTERNS;
  const starts = F.earliestSun + F.staggerSun * own;
  const lift = smoothstep(starts, starts + F.liftSun, elevation);
  const lit = 1 - smoothstep(starts, starts + F.darkBySun, elevation);
  const phase = own * 2 * Math.PI;
  const height = F.lowestMetres + F.higherMetres * ((own * 7.31) % 1);
  const wave = (period: number, shift: number): number => Math.sin((seconds * 2 * Math.PI) / period + phase * shift);
  return {
    lift,
    lit,
    turn: lift * F.turnRadians * wave(F.driftSeconds * 1.7, 5),
    offset: [lift * F.driftMetres * wave(F.driftSeconds, 1), lift * (height + F.bobMetres * wave(F.bobSeconds, 3)), lift * F.driftMetres * wave(F.driftSeconds * 1.3, 2)],
    sway: [lift * F.swayRadians * wave(F.swaySeconds, 4), lift * F.swayRadians * wave(F.swaySeconds * 1.2, 7)],
  };
}

const f = (value: number): string => value.toFixed(5);
const F = FLOATING_LANTERNS;

export const FLOATING_LANTERN_WGSL = `
struct FloatingLanternPose {
  offset: vec3f,
  lift: f32,
  sway: vec2f,
  turn: f32,
  lit: f32,
}

fn lampWave(seconds: f32, period: f32, shift: f32) -> f32 {
  return sin(seconds * ${f(2 * Math.PI)} / period + shift * ${f(2 * Math.PI)});
}

fn floatingLanternPose(elevation: f32, seconds: f32, own: f32) -> FloatingLanternPose {
  let starts = ${f(F.earliestSun)} + ${f(F.staggerSun)} * own;
  let lift = smoothstep(starts, starts + ${f(F.liftSun)}, elevation);
  let lit = 1.0 - smoothstep(starts, starts + ${f(F.darkBySun)}, elevation);
  let height = ${f(F.lowestMetres)} + ${f(F.higherMetres)} * fract(own * 7.31) + ${f(F.bobMetres)} * lampWave(seconds, ${f(F.bobSeconds)}, own * 3.0);
  let drift = ${f(F.driftMetres)} * vec2f(lampWave(seconds, ${f(F.driftSeconds)}, own), lampWave(seconds, ${f(F.driftSeconds * 1.3)}, own * 2.0));
  let sway = ${f(F.swayRadians)} * vec2f(lampWave(seconds, ${f(F.swaySeconds)}, own * 4.0), lampWave(seconds, ${f(F.swaySeconds * 1.2)}, own * 7.0));
  let turn = ${f(F.turnRadians)} * lampWave(seconds, ${f(F.driftSeconds * 1.7)}, own * 5.0);
  return FloatingLanternPose(lift * vec3f(drift.x, height, drift.y), lift, lift * sway, lift * turn, lit);
}
`;
