/** @central The wind as one plant feels it: which way it leans, how hard, how fast the plant beats for its height, and which layers of its motion are still worth seeing from where the eye is. Every plant on every planet is moved by one such `Breeze`, which `swayedBy` (engine/mappings/swaying) turns into the place of each of its leaves and limbs. It is worked out once for a plant and never for a corner; `breezeOver` is its twin on the processor, for whatever has to touch a limb where it is drawn. */
import { dot, length, normalize, scale, add, sub, type Vec3 } from '../math/vec3.ts';
import { f } from '../math/wgsl-values.ts';
import { type Breeze, swayBeat, swaySeen } from '../mappings/swaying/index.ts';
import { windBend, WIND_WAVES, windWave } from './wind-params.ts';

export const BREEZE = { stillest: 0.12 } as const;

export interface Blowing {
  readonly foot: Vec3;
  readonly up: Vec3;
  readonly calmly: Vec3;
  readonly tall: number;
  readonly own: number;
}

export function breezeOver({ foot, up, calmly, tall, own }: Blowing, flow: Vec3, seconds: number, away: number): Breeze {
  const across = sub(flow, scale(up, dot(flow, up)));
  const speed = length(across);
  const strength = Math.max(windBend(speed), BREEZE.stillest) * (WIND_WAVES.stills + WIND_WAVES.carries * windWave(foot, seconds));
  return { toward: normalize(add(add(across, scale(calmly, Math.exp(-speed))), scale(up, 1e-4))), up, strength, beat: swayBeat(seconds, tall, own), seen: swaySeen(strength, away) };
}

export const BREEZE_WGSL = `
fn breezeOf(flow: vec3f, foot: vec3f, up: vec3f, calmly: vec3f, tall: f32, own: f32, away: f32) -> Breeze {
  let across = flow - up * dot(flow, up);
  let speed = length(across);
  let strength = max(windBend(speed), ${f(BREEZE.stillest)}) * (${f(WIND_WAVES.stills)} + ${f(WIND_WAVES.carries)} * windWave(foot, frame.camera.w));
  return Breeze(normalize(across + calmly * exp(-speed) + up * 1e-4), strength, up, swayBeat(frame.camera.w, tall, own), swaySeen(strength, away));
}

fn breezeAt(foot: vec3f, up: vec3f, calmly: vec3f, tall: f32, own: f32) -> Breeze {
  return breezeOf(windOver(foot), foot, up, calmly, tall, own, max(distance(foot + up * tall * 0.5, frame.camera.xyz) - tall * 0.5, 0.0));
}
`;
