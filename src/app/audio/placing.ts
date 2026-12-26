/** @central Where sounds and ears are. `placedAt` makes every panner of the world, and `easeListening` prepares the ears: both work a place out once for each short block and not for every single sample, which would cost the audio more than all the voices together when he turns his head. */
import { type Vec3 } from '../../engine/math/index.ts';

export interface Ears {
  readonly position: Vec3;
  readonly forward: Vec3;
  readonly up: Vec3;
}

export const GLIDE_SECONDS = 0.03;

const PLACES = ['positionX', 'positionY', 'positionZ'] as const;
const LISTENS = [...PLACES, 'forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'] as const;

export function placedAt(context: BaseAudioContext, options: PannerOptions): PannerNode {
  const panner = new PannerNode(context, options);
  PLACES.forEach((axis) => (panner[axis].automationRate = 'k-rate'));
  return panner;
}

export function easeListening({ listener }: BaseAudioContext): void {
  LISTENS.forEach((axis) => (listener[axis].automationRate = 'k-rate'));
}

export function moveTo(panner: PannerNode, position: Vec3, now: number): void {
  panner.positionX.setTargetAtTime(position[0], now, GLIDE_SECONDS);
  panner.positionY.setTargetAtTime(position[1], now, GLIDE_SECONDS);
  panner.positionZ.setTargetAtTime(position[2], now, GLIDE_SECONDS);
}

export function hear(context: BaseAudioContext, ears: Ears, now: number): void {
  const { listener } = context;
  const set = (param: AudioParam, value: number): void => void param.setTargetAtTime(value, now, GLIDE_SECONDS);
  set(listener.positionX, ears.position[0]);
  set(listener.positionY, ears.position[1]);
  set(listener.positionZ, ears.position[2]);
  set(listener.forwardX, ears.forward[0]);
  set(listener.forwardY, ears.forward[1]);
  set(listener.forwardZ, ears.forward[2]);
  set(listener.upX, ears.up[0]);
  set(listener.upY, ears.up[1]);
  set(listener.upZ, ears.up[2]);
}
